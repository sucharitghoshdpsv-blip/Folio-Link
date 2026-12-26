import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { GoogleGenAI } from '@google/genai';
import nodemailer from 'nodemailer';
import { SEED_PORTFOLIO_STATE } from './src/data/seedPortfolio.ts';
import {
  DeviceViewport,
  ThemeId,
  type GalleryPhoto,
  type LiveSocialMetricsSnapshot,
  type LiveSocialPlatformMetric,
  type PortfolioLink,
  type PortfolioState,
  type PublicPortfolioPayload,
  type SocialAccount,
  type WeeklyDigestConfig,
  type WeeklyDigestDraft,
  type WeeklyDigestHistoryEntry,
} from './src/types/portfolio.ts';
import {
  recordLinkClick,
  recordPageView,
  recordSocialClick,
  resetAnalyticsCounters,
} from './src/utils/analytics.ts';
import {
  escapeHtml,
  isPrivateOrLoopbackIp,
  parseExtractedPageMetadata,
  sanitizeHrefUrl,
  sanitizeSafeAssetUrl,
  validateExternalDropUrl,
} from './src/utils/linkExtractor.ts';
import {
  createSignedOAuthState,
  verifySignedOAuthState,
} from './src/utils/oauthState.ts';
import {
  parseFacebookPageHtml,
  parseInstagramProfileHtml,
  parseThreadsProfileHtml,
  parseYoutubeAboutHtml,
  parseYoutubeRssCommunityPosts,
  type ParsedSocialSummary,
} from './src/utils/socialSync.ts';
import {
  applyYoutubeSyncToState,
  COCO_YOUTUBE_CHANNEL_ID,
  COCO_YOUTUBE_HANDLE_URL,
  extractVideoIdsFromHtml,
  isWeeklySyncDue,
  parseYoutubeRssEntries,
  restoreMissingSeedShorts,
  type ParsedYoutubeItem,
} from './src/utils/youtubeFeed.ts';
import {
  buildInstagramAuthorizeUrl,
  exchangeInstagramCodeForToken,
  fetchInstagramGraphProfile,
  type InstagramGraphProfileData,
} from './src/utils/instagramGraph.ts';
import { validateCollabInquiryInput } from './src/utils/collabKit.ts';
import {
  buildPlainTextDigestEmail,
  buildSafeHtmlDigestEmail,
  computeNextWeeklyDigestRun,
  DEFAULT_WEEKLY_DIGEST_SCHEDULE,
  getLatestVideoLinks,
  isWeeklyDigestDue,
  sanitizeDigestDraft,
  SEED_GALLERY_PHOTOS,
  mergeMissingSeedGalleryPhotos,
  validateGalleryPhotoInput,
  validateWeeklyDigestScheduleInput,
} from './src/utils/galleryAndDigest.ts';
import { verifyFirebaseOwnerIdToken } from './src/utils/firebaseIdToken.ts';
import { mergeFresherSocialPlatforms } from './src/utils/cloudMerge.ts';
import {
  BackgroundJobQueue,
  CacheStore,
  CircuitBreaker,
  createCompressionMiddleware,
  createIdempotencyMiddleware,
  createRotatingBackup,
  fetchWithTimeout,
  hashPasswordArgon2id,
  isArgon2Hash,
  LatencyTracker,
  logEvent,
  paginateArray,
  parseOrCreateTraceContext,
  verifyStoredPassword,
} from './src/utils/serverOps.ts';

interface StoredDatabase {
  portfolio: PortfolioState;
  ownerAuth: {
    passcodeHash: string | null;
    salt: string | null;
  };
  instagramAuth?: {
    accessToken?: string;
    userId?: string;
    username?: string;
    connectedAt?: string;
    tokenType?: 'oauth' | 'manual' | 'env';
  };
  instagramManualOverride?: {
    followersCount: number;
    followersText?: string;
    mediaCount?: number;
    username?: string;
    updatedAt: string;
  };
  weeklyDigest?: WeeklyDigestConfig;
}

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
const STORE_PATH = path.resolve(DATA_DIR, 'portfolio-store.json');
const GALLERY_UPLOADS_DIR = path.resolve(DATA_DIR, 'gallery-uploads');
const OWNER_COOKIE_NAME = 'coco_owner_session';
let lastBackupAt = 0;
const OWNER_GOOGLE_EMAIL = 'sucharitghoshdpsv@gmail.com';
const FIREBASE_PROJECT_ID = (() => {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      if (typeof parsed.projectId === 'string') return parsed.projectId.trim();
    }
  } catch {
    // Ignore malformed optional config
  }
  return '';
})();

// Session signing secret: process.env.SESSION_SECRET or ephemeral random key
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function hashPasscodeScrypt(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function parseCookieHeader(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

function setOwnerSessionCookie(res: express.Response, token: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${OWNER_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function clearOwnerSessionCookie(res: express.Response): void {
  res.setHeader(
    'Set-Cookie',
    `${OWNER_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function isSameOriginForCookieMutation(req: express.Request): boolean {
  const origin = req.get('origin');
  const expectedHost = String(req.get('x-forwarded-host') || req.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!origin) return req.get('x-requested-with') === 'XMLHttpRequest';
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function loadDatabase(): StoredDatabase {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredDatabase>;
      if (parsed.portfolio && parsed.portfolio.version === SEED_PORTFOLIO_STATE.version) {
        return {
          portfolio: {
            ...SEED_PORTFOLIO_STATE,
            ...parsed.portfolio,
            links: restoreMissingSeedShorts(
              Array.isArray(parsed.portfolio.links)
                ? parsed.portfolio.links
                : structuredClone(SEED_PORTFOLIO_STATE.links),
              SEED_PORTFOLIO_STATE.links,
            ),
            profile: {
              ...SEED_PORTFOLIO_STATE.profile,
              ...(parsed.portfolio.profile ?? {}),
            },
            analytics: {
              ...SEED_PORTFOLIO_STATE.analytics,
              ...(parsed.portfolio.analytics ?? {}),
              subscribers: parsed.portfolio.analytics?.subscribers ?? SEED_PORTFOLIO_STATE.analytics.subscribers,
            },
            customDomain: {
              domain: '',
              slug:
                parsed.portfolio.customDomain?.slug?.trim() ||
                SEED_PORTFOLIO_STATE.customDomain.slug,
              sslEnabled: true,
              dnsVerified: true,
              verificationToken: '',
              lastCheckedAt: null,
            },
            youtubeSync: {
              channelId:
                parsed.portfolio.youtubeSync?.channelId ||
                SEED_PORTFOLIO_STATE.youtubeSync?.channelId ||
                COCO_YOUTUBE_CHANNEL_ID,
              lastSyncedAt:
                parsed.portfolio.youtubeSync?.lastSyncedAt ??
                SEED_PORTFOLIO_STATE.youtubeSync?.lastSyncedAt ??
                null,
              weeklyAutoSync:
                typeof parsed.portfolio.youtubeSync?.weeklyAutoSync === 'boolean'
                  ? parsed.portfolio.youtubeSync.weeklyAutoSync
                  : true,
            },
            insightsConfig: {
              planStatus: 'free-unlimited',
              connectedSocialIds: Array.isArray(
                parsed.portfolio.insightsConfig?.connectedSocialIds,
              )
                ? parsed.portfolio.insightsConfig.connectedSocialIds
                : [],
              completedChecklistIds: Array.isArray(
                parsed.portfolio.insightsConfig?.completedChecklistIds,
              )
                ? parsed.portfolio.insightsConfig.completedChecklistIds
                : ['setup-bio-hub'],
              feedbackSubmissions: Array.isArray(
                parsed.portfolio.insightsConfig?.feedbackSubmissions,
              )
                ? parsed.portfolio.insightsConfig.feedbackSubmissions
                : [],
              liveSocialMetrics: parsed.portfolio.insightsConfig?.liveSocialMetrics,
              instagramGraphConfig: parsed.portfolio.insightsConfig?.instagramGraphConfig,
            },
            galleryPhotos: Array.isArray(parsed.portfolio.galleryPhotos)
              ? mergeMissingSeedGalleryPhotos(
                  parsed.portfolio.galleryPhotos,
                  SEED_GALLERY_PHOTOS,
                )
              : structuredClone(SEED_GALLERY_PHOTOS),
          },
          ownerAuth: {
            passcodeHash: parsed.ownerAuth?.passcodeHash ?? null,
            salt: parsed.ownerAuth?.salt ?? null,
          },
          instagramAuth: parsed.instagramAuth ?? undefined,
          instagramManualOverride: parsed.instagramManualOverride ?? undefined,
          weeklyDigest: parsed.weeklyDigest?.schedule
            ? {
                schedule: {
                  ...DEFAULT_WEEKLY_DIGEST_SCHEDULE,
                  ...parsed.weeklyDigest.schedule,
                },
                currentDraft: parsed.weeklyDigest.currentDraft ?? null,
                history: Array.isArray(parsed.weeklyDigest.history)
                  ? parsed.weeklyDigest.history.slice(0, 30)
                  : [],
              }
            : {
                schedule: { ...DEFAULT_WEEKLY_DIGEST_SCHEDULE },
                currentDraft: null,
                history: [],
              },
        };
      }
    }
  } catch {
    // Fall back to clean seed store
  }

  return {
    portfolio: {
      ...structuredClone(SEED_PORTFOLIO_STATE),
      galleryPhotos: structuredClone(SEED_GALLERY_PHOTOS),
    },
    ownerAuth: {
      passcodeHash: null,
      salt: null,
    },
    instagramAuth: undefined,
    instagramManualOverride: {
      followersCount: 3800,
      followersText: '3.8K+ followers',
      mediaCount: 449,
      username: 'its_cocothebirb',
      updatedAt: '2026-12-12T08:45:00.000Z',
    },
    weeklyDigest: {
      schedule: { ...DEFAULT_WEEKLY_DIGEST_SCHEDULE },
      currentDraft: null,
      history: [],
    },
  };
}

function saveDatabase(db: StoredDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const resolved = path.resolve(STORE_PATH);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  fs.writeFileSync(resolved, JSON.stringify(db, null, 2), 'utf8');
  try {
    const backupResult = createRotatingBackup(resolved, BACKUPS_DIR, {
      maxBackups: 7,
      minIntervalMs: 60 * 60 * 1000,
      lastBackupAt,
    });
    if (backupResult.created) {
      lastBackupAt = backupResult.timestamp;
    }
  } catch {
    // Non-fatal: primary store write already succeeded
  }
}

function signOwnerToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'owner',
      exp: Date.now() + SESSION_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyOwnerToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as { role?: string; exp?: number };
    return decoded.role === 'owner' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function toPublicPayload(portfolio: PortfolioState): PublicPortfolioPayload {
  return {
    version: portfolio.version,
    theme: portfolio.theme,
    darkMode: portfolio.darkMode,
    qrColorStyle: portfolio.qrColorStyle === 'classic' ? 'classic' : 'theme',
    profile: portfolio.profile,
    links: portfolio.links.map(({ clicks: _c, ...rest }) => rest),
    socials: portfolio.socials.map(({ clicks: _c, ...rest }) => rest),
    customDomain: portfolio.customDomain,
    security: portfolio.security,
    seo: portfolio.seo,
    youtubeSync: portfolio.youtubeSync,
    publicSocialStats: portfolio.insightsConfig?.liveSocialMetrics?.platforms ?? [],
    galleryPhotos: (portfolio.galleryPhotos ?? []).filter((p) => p.visible !== false),
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function signUnsubscribeToken(email: string): string {
  const normalized = email.trim().toLowerCase();
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`unsub:${normalized}`)
    .digest('base64url');
  const emailB64 = Buffer.from(normalized, 'utf8').toString('base64url');
  return `${emailB64}.${sig}`;
}

function verifyUnsubscribeToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [emailB64, sig] = parts;
  let email: string;
  try {
    email = Buffer.from(emailB64, 'base64url').toString('utf8').trim().toLowerCase();
  } catch {
    return null;
  }
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return null;
  }
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`unsub:${email}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  return email;
}

function extractBearerToken(req: express.Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

const SAFE_YOUTUBE_CHANNEL_RE = /^UC[A-Za-z0-9_-]{20,24}$/;
const SAFE_YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const FORBIDDEN_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function createSlidingRateLimiter(maxHits: number, windowMs: number) {
  const hitsByIp = new Map<string, number[]>();
  return (ip: string): boolean => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (hitsByIp.get(ip) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxHits) {
      hitsByIp.set(ip, recent);
      return false;
    }
    recent.push(now);
    hitsByIp.set(ip, recent);
    if (hitsByIp.size > 1000) {
      for (const [key, list] of hitsByIp.entries()) {
        if (!list.some((ts) => ts > cutoff)) {
          hitsByIp.delete(key);
        }
      }
    }
    return true;
  };
}

interface ValidatedOutboundTarget {
  url: URL;
  address: string;
  family: 4 | 6;
}

async function assertSafeOutboundUrl(rawUrl: string): Promise<ValidatedOutboundTarget> {
  const urlCheck = validateExternalDropUrl(rawUrl);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error || 'Blocked invalid URL.');
  }
  const parsed = new URL(urlCheck.normalizedUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Blocked unsupported URL protocol.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Blocked URL with embedded credentials.');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Blocked non-standard outbound port.');
  }
  const lookupResults = await dns.lookup(parsed.hostname, { all: true });
  if (!lookupResults.length) {
    throw new Error('Blocked unresolved hostname.');
  }
  for (const entry of lookupResults) {
    if (isPrivateOrLoopbackIp(entry.address)) {
      throw new Error('Blocked private or loopback address.');
    }
  }
  const chosen = lookupResults[0];
  return {
    url: parsed,
    address: chosen.address,
    family: chosen.family === 6 ? 6 : 4,
  };
}

function requestWithPinnedIp(
  target: ValidatedOutboundTarget,
  headers: Record<string, string>,
  signal: AbortSignal,
  maxBytes: number,
): Promise<{ ok: boolean; status: number; location: string | null; text: string }> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('Request aborted.'));
      return;
    }

    const isHttps = target.url.protocol === 'https:';
    const transport = isHttps ? https : http;
    const reqPath = `${target.url.pathname || '/'}${target.url.search || ''}`;
    const port = target.url.port
      ? Number(target.url.port)
      : isHttps
        ? 443
        : 80;

    let settled = false;
    const finishError = (err: Error) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      reject(err);
    };

    const req = transport.request(
      {
        hostname: target.address,
        port,
        path: reqPath,
        method: 'GET',
        headers: {
          ...headers,
          Host: target.url.host,
          'Accept-Encoding': 'identity',
        },
        ...(isHttps
          ? { servername: target.url.hostname, rejectUnauthorized: true }
          : {}),
        // Pin DNS resolution to the pre-validated IP to prevent DNS rebinding (TOCTOU)
        lookup: (_hostname, _options, callback) => {
          callback(null, target.address, target.family);
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const rawLocation = res.headers.location;
        const location = typeof rawLocation === 'string' ? rawLocation : null;
        if (status >= 300 && status < 400) {
          res.resume();
          if (!settled) {
            settled = true;
            signal.removeEventListener('abort', onAbort);
            resolve({ ok: false, status, location, text: '' });
          }
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        res.on('data', (chunk: Buffer) => {
          if (settled) return;
          const remaining = maxBytes - totalBytes;
          if (remaining <= 0) {
            req.destroy();
            return;
          }
          const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
          chunks.push(slice);
          totalBytes += slice.length;
          if (totalBytes >= maxBytes) {
            res.destroy();
          }
        });
        const complete = () => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          resolve({
            ok: status >= 200 && status < 300,
            status,
            location,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        };
        res.on('end', complete);
        res.on('close', complete);
        res.on('error', (err) => finishError(err));
      },
    );

    const onAbort = () => {
      req.destroy(new Error('Outbound request timed out or aborted.'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    req.on('error', (err) => finishError(err));
    req.end();
  });
}

async function safeFetchTextWithRedirects(
  initialUrl: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  maxBytes: number,
  maxRedirects = 5,
): Promise<{ ok: boolean; status: number; text: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validatedTarget = await assertSafeOutboundUrl(currentUrl);
    const res = await requestWithPinnedIp(validatedTarget, headers, signal, maxBytes);

    if (res.status >= 300 && res.status < 400) {
      if (!res.location) {
        throw new Error('Blocked redirect without Location header.');
      }
      if (hop === maxRedirects) {
        throw new Error('Blocked excessive redirects.');
      }
      const nextUrl = new URL(res.location, validatedTarget.url);
      if (nextUrl.protocol !== 'https:' && nextUrl.protocol !== 'http:') {
        throw new Error('Blocked redirect to unsupported protocol.');
      }
      if (validatedTarget.url.protocol === 'https:' && nextUrl.protocol === 'http:') {
        throw new Error('Blocked insecure HTTPS to HTTP redirect.');
      }
      currentUrl = nextUrl.toString();
      continue;
    }

    return {
      ok: res.ok,
      status: res.status,
      text: res.text.slice(0, maxBytes),
    };
  }

  throw new Error('Blocked excessive redirects.');
}

async function fetchSafeExternalPage(urlStr: string): Promise<{
  html: string;
  oembed: { title?: string; author_name?: string; thumbnail_url?: string } | null;
}> {
  const validated = await assertSafeOutboundUrl(urlStr);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    let oembed: { title?: string; author_name?: string; thumbnail_url?: string } | null = null;
    const host = validated.url.hostname.toLowerCase();
    if (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtu.be'
    ) {
      try {
        const oembedRes = await safeFetchTextWithRedirects(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(validated.url.toString())}&format=json`,
          { Accept: 'application/json' },
          controller.signal,
          65_536,
        );
        if (oembedRes.ok) {
          oembed = JSON.parse(oembedRes.text) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
          };
        }
      } catch {
        // Ignore oEmbed errors for channels without direct video oEmbed
      }
    }

    const pageRes = await safeFetchTextWithRedirects(
      validated.url.toString(),
      {
        'User-Agent':
          'Mozilla/5.0 (compatible; FolioLinkExtractor/1.0; +https://foliolink.app)',
        Accept: 'text/html,application/xhtml+xml',
      },
      controller.signal,
      512_000,
    );

    return {
      html: pageRes.text,
      oembed,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSafeSocialText(
  urlStr: string,
  mode: 'browser' | 'crawler' = 'browser',
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> =
      mode === 'crawler'
        ? {
            'User-Agent': 'curl/8.5.0',
            Accept: '*/*',
            'Accept-Language': 'en-US,en;q=0.9',
          }
        : {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
            Accept: 'text/html,application/xhtml+xml,application/xml',
          };

    const res = await safeFetchTextWithRedirects(
      urlStr,
      headers,
      controller.signal,
      1_500_000,
    );
    return res.text;
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  let db = loadDatabase();
  let syncInFlight: Promise<{ updated: boolean; shortsCount: number; hasVideo: boolean }> | null = null;
  let socialSyncInFlight: Promise<LiveSocialMetricsSnapshot> | null = null;
  const consumedOAuthStates = new Map<string, number>();

  async function syncCocoYoutubeFeed(force = false): Promise<{
    updated: boolean;
    shortsCount: number;
    hasVideo: boolean;
  }> {
    const rawChannelId = db.portfolio.youtubeSync?.channelId || COCO_YOUTUBE_CHANNEL_ID;
    const channelId = SAFE_YOUTUBE_CHANNEL_RE.test(rawChannelId)
      ? rawChannelId
      : COCO_YOUTUBE_CHANNEL_ID;
    if (!force && !isWeeklySyncDue(db.portfolio.youtubeSync?.lastSyncedAt)) {
      return { updated: false, shortsCount: 0, hasVideo: false };
    }
    if (syncInFlight) {
      return syncInFlight;
    }

    syncInFlight = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const ytHeaders = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      };

      try {
        const [rssRes, videosRes] = await Promise.allSettled([
          fetchWithTimeout(
            `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
            {
              signal: controller.signal,
              redirect: 'manual',
              headers: ytHeaders,
            },
            7500,
          ),
          fetchWithTimeout(
            `${COCO_YOUTUBE_HANDLE_URL}/videos`,
            {
              signal: controller.signal,
              redirect: 'manual',
              headers: ytHeaders,
            },
            7500,
          ),
        ]);

        let rssEntries: ParsedYoutubeItem[] = [];
        if (rssRes.status === 'fulfilled' && rssRes.value.ok) {
          const xml = (await rssRes.value.text()).slice(0, 1_500_000);
          rssEntries = parseYoutubeRssEntries(xml);
        }

        const recentShorts = rssEntries.filter((item) => item.isShort).slice(0, 4);
        let latestVideo: ParsedYoutubeItem | null =
          rssEntries.find((item) => !item.isShort) ?? null;

        if (!latestVideo && videosRes.status === 'fulfilled' && videosRes.value.ok) {
          const videosHtml = (await videosRes.value.text()).slice(0, 1_500_000);
          const videoIds = extractVideoIdsFromHtml(videosHtml);
          const topVideoId = videoIds.find((id) => SAFE_YOUTUBE_VIDEO_ID_RE.test(id));
          if (topVideoId) {
            try {
              const oembedRes = await fetchWithTimeout(
                `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${topVideoId}`)}&format=json`,
                { signal: controller.signal, redirect: 'manual' },
                6000,
              );
              if (oembedRes.ok) {
                const oembedData = (await oembedRes.json()) as {
                  title?: string;
                  thumbnail_url?: string;
                };
                latestVideo = {
                  videoId: topVideoId,
                  title: oembedData.title || 'Latest Coco the Birb Video',
                  url: `https://www.youtube.com/watch?v=${topVideoId}`,
                  thumbnail:
                    (oembedData.thumbnail_url && sanitizeSafeAssetUrl(oembedData.thumbnail_url)) ||
                    `https://i.ytimg.com/vi/${topVideoId}/hqdefault.jpg`,
                  publishedAt: new Date().toISOString(),
                  isShort: false,
                };
              }
            } catch {
              // Keep existing weekly video if oEmbed is unreachable
            }
          }
        }

        if (!latestVideo || (recentShorts.length === 0 && db.portfolio.links.some((l) => l.sourceTag === 'weekly-video' && l.id === `link-yt-video-${latestVideo!.videoId}`))) {
          const existingWeekly = db.portfolio.links.find((l) => l.sourceTag === 'weekly-video');
          if (existingWeekly) {
            latestVideo = {
              videoId: existingWeekly.id.replace(/^link-yt-video-/, ''),
              title: existingWeekly.title,
              url: existingWeekly.url,
              thumbnail: existingWeekly.thumbnail || '',
              publishedAt: latestVideo?.publishedAt || new Date().toISOString(),
              isShort: false,
            };
          }
        }

        if (recentShorts.length > 0 || latestVideo) {
          const nowIso = new Date().toISOString();
          db = {
            ...db,
            portfolio: applyYoutubeSyncToState(db.portfolio, {
              latestVideo,
              recentShorts,
              nowIso,
            }),
          };
          saveDatabase(db);
          return {
            updated: true,
            shortsCount: recentShorts.length,
            hasVideo: Boolean(latestVideo),
          };
        }

        return { updated: false, shortsCount: 0, hasVideo: false };
      } catch {
        return { updated: false, shortsCount: 0, hasVideo: false };
      } finally {
        clearTimeout(timer);
        syncInFlight = null;
      }
    })();

    return syncInFlight;
  }

  const SOCIAL_METRICS_CACHE_MS = 60 * 1000;
  let lastAnonSocialForceAt = 0;

  async function syncLiveSocialMetrics(force = false): Promise<LiveSocialMetricsSnapshot> {
    const existing = db.portfolio.insightsConfig?.liveSocialMetrics;
    const cachedIg = existing?.platforms?.find((p) => p.id === 'instagram');
    const hasStaleInstagramOverride = Boolean(
      db.instagramManualOverride &&
        (cachedIg?.followers !== db.instagramManualOverride.followersCount ||
          cachedIg?.status !== 'live'),
    );
    const hasMissingPublicSite = Boolean(
      existing?.platforms?.some(
        (p) => p.id !== 'instagram' && p.status === 'unavailable',
      ),
    );
    const lastFetchedMs = Date.parse(existing?.lastFetchedAt || '');
    const isFresh =
      !hasMissingPublicSite &&
      !hasStaleInstagramOverride &&
      Number.isFinite(lastFetchedMs) &&
      Date.now() - lastFetchedMs < SOCIAL_METRICS_CACHE_MS;
    if (!force && existing && isFresh && existing.platforms.length > 0) {
      return existing;
    }
    if (socialSyncInFlight) {
      return socialSyncInFlight;
    }

    socialSyncInFlight = (async () => {
      const nowIso = new Date().toISOString();
      const channelId = db.portfolio.youtubeSync?.channelId || COCO_YOUTUBE_CHANNEL_ID;
      const ytAcc = db.portfolio.socials.find((s) => s.platform === 'youtube');
      const igAcc = db.portfolio.socials.find((s) => s.platform === 'instagram');
      const thAcc = db.portfolio.socials.find((s) => s.platform === 'threads');
      const fbAcc = db.portfolio.socials.find((s) => s.platform === 'facebook');

      const ytBaseUrl = (ytAcc?.url || COCO_YOUTUBE_HANDLE_URL).replace(/\/+$/, '');
      const ytAboutUrl = ytBaseUrl.includes('youtube.com/@')
        ? `${ytBaseUrl}/about?hl=en`
        : `${COCO_YOUTUBE_HANDLE_URL}/about?hl=en`;
      const ytRssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
      const thUrl = thAcc?.url || 'https://www.threads.net/@its_cocothebirb';
      const fbUrl = fbAcc?.url || 'https://www.facebook.com/people/Cocco-Thebirb/61585544648042/';
      const igUrl = igAcc?.url || 'https://www.instagram.com/ITS_COCOTHEBIRB';

      const [ytAboutRes, ytRssRes, thRes, fbRes, igRes] = await Promise.allSettled([
        fetchSafeSocialText(ytAboutUrl, 'browser'),
        fetchSafeSocialText(ytRssUrl, 'browser'),
        fetchSafeSocialText(thUrl, 'crawler'),
        fetchSafeSocialText(fbUrl, 'crawler'),
        fetchSafeSocialText(igUrl, 'crawler'),
      ]);

      const ytStats =
        ytAboutRes.status === 'fulfilled'
          ? parseYoutubeAboutHtml(ytAboutRes.value)
          : null;
      const livePosts =
        ytRssRes.status === 'fulfilled'
          ? parseYoutubeRssCommunityPosts(ytRssRes.value)
          : existing?.posts ?? [];

      const thStats =
        thRes.status === 'fulfilled' ? parseThreadsProfileHtml(thRes.value) : null;
      const fbStats =
        fbRes.status === 'fulfilled' ? parseFacebookPageHtml(fbRes.value) : null;

      // Check for Instagram Graph API connection
      const igToken = (
        process.env.INSTAGRAM_ACCESS_TOKEN ||
        db.instagramAuth?.accessToken ||
        ''
      ).trim();
      const igUserId = (
        process.env.INSTAGRAM_USER_ID ||
        db.instagramAuth?.userId ||
        'me'
      ).trim();

      let igStats: ParsedSocialSummary | null = null;
      let igGraphProfile: InstagramGraphProfileData | null = null;

      if (igToken) {
        try {
          igGraphProfile = await fetchInstagramGraphProfile(igToken, igUserId);
          igStats = {
            followers: igGraphProfile.followersCount,
            followersText:
              igGraphProfile.followersCount !== null
                ? `${igGraphProfile.followersCount.toLocaleString()} followers`
                : undefined,
            secondaryStatLabel:
              igGraphProfile.mediaCount !== null
                ? `${igGraphProfile.mediaCount.toLocaleString()} posts`
                : 'Live from Instagram Graph API',
            status: 'live',
            statusNote: 'Live from Instagram Graph API',
          };
          if (
            igGraphProfile.username &&
            (!db.instagramAuth?.username || db.instagramAuth.username !== igGraphProfile.username)
          ) {
            db = {
              ...db,
              instagramAuth: {
                ...(db.instagramAuth || {}),
                username: igGraphProfile.username,
                userId: igGraphProfile.id || db.instagramAuth?.userId,
              },
            };
          }
        } catch (err) {
          console.warn('Instagram Graph API sync notice:', err instanceof Error ? err.message : err);
        }
      }

      if (!igStats && db.instagramManualOverride) {
        const override = db.instagramManualOverride;
        igStats = {
          followers: override.followersCount,
          followersText:
            override.followersText ||
            `${override.followersCount.toLocaleString()} followers`,
          secondaryStatLabel:
            override.mediaCount !== undefined
              ? `${override.mediaCount.toLocaleString()} posts`
              : 'Manually updated',
          status: 'live',
          statusNote: 'Saved public Instagram snapshot',
        };
      }

      if (!igStats) {
        igStats =
          igRes.status === 'fulfilled' ? parseInstagramProfileHtml(igRes.value) : null;
      }

      const prevYt = existing?.platforms?.find((p) => p.id === 'youtube');
      const prevTh = existing?.platforms?.find((p) => p.id === 'threads');
      const prevFb = existing?.platforms?.find((p) => p.id === 'facebook');

      const ytLiveNow = ytStats !== null && ytStats.subscribers !== null;
      const ytMetric: LiveSocialPlatformMetric = ytLiveNow
        ? {
            id: 'youtube',
            platform: 'youtube',
            label: 'YouTube',
            handle: ytAcc?.handle || '@Coco_the_birb',
            profileUrl: ytAcc?.url || COCO_YOUTUBE_HANDLE_URL,
            followers: ytStats.subscribers,
            followersText: ytStats.subscribersText || undefined,
            secondaryStatLabel: ytStats.secondaryStatLabel || undefined,
            status: 'live',
            statusNote: 'Live from YouTube',
            fetchedAt: nowIso,
          }
        : prevYt?.status === 'live'
          ? prevYt
          : {
              id: 'youtube',
              platform: 'youtube',
              label: 'YouTube',
              handle: ytAcc?.handle || '@Coco_the_birb',
              profileUrl: ytAcc?.url || COCO_YOUTUBE_HANDLE_URL,
              followers: null,
              status: 'unavailable',
              statusNote: 'Could not reach YouTube right now',
              fetchedAt: nowIso,
            };

      const thMetric: LiveSocialPlatformMetric =
        thStats?.status === 'live'
          ? {
              id: 'threads',
              platform: 'threads',
              label: 'Threads',
              handle: thAcc?.handle || '@its_cocothebirb',
              profileUrl: thUrl,
              followers: thStats.followers,
              followersText: thStats.followersText,
              secondaryStatLabel: thStats.secondaryStatLabel,
              status: 'live',
              statusNote: thStats.statusNote ?? 'Live from Threads',
              fetchedAt: nowIso,
            }
          : prevTh?.status === 'live' && (!thStats || thStats.status === 'unavailable')
            ? prevTh
            : {
                id: 'threads',
                platform: 'threads',
                label: 'Threads',
                handle: thAcc?.handle || '@its_cocothebirb',
                profileUrl: thUrl,
                followers: thStats?.followers ?? null,
                followersText: thStats?.followersText,
                secondaryStatLabel: thStats?.secondaryStatLabel,
                status: thStats?.status ?? 'unavailable',
                statusNote: thStats?.statusNote ?? 'Could not reach Threads right now',
                fetchedAt: nowIso,
              };

      const fbMetric: LiveSocialPlatformMetric =
        fbStats?.status === 'live'
          ? {
              id: 'facebook',
              platform: 'facebook',
              label: 'Facebook',
              handle: fbAcc?.handle || 'Coco the Birb',
              profileUrl: fbUrl,
              followers: fbStats.followers,
              followersText: fbStats.followersText,
              secondaryStatLabel: fbStats.secondaryStatLabel,
              status: 'live',
              statusNote: fbStats.statusNote ?? 'Live from Facebook',
              fetchedAt: nowIso,
            }
          : prevFb?.status === 'live' && (!fbStats || fbStats.status === 'unavailable')
            ? prevFb
            : {
                id: 'facebook',
                platform: 'facebook',
                label: 'Facebook',
                handle: fbAcc?.handle || 'Coco the Birb',
                profileUrl: fbUrl,
                followers: fbStats?.followers ?? null,
                followersText: fbStats?.followersText,
                secondaryStatLabel: fbStats?.secondaryStatLabel,
                status: fbStats?.status ?? 'unavailable',
                statusNote: fbStats?.statusNote ?? 'Could not reach Facebook right now',
                fetchedAt: nowIso,
              };

      const igFetchedAt =
        !igToken && db.instagramManualOverride
          ? db.instagramManualOverride.updatedAt || nowIso
          : nowIso;

      const platforms: LiveSocialPlatformMetric[] = [
        ytMetric,
        thMetric,
        fbMetric,
        {
          id: 'instagram',
          platform: 'instagram',
          label: 'Instagram',
          handle: db.instagramAuth?.username
            ? `@${db.instagramAuth.username}`
            : db.instagramManualOverride?.username
              ? `@${db.instagramManualOverride.username.replace(/^@+/, '')}`
              : (igAcc?.handle || '@its_cocothebirb'),
          profileUrl: igUrl,
          followers: igStats?.followers ?? null,
          followersText: igStats?.followersText,
          secondaryStatLabel: igStats?.secondaryStatLabel,
          status: igStats?.status ?? 'login_required',
          statusNote:
            igStats?.statusNote ??
            'Instagram requires login or Graph API connection to read live follower metrics',
          fetchedAt: igFetchedAt,
        },
      ];

      const snapshot: LiveSocialMetricsSnapshot = {
        lastFetchedAt: nowIso,
        platforms,
        posts: livePosts,
      };

      const currConfig = db.portfolio.insightsConfig ?? {
        planStatus: 'free-unlimited' as const,
        connectedSocialIds: [],
        completedChecklistIds: ['setup-bio-hub'],
        feedbackSubmissions: [],
      };
      const liveIds = platforms.filter((p) => p.status === 'live').map((p) => p.id);
      const nextConnected = Array.from(
        new Set([...currConfig.connectedSocialIds, ...liveIds]),
      );
      const nextChecklist =
        liveIds.length > 0 &&
        !currConfig.completedChecklistIds.includes('setup-connect-socials')
          ? [...currConfig.completedChecklistIds, 'setup-connect-socials']
          : currConfig.completedChecklistIds;

      const isIgGraphConnected = Boolean(igToken && igStats?.status === 'live');
      const hasManualOverride = Boolean(!igToken && db.instagramManualOverride);
      const igGraphConfig = {
        connected: isIgGraphConnected || hasManualOverride,
        username:
          db.instagramAuth?.username ||
          igGraphProfile?.username ||
          db.instagramManualOverride?.username,
        userId: db.instagramAuth?.userId || igGraphProfile?.id,
        followersCount: igStats?.followers ?? undefined,
        mediaCount:
          igGraphProfile?.mediaCount ?? db.instagramManualOverride?.mediaCount,
        connectedAt:
          db.instagramAuth?.connectedAt ||
          db.instagramManualOverride?.updatedAt ||
          (isIgGraphConnected ? nowIso : undefined),
        tokenType: hasManualOverride
          ? ('manual_count' as const)
          : db.instagramAuth?.tokenType ||
            (process.env.INSTAGRAM_ACCESS_TOKEN
              ? ('env' as const)
              : ('oauth' as const)),
        manualFollowersCount: db.instagramManualOverride?.followersCount,
        manualMediaCount: db.instagramManualOverride?.mediaCount,
      };

      db = {
        ...db,
        portfolio: {
          ...db.portfolio,
          insightsConfig: {
            ...currConfig,
            planStatus: 'free-unlimited',
            connectedSocialIds: nextConnected,
            completedChecklistIds: nextChecklist,
            liveSocialMetrics: snapshot,
            instagramGraphConfig: igGraphConfig,
          },
        },
      };
      saveDatabase(db);
      return snapshot;
    })().finally(() => {
      socialSyncInFlight = null;
    });

    return socialSyncInFlight;
  }

  const responseCache = new CacheStore(200);
  const jobQueue = new BackgroundJobQueue(2, 40);
  const latencyTracker = new LatencyTracker(1000);
  const youtubeBreaker = new CircuitBreaker('youtube-feed', 3, 45_000);
  const socialBreaker = new CircuitBreaker('social-sync', 3, 45_000);
  const idempotencyGuard = createIdempotencyMiddleware(24 * 60 * 60 * 1000, 500);

  // Trigger initial background live sync via job queue so real social counts are ready
  jobQueue.enqueue(
    'initial-social-sync',
    async () => {
      await socialBreaker.execute(() => syncLiveSocialMetrics(false));
      responseCache.invalidate('public:', true);
    },
    { dedupeKey: 'social-sync', maxRetries: 1 },
  );

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(createCompressionMiddleware(1024));
  app.use((req, res, next) => {
    const startNs = process.hrtime.bigint();
    const requestId = crypto.randomUUID();
    const trace = parseOrCreateTraceContext(req.get('traceparent'));
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('traceparent', trace.traceparent);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      const routePath = req.path.startsWith('/api/')
        ? req.path.replace(/\/[a-f0-9-]{8,64}/gi, '/:id')
        : 'static';
      if (req.path.startsWith('/api/')) {
        latencyTracker.record(`${req.method} ${routePath}`, durationMs, res.statusCode);
        logEvent(res.statusCode >= 500 ? 'error' : 'info', 'http_request', {
          requestId,
          traceId: trace.traceId,
          spanId: trace.spanId,
          method: req.method,
          path: routePath,
          status: res.statusCode,
          durationMs: Math.round(durationMs * 100) / 100,
        });
      }
    });
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  // Standard Express rate limiters (CodeQL-recognized middleware on every route)
  const makeLimiter = (windowMs: number, limit: number, error: string) =>
    rateLimit({
      windowMs,
      limit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error },
    });

  const apiGlobalLimiter = makeLimiter(
    60 * 1000,
    180,
    'Too many requests. Please slow down and try again shortly.',
  );
  const readLimiter = makeLimiter(
    60 * 1000,
    120,
    'Too many read requests. Please wait a moment.',
  );
  const authLimiter = makeLimiter(
    10 * 60 * 1000,
    25,
    'Too many authentication attempts. Please try again later.',
  );
  const writeLimiter = makeLimiter(
    60 * 1000,
    40,
    'Too many write requests. Please slow down.',
  );
  const publicWriteLimiter = makeLimiter(
    5 * 60 * 1000,
    60,
    'Too many submissions. Please wait a few minutes and try again.',
  );
  const externalSyncLimiter = makeLimiter(
    60 * 1000,
    20,
    'Too many sync requests. Please wait a moment.',
  );
  const staticLimiter = makeLimiter(
    60 * 1000,
    240,
    'Too many file requests. Please slow down.',
  );

  app.use('/api', apiGlobalLimiter);

  const checkAuthRateLimit = createSlidingRateLimiter(25, 10 * 60 * 1000);
  const checkSubscribeRateLimit = createSlidingRateLimiter(30, 10 * 60 * 1000);
  const checkCollabRateLimit = createSlidingRateLimiter(12, 10 * 60 * 1000);
  const checkGalleryLikeRateLimit = createSlidingRateLimiter(60, 5 * 60 * 1000);
  const checkYoutubeRefreshRateLimit = createSlidingRateLimiter(12, 5 * 60 * 1000);
  const checkAnalyticsEventRateLimit = createSlidingRateLimiter(120, 5 * 60 * 1000);

  let weeklyDigestInFlight = false;
  let lastAnonYoutubeRefreshAt = 0;

  function ensureWeeklyDigestConfig(): WeeklyDigestConfig {
    if (!db.weeklyDigest) {
      db = {
        ...db,
        weeklyDigest: {
          schedule: { ...DEFAULT_WEEKLY_DIGEST_SCHEDULE },
          currentDraft: null,
          history: [],
        },
      };
    }
    return db.weeklyDigest!;
  }

  function resolveHubBaseUrl(req?: express.Request): string {
    const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envUrl && /^https?:\/\/[a-zA-Z0-9.-]+(:\d{1,5})?(\/.*)?$/i.test(envUrl)) {
      return envUrl;
    }
    if (req) {
      const rawHost = String(req.get('host') || '').trim();
      if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
        const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost);
        const proto = req.protocol === 'https' ? 'https' : isLocal ? 'http' : 'https';
        return `${proto}://${rawHost}`;
      }
    }
    return `http://localhost:${PORT}`;
  }

  async function generateAiWeeklyDigestDraft(): Promise<WeeklyDigestDraft> {
    const ai = getGeminiClient();
    if (!ai) {
      throw new Error(
        'GEMINI_API_KEY is not configured. Open Settings > Secrets to set your API key.',
      );
    }

    const digestConfig = ensureWeeklyDigestConfig();
    const latestVideos = getLatestVideoLinks(db.portfolio.links);
    const videoSummary = latestVideos.length
      ? latestVideos
          .map((v, i) => `${i + 1}. "${v.title}" (${v.metricLabel || 'YouTube'})`)
          .join('\n')
      : 'No new videos synced yet this week.';

    const notePart = digestConfig.schedule.customNote
      ? `\nCreator note to weave in naturally: ${digestConfig.schedule.customNote}`
      : '';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You write warm, cozy, playful weekly community emails for Coco the Birb (@Coco_the_birb), a cockatiel YouTube & Shorts creator featuring Coco and Mico. Every email genuinely checks in on subscribers\' well-being (rest, hydration, small wins, hope their week is going smoothly) and shares a short, upbeat recap of the latest videos without being salesy or spammy. Keep paragraphs concise (2-4 sentences each), friendly, and family-safe. Return strictly valid JSON matching the requested schema.',
      input: `Write this week's Flock Check-In email for ${db.portfolio.profile.name} (${db.portfolio.profile.handle}).\n\nLatest uploads from the channel:\n${videoSummary}${notePart}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            subject: {
              type: 'string',
              description: 'Warm, concise email subject line under 72 characters.',
            },
            previewText: {
              type: 'string',
              description: 'Short inbox preview snippet under 110 characters.',
            },
            wellbeingParagraph: {
              type: 'string',
              description: 'Friendly opening paragraph checking in on how the reader is doing this week.',
            },
            videoUpdateParagraph: {
              type: 'string',
              description: 'Short, lively paragraph highlighting the latest Coco & Mico videos and Shorts.',
            },
            closingParagraph: {
              type: 'string',
              description: 'Cozy sign-off wishing the Flock a gentle week ahead.',
            },
          },
          required: [
            'subject',
            'previewText',
            'wellbeingParagraph',
            'videoUpdateParagraph',
            'closingParagraph',
          ],
        },
      },
    });

    const rawText = (interaction.output_text ?? '').trim();
    if (!rawText) {
      throw new Error('Gemini returned an empty email draft.');
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error('Could not parse generated email draft JSON.');
    }

    const sanitized = sanitizeDigestDraft(
      parsed,
      latestVideos.map((v) => v.title),
      'ai',
    );
    if (!sanitized) {
      throw new Error('Generated draft was missing required email sections.');
    }

    db = {
      ...db,
      weeklyDigest: {
        ...ensureWeeklyDigestConfig(),
        currentDraft: sanitized,
      },
    };
    saveDatabase(db);
    return sanitized;
  }

  function getEmailDeliveryConfig() {
    const gmailUser = (process.env.GMAIL_USER || '').trim();
    const gmailAppPassword = (process.env.GMAIL_APP_PASSWORD || '')
      .replace(/\s+/g, '')
      .trim();
    if (gmailUser && gmailAppPassword) {
      return {
        provider: 'gmail' as const,
        configured: true,
        gmailUser,
        gmailAppPassword,
        resendApiKey: '',
        resendFromEmail: '',
      };
    }

    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    const resendFromEmail = (process.env.FLOCK_FROM_EMAIL || '').trim();
    if (resendApiKey && resendFromEmail) {
      return {
        provider: 'resend' as const,
        configured: true,
        gmailUser: '',
        gmailAppPassword: '',
        resendApiKey,
        resendFromEmail,
      };
    }

    return {
      provider: 'none' as const,
      configured: false,
      gmailUser: '',
      gmailAppPassword: '',
      resendApiKey: '',
      resendFromEmail: '',
    };
  }

  async function sendDigestEmails(params: {
    draft: WeeklyDigestDraft;
    recipients: string[];
    trigger: 'scheduled' | 'manual';
    hubUrl: string;
  }): Promise<{ sentCount: number; failedCount: number; entry: WeeklyDigestHistoryEntry }> {
    const delivery = getEmailDeliveryConfig();
    if (!delivery.configured) {
      throw new Error(
        'To enable automatic sending, add GMAIL_USER and GMAIL_APP_PASSWORD in Settings > Secrets (no domain needed).',
      );
    }

    const digestConfig = ensureWeeklyDigestConfig();
    const videos = getLatestVideoLinks(db.portfolio.links);
    const senderName = digestConfig.schedule.senderName || db.portfolio.profile.name;
    let sentCount = 0;
    let failedCount = 0;
    let lastError = '';

    const gmailTransporter =
      delivery.provider === 'gmail'
        ? nodemailer.createTransport({
            service: 'gmail',
            auth: {
              user: delivery.gmailUser,
              pass: delivery.gmailAppPassword,
            },
          })
        : null;

    for (const email of params.recipients) {
      const unsubUrl = `${params.hubUrl}/api/unsubscribe?token=${encodeURIComponent(
        signUnsubscribeToken(email),
      )}`;
      const text = buildPlainTextDigestEmail({
        draft: params.draft,
        videos,
        hubUrl: params.hubUrl,
        unsubscribeUrl: unsubUrl,
        senderName,
      });
      const html = buildSafeHtmlDigestEmail({
        draft: params.draft,
        videos,
        hubUrl: params.hubUrl,
        unsubscribeUrl: unsubUrl,
        senderName,
      });

      const safeSenderName =
        senderName.replace(/["<>\r\n\0]/g, '').trim().slice(0, 80) || 'Coco the Birb';

      try {
        if (delivery.provider === 'gmail' && gmailTransporter) {
          await gmailTransporter.sendMail({
            from: `"${safeSenderName}" <${delivery.gmailUser}>`,
            to: email,
            subject: params.draft.subject,
            text,
            html,
          });
          sentCount += 1;
        } else {
          const resp = await fetchWithTimeout(
            'https://api.resend.com/emails',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${delivery.resendApiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: delivery.resendFromEmail.includes('<')
                  ? delivery.resendFromEmail
                  : `${safeSenderName} <${delivery.resendFromEmail}>`,
                to: [email],
                subject: params.draft.subject,
                text,
                html,
              }),
            },
            10_000,
          );
          if (resp.ok) {
            sentCount += 1;
          } else {
            failedCount += 1;
            lastError = `Resend HTTP ${resp.status}`;
          }
        }
      } catch (err) {
        failedCount += 1;
        lastError = err instanceof Error ? err.message : 'Error sending email';
      }
    }

    const nowIso = new Date().toISOString();
    const entry: WeeklyDigestHistoryEntry = {
      id: `dig-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      subject: params.draft.subject,
      status: sentCount > 0 ? 'sent' : 'failed',
      recipientCount: sentCount,
      trigger: params.trigger,
      createdAt: nowIso,
      error: sentCount === 0 && lastError ? lastError : undefined,
    };

    const current = ensureWeeklyDigestConfig();
    db = {
      ...db,
      weeklyDigest: {
        ...current,
        schedule: {
          ...current.schedule,
          lastRunAt: nowIso,
          lastSentAt: sentCount > 0 ? nowIso : current.schedule.lastSentAt,
        },
        history: [entry, ...current.history].slice(0, 30),
      },
    };
    saveDatabase(db);
    return { sentCount, failedCount, entry };
  }

  async function runScheduledWeeklyDigestCheck(): Promise<void> {
    if (weeklyDigestInFlight) return;
    const digestConfig = ensureWeeklyDigestConfig();
    if (!isWeeklyDigestDue(digestConfig.schedule)) return;

    weeklyDigestInFlight = true;
    const nowIso = new Date().toISOString();
    try {
      const draft = await generateAiWeeklyDigestDraft();
      const recipients = db.portfolio.analytics.subscribers.map((s) => s.email);
      const { configured } = getEmailDeliveryConfig();

      if (digestConfig.schedule.autoSend && configured && recipients.length > 0) {
        await sendDigestEmails({
          draft,
          recipients,
          trigger: 'scheduled',
          hubUrl: resolveHubBaseUrl(),
        });
      } else {
        const entry: WeeklyDigestHistoryEntry = {
          id: `dig-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          subject: draft.subject,
          status: 'draft_ready',
          recipientCount: recipients.length,
          trigger: 'scheduled',
          createdAt: nowIso,
        };
        const current = ensureWeeklyDigestConfig();
        db = {
          ...db,
          weeklyDigest: {
            ...current,
            schedule: { ...current.schedule, lastRunAt: nowIso },
            history: [entry, ...current.history].slice(0, 30),
          },
        };
        saveDatabase(db);
      }
    } catch {
      const current = ensureWeeklyDigestConfig();
      db = {
        ...db,
        weeklyDigest: {
          ...current,
          schedule: { ...current.schedule, lastRunAt: nowIso },
          history: [
            {
              id: `dig-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
              subject: 'Scheduled weekly digest',
              status: 'failed' as const,
              recipientCount: 0,
              trigger: 'scheduled' as const,
              createdAt: nowIso,
              error: 'Unable to generate AI draft automatically. Check GEMINI_API_KEY in Secrets.',
            },
            ...current.history,
          ].slice(0, 30),
        },
      };
      saveDatabase(db);
    } finally {
      weeklyDigestInFlight = false;
    }
  }

  // Check weekly Flock digest schedule every 15 minutes
  setInterval(() => {
    void runScheduledWeeklyDigestCheck();
  }, 15 * 60 * 1000).unref?.();

  const resolveRequestOwnerToken = (
    req: express.Request,
  ): { token?: string; viaCookie: boolean } => {
    const bearer = extractBearerToken(req);
    if (bearer) return { token: bearer, viaCookie: false };
    const cookieTok = parseCookieHeader(req.headers.cookie, OWNER_COOKIE_NAME);
    if (cookieTok) return { token: cookieTok, viaCookie: true };
    return { token: undefined, viaCookie: false };
  };

  const requireOwner: express.RequestHandler = (req, res, next) => {
    const { token, viaCookie } = resolveRequestOwnerToken(req);
    if (!verifyOwnerToken(token)) {
      res.status(401).json({ error: 'Owner authentication required.' });
      return;
    }
    if (
      viaCookie &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
      !isSameOriginForCookieMutation(req)
    ) {
      res.status(403).json({ error: 'Cross-origin cookie request rejected.' });
      return;
    }
    next();
  };

  // Load-balancer readiness & liveness probe (no sensitive internals)
  app.get('/api/health', readLimiter, (_req, res) => {
    res.json({
      status: 'ok',
      uptimeSeconds: Math.floor(process.uptime()),
      queueDepth: jobQueue.getDepth(),
    });
  });

  // Owner-only operational telemetry (p95 latency, cache stats, circuit breakers, job queue, backups)
  app.get('/api/owner/ops/status', readLimiter, requireOwner, (_req, res) => {
    const backupFiles = fs.existsSync(BACKUPS_DIR)
      ? fs
          .readdirSync(BACKUPS_DIR)
          .filter((f) => /^portfolio-backup-[0-9TZ-]+\.json$/.test(f))
          .sort()
          .reverse()
      : [];
    res.json({
      cache: responseCache.stats(),
      latency: latencyTracker.summary(),
      circuitBreakers: [youtubeBreaker.snapshot(), socialBreaker.snapshot()],
      jobQueue: jobQueue.snapshot(),
      backups: {
        count: backupFiles.length,
        latestFile: backupFiles[0] ?? null,
        lastBackupAt: lastBackupAt ? new Date(lastBackupAt).toISOString() : null,
      },
      passwordAlgorithm: isArgon2Hash(db.ownerAuth.passcodeHash)
        ? 'argon2id'
        : db.ownerAuth.passcodeHash
          ? 'scrypt'
          : 'unclaimed',
    });
  });

  // Owner-only manual backup snapshot trigger
  app.post('/api/owner/backup', writeLimiter, requireOwner, (_req, res) => {
    try {
      saveDatabase(db);
      const result = createRotatingBackup(STORE_PATH, BACKUPS_DIR, {
        maxBackups: 7,
        minIntervalMs: 0,
        lastBackupAt: 0,
      });
      if (result.created) {
        lastBackupAt = result.timestamp;
      }
      res.json({
        ok: result.created,
        timestamp: result.timestamp ? new Date(result.timestamp).toISOString() : null,
      });
    } catch {
      res.status(500).json({ error: 'Backup snapshot failed.' });
    }
  });

  // Owner logout (clears secure HttpOnly cookie)
  app.post('/api/owner/logout', authLimiter, (_req, res) => {
    clearOwnerSessionCookie(res);
    res.json({ ok: true });
  });

  // Owner session status (publicly safe booleans only)
  app.get('/api/owner/session', authLimiter, (req, res) => {
    const { token } = resolveRequestOwnerToken(req);
    const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
    res.json({
      authenticated: verifyOwnerToken(token),
      claimed: Boolean(db.ownerAuth.passcodeHash) || Boolean(envPasscode),
      envConfigured: Boolean(envPasscode),
    });
  });

  // First-run owner passcode claim (Argon2id hashed; only allowed when unset in env and not yet claimed)
  app.post('/api/owner/claim', authLimiter, async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
      return;
    }
    const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
    if (envPasscode || db.ownerAuth.passcodeHash) {
      res.status(409).json({ error: 'Owner passcode has already been configured.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({ error: 'Choose an owner password between 4 and 64 characters.' });
      return;
    }
    const passcodeHash = await hashPasswordArgon2id(passcode);
    db = {
      ...db,
      ownerAuth: { passcodeHash, salt: null },
    };
    saveDatabase(db);
    const sessionToken = signOwnerToken();
    setOwnerSessionCookie(res, sessionToken);
    res.json({ token: sessionToken, claimed: true });
  });

  // Owner sign-in (Argon2id verification with transparent scrypt upgrade)
  app.post('/api/owner/login', authLimiter, async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Enter your owner password.' });
      return;
    }

    const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
    if (envPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Incorrect owner password.' });
        return;
      }
      const sessionToken = signOwnerToken();
      setOwnerSessionCookie(res, sessionToken);
      res.json({ token: sessionToken });
      return;
    }

    if (!db.ownerAuth.passcodeHash) {
      res.status(409).json({
        error: 'No owner password claimed yet. Use Claim Owner Studio to set your password.',
      });
      return;
    }

    const check = await verifyStoredPassword(
      passcode,
      db.ownerAuth.passcodeHash,
      db.ownerAuth.salt,
    );
    if (!check.valid) {
      res.status(401).json({ error: 'Incorrect owner password.' });
      return;
    }

    if (check.needsUpgrade) {
      try {
        const upgradedHash = await hashPasswordArgon2id(passcode);
        db = {
          ...db,
          ownerAuth: { passcodeHash: upgradedHash, salt: null },
        };
        saveDatabase(db);
      } catch {
        // Non-fatal: login already verified
      }
    }

    const sessionToken = signOwnerToken();
    setOwnerSessionCookie(res, sessionToken);
    res.json({ token: sessionToken });
  });

  // Exchange a verified Google Firebase ID token (sucharitghoshdpsv@gmail.com) for an owner server session token
  app.post('/api/owner/google-session', authLimiter, async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many authentication attempts. Please wait a moment.' });
      return;
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken || !FIREBASE_PROJECT_ID) {
      res.status(401).json({ error: 'Google ID token verification unavailable.' });
      return;
    }

    let verified = null;
    try {
      verified = await verifyFirebaseOwnerIdToken(
        idToken,
        FIREBASE_PROJECT_ID,
        OWNER_GOOGLE_EMAIL,
      );
    } catch {
      res.status(503).json({ error: 'Could not verify Google sign-in right now.' });
      return;
    }

    if (!verified) {
      res.status(401).json({ error: 'Verified owner Google account required.' });
      return;
    }

    const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
    const rawStudioAuth = req.body?.studioAuth;
    if (
      !envPasscode &&
      rawStudioAuth &&
      typeof rawStudioAuth === 'object' &&
      !Array.isArray(rawStudioAuth) &&
      typeof rawStudioAuth.passcodeHash === 'string' &&
      /^[a-f0-9]{128}$/i.test(rawStudioAuth.passcodeHash) &&
      typeof rawStudioAuth.salt === 'string' &&
      /^[a-f0-9]{32}$/i.test(rawStudioAuth.salt)
    ) {
      const nextHash = rawStudioAuth.passcodeHash.toLowerCase();
      const nextSalt = rawStudioAuth.salt.toLowerCase();
      if (db.ownerAuth.passcodeHash !== nextHash || db.ownerAuth.salt !== nextSalt) {
        db = {
          ...db,
          ownerAuth: { passcodeHash: nextHash, salt: nextSalt },
        };
        saveDatabase(db);
      }
    }

    const sessionToken = signOwnerToken();
    setOwnerSessionCookie(res, sessionToken);
    res.json({
      token: sessionToken,
      email: verified.email,
      claimed: Boolean(db.ownerAuth.passcodeHash) || Boolean(envPasscode),
      envConfigured: Boolean(envPasscode),
      studioAuth:
        !envPasscode &&
        db.ownerAuth.passcodeHash &&
        db.ownerAuth.salt &&
        !isArgon2Hash(db.ownerAuth.passcodeHash)
          ? {
              passcodeHash: db.ownerAuth.passcodeHash,
              salt: db.ownerAuth.salt,
            }
          : undefined,
    });
  });

  // Update owner password (Owner-only; Argon2id + scrypt legacy sync pair for cloud rules compatibility)
  app.post('/api/owner/password', authLimiter, requireOwner, async (req, res) => {
    const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
    if (envPasscode) {
      res.status(400).json({ error: 'Owner password is managed via environment configuration.' });
      return;
    }
    const nextPasscode =
      typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (nextPasscode.length < 4 || nextPasscode.length > 64) {
      res.status(400).json({ error: 'Password must be between 4 and 64 characters.' });
      return;
    }
    const passcodeHash = await hashPasswordArgon2id(nextPasscode);
    const legacySalt = crypto.randomBytes(16).toString('hex');
    const legacyScryptHash = hashPasscodeScrypt(nextPasscode, legacySalt);
    db = {
      ...db,
      ownerAuth: { passcodeHash, salt: null },
    };
    saveDatabase(db);
    res.json({
      ok: true,
      studioAuth: { passcodeHash: legacyScryptHash, salt: legacySalt },
    });
  });

  // Public paginated links endpoint (with category & search query filtering)
  app.get('/api/links', readLimiter, (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase().slice(0, 120) : '';
    const filtered = db.portfolio.links
      .filter((l) => l.visible)
      .filter((l) => {
        if (category === 'video') return l.category === 'video';
        if (category === 'social') return l.category === 'social';
        if (category === 'other') return l.category !== 'video' && l.category !== 'social';
        return true;
      })
      .filter((l) => {
        if (!q) return true;
        return (
          l.title.toLowerCase().includes(q) ||
          l.subtitle.toLowerCase().includes(q) ||
          (l.metricLabel || '').toLowerCase().includes(q)
        );
      })
      .map(({ clicks: _c, ...rest }) => rest);

    res.json(paginateArray(filtered, req.query.page, req.query.limit, 12, 100));
  });

  // Public paginated gallery photos endpoint
  app.get('/api/gallery', readLimiter, (req, res) => {
    const bird = typeof req.query.bird === 'string' ? req.query.bird.trim().toLowerCase() : 'all';
    const visiblePhotos = (db.portfolio.galleryPhotos ?? [])
      .filter((p) => p.visible)
      .filter((p) => (bird === 'coco' || bird === 'mico' || bird === 'duo' ? p.birdTag === bird : true));
    res.json(paginateArray(visiblePhotos, req.query.page, req.query.limit, 12, 60));
  });

  // Public portfolio payload (cached + ZERO analytics, ZERO click counts, ZERO subscriber emails)
  app.get('/api/portfolio', readLimiter, async (_req, res) => {
    if (
      db.portfolio.youtubeSync?.weeklyAutoSync &&
      isWeeklySyncDue(db.portfolio.youtubeSync?.lastSyncedAt)
    ) {
      jobQueue.enqueue(
        'youtube-weekly-sync',
        async () => {
          await youtubeBreaker.execute(() => syncCocoYoutubeFeed(false));
          responseCache.invalidate('public:', true);
        },
        { dedupeKey: 'youtube-sync', maxRetries: 1 },
      );
    }

    const cachedPayload = responseCache.get<PublicPortfolioPayload>('public:portfolio');
    if (cachedPayload) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cachedPayload);
      return;
    }

    const cachedSocials = db.portfolio.insightsConfig?.liveSocialMetrics;
    const lastFetchedMs = Date.parse(cachedSocials?.lastFetchedAt || '');
    const socialsStale =
      !cachedSocials ||
      cachedSocials.platforms.length === 0 ||
      !Number.isFinite(lastFetchedMs) ||
      Date.now() - lastFetchedMs >= SOCIAL_METRICS_CACHE_MS;
    if (socialsStale) {
      await Promise.race([
        socialBreaker.execute(() => syncLiveSocialMetrics(false)).catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 3500)),
      ]);
    }
    const payload = toPublicPayload(db.portfolio);
    responseCache.set('public:portfolio', payload, 30_000);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  });

  // Live public social follower metrics endpoint for real-time Bio Hub refreshes
  app.get('/api/social-stats/live', externalSyncLimiter, async (req, res) => {
    const token = extractBearerToken(req);
    const isOwnerReq = verifyOwnerToken(token);
    const wantsForce = req.query.force === '1';
    let shouldForce = false;
    if (wantsForce) {
      if (isOwnerReq || Date.now() - lastAnonSocialForceAt >= 30_000) {
        shouldForce = true;
        if (!isOwnerReq) {
          lastAnonSocialForceAt = Date.now();
        }
      }
    }
    try {
      const fallbackSnapshot: LiveSocialMetricsSnapshot =
        db.portfolio.insightsConfig?.liveSocialMetrics ?? {
          lastFetchedAt: null,
          platforms: [],
          posts: [],
        };
      const snapshot = await Promise.race([
        socialBreaker.execute(
          () => syncLiveSocialMetrics(shouldForce),
          () => fallbackSnapshot,
        ),
        new Promise<LiveSocialMetricsSnapshot>((resolve) =>
          setTimeout(() => resolve(fallbackSnapshot), 4500),
        ),
      ]);
      res.json({
        ok: true,
        lastFetchedAt: snapshot.lastFetchedAt,
        platforms: snapshot.platforms,
      });
    } catch {
      const fallback = db.portfolio.insightsConfig?.liveSocialMetrics;
      res.json({
        ok: true,
        lastFetchedAt: fallback?.lastFetchedAt ?? null,
        platforms: fallback?.platforms ?? [],
      });
    }
  });

  // Refresh recent Shorts + 1 latest weekly video from @Coco_the_birb YouTube channel (rate-limited)
  app.post('/api/youtube/refresh', externalSyncLimiter, async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const token = extractBearerToken(req);
    const isAuthenticatedOwner = verifyOwnerToken(token);
    if (!isAuthenticatedOwner && !checkYoutubeRefreshRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many YouTube refresh requests. Please wait a moment.' });
      return;
    }

    const canFetchNow =
      isAuthenticatedOwner || Date.now() - lastAnonYoutubeRefreshAt >= 60_000;
    let result = { updated: false, shortsCount: 0, hasVideo: false };
    if (canFetchNow) {
      if (!isAuthenticatedOwner) {
        lastAnonYoutubeRefreshAt = Date.now();
      }
      result = await youtubeBreaker.execute(
        () => syncCocoYoutubeFeed(true),
        () => ({ updated: false, shortsCount: 0, hasVideo: false }),
      );
      if (result.updated) {
        responseCache.invalidate('public:', true);
      }
    }

    const links = isAuthenticatedOwner
      ? db.portfolio.links
      : db.portfolio.links.map(({ clicks: _c, ...rest }) => rest);

    res.json({
      ok: true,
      updated: result.updated,
      shortsCount: result.shortsCount,
      hasVideo: result.hasVideo,
      links,
      youtubeSync: db.portfolio.youtubeSync,
    });
  });

  // Owner full portfolio + analytics payload (Owner-only)
  app.get('/api/owner/portfolio', readLimiter, requireOwner, async (_req, res) => {
    try {
      await syncLiveSocialMetrics(false);
    } catch {
      // Return cached DB state if external sites briefly fail
    }
    res.json(db.portfolio);
  });

  // Live social media data sync (Owner-only)
  app.post('/api/owner/social-sync', externalSyncLimiter, requireOwner, async (_req, res) => {
    try {
      const liveSocialMetrics = await socialBreaker.execute(() =>
        syncLiveSocialMetrics(true),
      );
      responseCache.invalidate('public:', true);
      res.json({
        ok: true,
        liveSocialMetrics,
        insightsConfig: db.portfolio.insightsConfig,
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to sync social media sites right now.',
      });
    }
  });

  // Construct Instagram OAuth authorization URL (Owner-only, signed single-use state)
  app.get('/api/auth/instagram/url', authLimiter, requireOwner, (req, res) => {
    const cleanAppUrl = resolveHubBaseUrl(req);
    const redirectUri = `${cleanAppUrl}/auth/instagram/callback`;
    const appId = (
      process.env.INSTAGRAM_APP_ID ||
      process.env.INSTAGRAM_CLIENT_ID ||
      ''
    ).trim();

    if (!appId) {
      res.json({
        url: '',
        redirectUri,
        configured: false,
        error:
          'INSTAGRAM_APP_ID environment variable is not configured. You can also connect instantly by entering a Graph API Access Token.',
      });
      return;
    }

    const oauthState = createSignedOAuthState(SESSION_SECRET);
    const authUrl = buildInstagramAuthorizeUrl(appId, redirectUri, oauthState);
    res.json({
      url: authUrl,
      redirectUri,
      configured: true,
    });
  });

  // OAuth popup callback handler with HTML escaping, signed state validation & strict postMessage origin
  const instagramCallbackHandler: express.RequestHandler = async (req, res) => {
    const code = typeof req.query?.code === 'string' ? req.query.code.trim() : '';
    const stateParam = typeof req.query?.state === 'string' ? req.query.state.trim() : '';
    const error = typeof req.query?.error === 'string' ? req.query.error : undefined;
    const errorDescription =
      typeof req.query?.error_description === 'string'
        ? req.query.error_description
        : undefined;

    if (error || !code) {
      const errNote = errorDescription || error || 'Authorization code not provided';
      res.status(400).send(`<!DOCTYPE html>
<html>
  <head><meta charset="utf-8" /><title>Instagram Connection Failed</title></head>
  <body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0b0f09; color: #f87171;">
    <div style="text-align: center; max-width: 440px; padding: 24px;">
      <h2>Instagram Connection Failed</h2>
      <p style="color: #9ca3af; font-size: 14px;">${escapeHtml(errNote)}</p>
      <button id="close-btn" type="button" style="margin-top: 16px; padding: 8px 16px; background: #27272a; color: white; border: none; border-radius: 6px; cursor: pointer;">Close Window</button>
    </div>
    <script>
      document.getElementById('close-btn')?.addEventListener('click', function () { window.close(); });
      if (window.opener) {
        window.opener.postMessage({ type: 'OAUTH_AUTH_ERROR', error: ${safeJsonForScript(errNote)} }, window.location.origin);
      }
    </script>
  </body>
</html>`);
      return;
    }

    if (!verifySignedOAuthState(stateParam, SESSION_SECRET, consumedOAuthStates)) {
      const stateErr = 'Invalid or expired OAuth state parameter. Please restart the connection from Owner Insights.';
      res.status(403).send(`<!DOCTYPE html>
<html>
  <head><meta charset="utf-8" /><title>Instagram Connection Blocked</title></head>
  <body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0b0f09; color: #f87171;">
    <div style="text-align: center; max-width: 440px; padding: 24px;">
      <h2>Instagram Connection Blocked</h2>
      <p style="color: #9ca3af; font-size: 14px;">${escapeHtml(stateErr)}</p>
      <button id="close-btn" type="button" style="margin-top: 16px; padding: 8px 16px; background: #27272a; color: white; border: none; border-radius: 6px; cursor: pointer;">Close Window</button>
    </div>
    <script>
      document.getElementById('close-btn')?.addEventListener('click', function () { window.close(); });
      if (window.opener) {
        window.opener.postMessage({ type: 'OAUTH_AUTH_ERROR', error: ${safeJsonForScript(stateErr)} }, window.location.origin);
      }
    </script>
  </body>
</html>`);
      return;
    }

    const cleanAppUrl = resolveHubBaseUrl(req);
    const redirectUri = `${cleanAppUrl}/auth/instagram/callback`;
    const appId = (
      process.env.INSTAGRAM_APP_ID ||
      process.env.INSTAGRAM_CLIENT_ID ||
      ''
    ).trim();
    const appSecret = (
      process.env.INSTAGRAM_APP_SECRET ||
      process.env.INSTAGRAM_CLIENT_SECRET ||
      ''
    ).trim();

    try {
      const tokens = await exchangeInstagramCodeForToken(
        code,
        appId,
        appSecret,
        redirectUri,
      );
      const profile = await fetchInstagramGraphProfile(
        tokens.accessToken,
        tokens.userId || 'me',
      );

      db = {
        ...db,
        instagramAuth: {
          accessToken: tokens.accessToken,
          userId: tokens.userId || profile.id,
          username: profile.username,
          connectedAt: new Date().toISOString(),
          tokenType: 'oauth',
        },
      };
      saveDatabase(db);
      void syncLiveSocialMetrics(true).catch(() => {});

      res.send(`<!DOCTYPE html>
<html>
  <head><meta charset="utf-8" /><title>Instagram Connected</title></head>
  <body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0b0f09; color: #e5e7eb;">
    <div style="text-align: center; max-width: 440px; padding: 24px;">
      <h2 style="color: #4ade80;">Instagram Connected!</h2>
      <p style="color: #9ca3af; font-size: 14px;">Successfully connected @${escapeHtml(profile.username)} with Instagram Graph API.</p>
      <p style="color: #71717a; font-size: 12px;">This window will close automatically.</p>
    </div>
    <script>
      if (window.opener) {
        window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', provider: 'instagram', username: ${safeJsonForScript(profile.username)} }, window.location.origin);
        setTimeout(function () { window.close(); }, 700);
      } else {
        window.location.href = '/';
      }
    </script>
  </body>
</html>`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown token exchange error';
      res.status(400).send(`<!DOCTYPE html>
<html>
  <head><meta charset="utf-8" /><title>Instagram Connection Error</title></head>
  <body style="font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #0b0f09; color: #f87171;">
    <div style="text-align: center; max-width: 440px; padding: 24px;">
      <h2>Instagram Token Error</h2>
      <p style="color: #9ca3af; font-size: 14px;">${escapeHtml(msg)}</p>
      <button id="close-btn" type="button" style="margin-top: 16px; padding: 8px 16px; background: #27272a; color: white; border: none; border-radius: 6px; cursor: pointer;">Close Window</button>
    </div>
    <script>
      document.getElementById('close-btn')?.addEventListener('click', function () { window.close(); });
      if (window.opener) {
        window.opener.postMessage({ type: 'OAUTH_AUTH_ERROR', error: ${safeJsonForScript(msg)} }, window.location.origin);
      }
    </script>
  </body>
</html>`);
    }
  };

  app.get(
    ['/auth/instagram/callback', '/auth/instagram/callback/'],
    authLimiter,
    instagramCallbackHandler,
  );
  app.get(['/auth/callback', '/auth/callback/'], authLimiter, instagramCallbackHandler);

  // Direct Instagram Graph API Token entry (Owner-only)
  app.post('/api/instagram/token', authLimiter, requireOwner, async (req, res) => {
    const rawToken =
      typeof req.body?.accessToken === 'string'
        ? req.body.accessToken.trim()
        : '';
    const userId =
      typeof req.body?.userId === 'string' ? req.body.userId.trim() : 'me';

    if (!rawToken) {
      res.status(400).json({ error: 'Access token is required.' });
      return;
    }

    try {
      const profile = await fetchInstagramGraphProfile(rawToken, userId);

      db = {
        ...db,
        instagramAuth: {
          accessToken: rawToken,
          userId: profile.id || userId,
          username: profile.username,
          connectedAt: new Date().toISOString(),
          tokenType: 'manual',
        },
      };
      saveDatabase(db);
      const updatedSnapshot = await syncLiveSocialMetrics(true);

      res.json({
        ok: true,
        profile,
        liveSocialMetrics: updatedSnapshot,
        insightsConfig: db.portfolio.insightsConfig,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Invalid Instagram Graph API token.';
      res.status(400).json({ error: msg });
    }
  });

  // Manual Instagram followers & posts editor (Owner-only)
  app.post('/api/instagram/manual', writeLimiter, requireOwner, async (req, res) => {
    if (req.body?.clear === true) {
      db = {
        ...db,
        instagramManualOverride: undefined,
      };
      saveDatabase(db);
      const updatedSnapshot = await syncLiveSocialMetrics(true);
      res.json({
        ok: true,
        cleared: true,
        liveSocialMetrics: updatedSnapshot,
        insightsConfig: db.portfolio.insightsConfig,
      });
      return;
    }

    const rawFollowers = req.body?.followersCount;
    const followersNum =
      typeof rawFollowers === 'number'
        ? rawFollowers
        : typeof rawFollowers === 'string' && rawFollowers.trim() !== ''
          ? Number(rawFollowers.replace(/,/g, '').trim())
          : NaN;

    if (
      !Number.isFinite(followersNum) ||
      followersNum < 0 ||
      followersNum > 1_000_000_000
    ) {
      res.status(400).json({
        error: 'Enter a valid non-negative Instagram followers count.',
      });
      return;
    }

    const rawMedia = req.body?.mediaCount;
    let mediaCount: number | undefined;
    if (rawMedia !== undefined && rawMedia !== null && String(rawMedia).trim() !== '') {
      const parsedMedia =
        typeof rawMedia === 'number'
          ? rawMedia
          : Number(String(rawMedia).replace(/,/g, '').trim());
      if (!Number.isFinite(parsedMedia) || parsedMedia < 0 || parsedMedia > 10_000_000) {
        res.status(400).json({
          error: 'Enter a valid non-negative Instagram posts count.',
        });
        return;
      }
      mediaCount = Math.round(parsedMedia);
    }

    const username =
      typeof req.body?.username === 'string' && req.body.username.trim()
        ? req.body.username.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 60) || undefined
        : undefined;

    db = {
      ...db,
      instagramManualOverride: {
        followersCount: Math.round(followersNum),
        mediaCount,
        username,
        updatedAt: new Date().toISOString(),
      },
    };
    saveDatabase(db);
    const updatedSnapshot = await syncLiveSocialMetrics(true);

    res.json({
      ok: true,
      manualOverride: db.instagramManualOverride,
      liveSocialMetrics: updatedSnapshot,
      insightsConfig: db.portfolio.insightsConfig,
    });
  });

  // Disconnect Instagram Graph API (Owner-only)
  app.post('/api/instagram/disconnect', authLimiter, requireOwner, async (_req, res) => {
    db = {
      ...db,
      instagramAuth: undefined,
      instagramManualOverride: undefined,
      portfolio: {
        ...db.portfolio,
        insightsConfig: {
          ...(db.portfolio.insightsConfig || {
            planStatus: 'free-unlimited',
            connectedSocialIds: [],
            completedChecklistIds: [],
            feedbackSubmissions: [],
          }),
          instagramGraphConfig: {
            connected: false,
          },
        },
      },
    };
    saveDatabase(db);
    const updated = await syncLiveSocialMetrics(true);
    res.json({
      ok: true,
      liveSocialMetrics: updated,
      insightsConfig: db.portfolio.insightsConfig,
    });
  });

  // Instagram Graph API connection status endpoint (detailed config strictly for authenticated owner)
  app.get('/api/instagram/status', readLimiter, (req, res) => {
    const token = extractBearerToken(req);
    const isAuthenticatedOwner = verifyOwnerToken(token);
    const hasEnvToken = Boolean(
      (process.env.INSTAGRAM_ACCESS_TOKEN || '').trim(),
    );
    const hasDbToken = Boolean(db.instagramAuth?.accessToken);
    const hasManualOverride = Boolean(db.instagramManualOverride);
    const isConnected = hasEnvToken || hasDbToken || hasManualOverride;

    if (!isAuthenticatedOwner) {
      res.json({
        connected: isConnected,
        isAuthenticatedOwner: false,
      });
      return;
    }

    const cleanAppUrl = resolveHubBaseUrl(req);
    const redirectUri = `${cleanAppUrl}/auth/instagram/callback`;
    const sharedRedirectUri =
      'https://ais-pre-ozxat5xzpu55hq26hk7hyd-867490999412.asia-northeast1.run.app/auth/instagram/callback';
    const appId = (
      process.env.INSTAGRAM_APP_ID ||
      process.env.INSTAGRAM_CLIENT_ID ||
      ''
    ).trim();

    const config = db.portfolio.insightsConfig?.instagramGraphConfig;

    res.json({
      connected: isConnected,
      username:
        config?.username ||
        db.instagramAuth?.username ||
        db.instagramManualOverride?.username ||
        (hasEnvToken ? 'Configured via ENV' : undefined),
      followersCount: config?.followersCount,
      mediaCount: config?.mediaCount,
      connectedAt:
        config?.connectedAt ||
        db.instagramAuth?.connectedAt ||
        db.instagramManualOverride?.updatedAt,
      tokenType: hasEnvToken
        ? 'env'
        : db.instagramAuth?.tokenType ||
          (hasManualOverride ? 'manual_count' : 'none'),
      manualOverride: db.instagramManualOverride ?? null,
      appIdConfigured: Boolean(appId),
      redirectUri,
      sharedRedirectUri,
      isAuthenticatedOwner: true,
    });
  });

  // Update portfolio configuration (Owner-only, schema & URL sanitized)
  app.put('/api/owner/portfolio', writeLimiter, requireOwner, (req, res) => {
    const incoming = req.body as Partial<PortfolioState> | undefined;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      res.status(400).json({ error: 'Invalid portfolio payload.' });
      return;
    }

    const nextTheme =
      typeof incoming.theme === 'string' &&
      Object.values(ThemeId).includes(incoming.theme as ThemeId)
        ? (incoming.theme as ThemeId)
        : db.portfolio.theme;

    const rawProfile =
      incoming.profile && typeof incoming.profile === 'object' && !Array.isArray(incoming.profile)
        ? incoming.profile
        : db.portfolio.profile;

    const cleanProfile = {
      name:
        typeof rawProfile.name === 'string'
          ? rawProfile.name.slice(0, 120)
          : db.portfolio.profile.name,
      handle:
        typeof rawProfile.handle === 'string'
          ? rawProfile.handle.slice(0, 80)
          : db.portfolio.profile.handle,
      role:
        typeof rawProfile.role === 'string'
          ? rawProfile.role.slice(0, 140)
          : db.portfolio.profile.role,
      location:
        typeof rawProfile.location === 'string'
          ? rawProfile.location.slice(0, 140)
          : db.portfolio.profile.location,
      availability:
        typeof rawProfile.availability === 'string'
          ? rawProfile.availability.slice(0, 140)
          : db.portfolio.profile.availability,
      bio:
        typeof rawProfile.bio === 'string'
          ? rawProfile.bio.slice(0, 600)
          : db.portfolio.profile.bio,
      avatarUrl:
        typeof rawProfile.avatarUrl === 'string'
          ? sanitizeSafeAssetUrl(rawProfile.avatarUrl) ?? db.portfolio.profile.avatarUrl
          : db.portfolio.profile.avatarUrl,
      contactEmail:
        typeof rawProfile.contactEmail === 'string'
          ? rawProfile.contactEmail.replace(/[\r\n\0<>]/g, '').trim().slice(0, 254)
          : db.portfolio.profile.contactEmail,
      primaryCtaLabel:
        typeof rawProfile.primaryCtaLabel === 'string'
          ? rawProfile.primaryCtaLabel.slice(0, 80)
          : db.portfolio.profile.primaryCtaLabel,
      primaryCtaUrl:
        typeof rawProfile.primaryCtaUrl === 'string'
          ? sanitizeHrefUrl(rawProfile.primaryCtaUrl) ?? db.portfolio.profile.primaryCtaUrl
          : db.portfolio.profile.primaryCtaUrl,
    };

    const allowedCategories = new Set([
      'video',
      'social',
      'work',
      'writing',
      'open-source',
      'contact',
    ]);
    const allowedSourceTags = new Set(['weekly-video', 'recent-short', 'manual']);
    const allowedPlatforms = new Set([
      'youtube',
      'instagram',
      'threads',
      'facebook',
      'github',
      'x',
      'linkedin',
      'dribbble',
      'email',
    ]);

    const nextLinks: PortfolioLink[] = Array.isArray(incoming.links)
      ? incoming.links.slice(0, 100).flatMap((item): PortfolioLink[] => {
          if (!item || typeof item !== 'object') return [];
          if (typeof item.id !== 'string' || typeof item.title !== 'string') {
            return [];
          }
          const existingLink = db.portfolio.links.find((l) => l.id === item.id);
          const safeUrl = sanitizeHrefUrl(String(item.url ?? '')) ?? existingLink?.url;
          if (!safeUrl) {
            return [];
          }
          const safeThumb =
            typeof item.thumbnail === 'string' && item.thumbnail.trim()
              ? sanitizeSafeAssetUrl(item.thumbnail) ?? existingLink?.thumbnail
              : undefined;
          const cleanCategory =
            typeof item.category === 'string' && allowedCategories.has(item.category)
              ? item.category
              : existingLink?.category ?? 'work';
          const cleanSourceTag =
            typeof item.sourceTag === 'string' && allowedSourceTags.has(item.sourceTag)
              ? item.sourceTag
              : undefined;
          return [
            {
              id: item.id.slice(0, 120),
              title: item.title.slice(0, 200),
              subtitle: typeof item.subtitle === 'string' ? item.subtitle.slice(0, 400) : '',
              url: safeUrl,
              category: cleanCategory,
              featured: Boolean(item.featured),
              thumbnail: safeThumb,
              year: typeof item.year === 'string' ? item.year.slice(0, 16) : undefined,
              metricLabel:
                typeof item.metricLabel === 'string' ? item.metricLabel.slice(0, 100) : undefined,
              isProtected: Boolean(item.isProtected),
              sourceTag: cleanSourceTag,
              clicks:
                typeof item.clicks === 'number' && Number.isFinite(item.clicks) && item.clicks >= 0
                  ? Math.round(item.clicks)
                  : 0,
              visible: item.visible !== false,
            },
          ];
        })
      : db.portfolio.links;

    const nextSocials: SocialAccount[] = Array.isArray(incoming.socials)
      ? incoming.socials.slice(0, 25).flatMap((item): SocialAccount[] => {
          if (!item || typeof item !== 'object') return [];
          if (typeof item.id !== 'string' || typeof item.label !== 'string') {
            return [];
          }
          const existingSocial = db.portfolio.socials.find((s) => s.id === item.id);
          const safeUrl = sanitizeHrefUrl(String(item.url ?? '')) ?? existingSocial?.url;
          if (!safeUrl) {
            return [];
          }
          const cleanPlatform =
            typeof item.platform === 'string' && allowedPlatforms.has(item.platform)
              ? item.platform
              : existingSocial?.platform ?? 'youtube';
          return [
            {
              id: item.id.slice(0, 80),
              platform: cleanPlatform,
              label: item.label.slice(0, 60),
              handle: typeof item.handle === 'string' ? item.handle.slice(0, 100) : '',
              url: safeUrl,
              enabled: Boolean(item.enabled),
              clicks:
                typeof item.clicks === 'number' && Number.isFinite(item.clicks) && item.clicks >= 0
                  ? Math.round(item.clicks)
                  : 0,
            },
          ];
        })
      : db.portfolio.socials;

    const cleanCustomDomain =
      incoming.customDomain &&
      typeof incoming.customDomain === 'object' &&
      !Array.isArray(incoming.customDomain)
        ? {
            ...db.portfolio.customDomain,
            slug:
              typeof incoming.customDomain.slug === 'string' && incoming.customDomain.slug.trim()
                ? incoming.customDomain.slug.trim().slice(0, 80)
                : db.portfolio.customDomain.slug,
          }
        : db.portfolio.customDomain;

    const cleanSecurity =
      incoming.security && typeof incoming.security === 'object' && !Array.isArray(incoming.security)
        ? {
            fullSiteLocked: Boolean(incoming.security.fullSiteLocked),
            passcodeHash:
              typeof incoming.security.passcodeHash === 'string' &&
              /^[a-f0-9]{64}$/i.test(incoming.security.passcodeHash)
                ? incoming.security.passcodeHash.toLowerCase()
                : db.portfolio.security.passcodeHash,
            hint:
              typeof incoming.security.hint === 'string'
                ? incoming.security.hint.slice(0, 140)
                : db.portfolio.security.hint,
            isDefaultDemoCode: Boolean(incoming.security.isDefaultDemoCode),
          }
        : db.portfolio.security;

    const cleanSeo =
      incoming.seo && typeof incoming.seo === 'object' && !Array.isArray(incoming.seo)
        ? {
            title:
              typeof incoming.seo.title === 'string'
                ? incoming.seo.title.slice(0, 160)
                : db.portfolio.seo.title,
            description:
              typeof incoming.seo.description === 'string'
                ? incoming.seo.description.slice(0, 400)
                : db.portfolio.seo.description,
            keywords:
              typeof incoming.seo.keywords === 'string'
                ? incoming.seo.keywords.slice(0, 300)
                : db.portfolio.seo.keywords,
            ogSiteName:
              typeof incoming.seo.ogSiteName === 'string'
                ? incoming.seo.ogSiteName.slice(0, 100)
                : db.portfolio.seo.ogSiteName,
            robotsIndex: Boolean(incoming.seo.robotsIndex),
          }
        : db.portfolio.seo;

    const mergedIncomingLivePlatforms = Array.isArray(incoming.publicSocialStats)
      ? mergeFresherSocialPlatforms(
          db.portfolio.insightsConfig?.liveSocialMetrics?.platforms ?? [],
          incoming.publicSocialStats.filter(
            (p): p is LiveSocialPlatformMetric =>
              Boolean(p && typeof p === 'object' && typeof p.platform === 'string'),
          ),
        )
      : db.portfolio.insightsConfig?.liveSocialMetrics?.platforms;

    const syncedIgStat = mergedIncomingLivePlatforms?.find((p) => p.platform === 'instagram');
    if (
      !db.instagramAuth?.accessToken &&
      !process.env.INSTAGRAM_ACCESS_TOKEN &&
      syncedIgStat?.status === 'live' &&
      typeof syncedIgStat.followers === 'number' &&
      Number.isFinite(syncedIgStat.followers)
    ) {
      const incIgMs = Date.parse(syncedIgStat.fetchedAt || '');
      const localIgMs = Date.parse(db.instagramManualOverride?.updatedAt || '');
      if (Number.isFinite(incIgMs) && (!Number.isFinite(localIgMs) || incIgMs > localIgMs)) {
        db = {
          ...db,
          instagramManualOverride: {
            followersCount: Math.max(0, Math.round(syncedIgStat.followers)),
            followersText:
              typeof syncedIgStat.followersText === 'string'
                ? syncedIgStat.followersText.slice(0, 60)
                : `${Math.round(syncedIgStat.followers).toLocaleString()} followers`,
            mediaCount: db.instagramManualOverride?.mediaCount,
            username: syncedIgStat.handle?.replace(/^@+/, '') || db.instagramManualOverride?.username,
            updatedAt: syncedIgStat.fetchedAt,
          },
        };
      }
    }

    const safeInsightsConfig =
      incoming.insightsConfig &&
      typeof incoming.insightsConfig === 'object' &&
      !Array.isArray(incoming.insightsConfig)
        ? {
            ...(db.portfolio.insightsConfig || {
              planStatus: 'free-unlimited' as const,
              connectedSocialIds: [],
              completedChecklistIds: ['setup-bio-hub'],
              feedbackSubmissions: [],
            }),
            ...(mergedIncomingLivePlatforms
              ? {
                  liveSocialMetrics: {
                    lastFetchedAt:
                      db.portfolio.insightsConfig?.liveSocialMetrics?.lastFetchedAt ??
                      mergedIncomingLivePlatforms[0]?.fetchedAt ??
                      null,
                    platforms: mergedIncomingLivePlatforms,
                    posts: db.portfolio.insightsConfig?.liveSocialMetrics?.posts ?? [],
                  },
                }
              : {}),
            connectedSocialIds: Array.isArray(incoming.insightsConfig.connectedSocialIds)
              ? incoming.insightsConfig.connectedSocialIds.filter(
                  (id): id is string => typeof id === 'string' && !FORBIDDEN_RECORD_KEYS.has(id),
                ).slice(0, 20)
              : db.portfolio.insightsConfig?.connectedSocialIds ?? [],
            completedChecklistIds: Array.isArray(incoming.insightsConfig.completedChecklistIds)
              ? incoming.insightsConfig.completedChecklistIds.filter(
                  (id): id is string => typeof id === 'string' && !FORBIDDEN_RECORD_KEYS.has(id),
                ).slice(0, 20)
              : db.portfolio.insightsConfig?.completedChecklistIds ?? ['setup-bio-hub'],
          }
        : db.portfolio.insightsConfig;

    const nextQrColorStyle =
      incoming.qrColorStyle === 'classic' || incoming.qrColorStyle === 'theme'
        ? incoming.qrColorStyle
        : db.portfolio.qrColorStyle ?? 'theme';

    const cleanYoutubeSync =
      incoming.youtubeSync &&
      typeof incoming.youtubeSync === 'object' &&
      !Array.isArray(incoming.youtubeSync)
        ? {
            channelId:
              typeof incoming.youtubeSync.channelId === 'string' &&
              SAFE_YOUTUBE_CHANNEL_RE.test(incoming.youtubeSync.channelId.trim())
                ? incoming.youtubeSync.channelId.trim()
                : db.portfolio.youtubeSync?.channelId || COCO_YOUTUBE_CHANNEL_ID,
            lastSyncedAt:
              typeof incoming.youtubeSync.lastSyncedAt === 'string' ||
              incoming.youtubeSync.lastSyncedAt === null
                ? incoming.youtubeSync.lastSyncedAt
                : db.portfolio.youtubeSync?.lastSyncedAt ?? null,
            weeklyAutoSync:
              typeof incoming.youtubeSync.weeklyAutoSync === 'boolean'
                ? incoming.youtubeSync.weeklyAutoSync
                : db.portfolio.youtubeSync?.weeklyAutoSync ?? true,
          }
        : db.portfolio.youtubeSync;

    const cleanGalleryPhotos: GalleryPhoto[] = Array.isArray(incoming.galleryPhotos)
      ? incoming.galleryPhotos.slice(0, 60).flatMap((item): GalleryPhoto[] => {
          if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
          const id = typeof item.id === 'string' ? item.id.trim().slice(0, 128) : '';
          const title = typeof item.title === 'string' ? item.title.trim().slice(0, 80) : '';
          const safeImg =
            typeof item.imageUrl === 'string' ? sanitizeSafeAssetUrl(item.imageUrl) : null;
          if (!id || !title || !safeImg) return [];
          const birdTag =
            item.birdTag === 'coco' || item.birdTag === 'mico' || item.birdTag === 'duo'
              ? item.birdTag
              : 'coco';
          return [
            {
              id,
              title,
              caption: typeof item.caption === 'string' ? item.caption.trim().slice(0, 260) : '',
              imageUrl: safeImg,
              birdTag,
              dateLabel:
                typeof item.dateLabel === 'string' ? item.dateLabel.trim().slice(0, 32) : '',
              objectPosition:
                typeof item.objectPosition === 'string'
                  ? item.objectPosition.trim().slice(0, 40)
                  : 'object-center',
              likes:
                typeof item.likes === 'number' && Number.isFinite(item.likes) && item.likes >= 0
                  ? Math.min(10_000_000, Math.round(item.likes))
                  : 0,
              visible: item.visible !== false,
              createdAt:
                typeof item.createdAt === 'string'
                  ? item.createdAt.slice(0, 64)
                  : new Date().toISOString(),
            },
          ];
        })
      : db.portfolio.galleryPhotos ?? structuredClone(SEED_GALLERY_PHOTOS);

    db = {
      ...db,
      portfolio: {
        ...db.portfolio,
        theme: nextTheme,
        darkMode:
          typeof incoming.darkMode === 'boolean'
            ? incoming.darkMode
            : db.portfolio.darkMode,
        qrColorStyle: nextQrColorStyle,
        profile: cleanProfile,
        links: nextLinks,
        socials: nextSocials,
        customDomain: cleanCustomDomain,
        security: cleanSecurity,
        seo: cleanSeo,
        youtubeSync: cleanYoutubeSync,
        insightsConfig: safeInsightsConfig,
        galleryPhotos: cleanGalleryPhotos,
      },
    };
    saveDatabase(db);
    responseCache.invalidate('public:', true);
    res.json(db.portfolio);
  });

  // Public Gallery upload file serving (strict filename + path confinement)
  app.get('/api/gallery-uploads/:filename', staticLimiter, (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-f0-9-]{8,64}\.(jpg|jpeg|png|webp)$/i.test(filename)) {
      res.status(400).json({ error: 'Invalid image name.' });
      return;
    }
    const resolved = path.resolve(GALLERY_UPLOADS_DIR, filename);
    if (!resolved.startsWith(GALLERY_UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  // Public Gallery photo heart reaction endpoint (rate-limited)
  app.post('/api/gallery/:id/like', publicWriteLimiter, (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkGalleryLikeRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many reactions. Please wait a moment.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const action = req.body?.action === 'unlike' ? 'unlike' : 'like';
    const photos = db.portfolio.galleryPhotos ?? [];
    const target = photos.find((p) => p.id === id && p.visible !== false);
    if (!target) {
      res.status(404).json({ error: 'Photo not found.' });
      return;
    }
    const nextLikes = Math.max(0, Math.min(1_000_000, target.likes + (action === 'unlike' ? -1 : 1)));
    const nextPhotos = photos.map((p) => (p.id === id ? { ...p, likes: nextLikes } : p));
    db = {
      ...db,
      portfolio: {
        ...db.portfolio,
        galleryPhotos: nextPhotos,
      },
    };
    saveDatabase(db);
    res.json({ ok: true, id, likes: nextLikes });
  });

  // Owner-only Gallery CRUD (supports safe URL or compressed image upload)
  app.post('/api/owner/gallery', writeLimiter, requireOwner, idempotencyGuard, (req, res) => {
    const photos = db.portfolio.galleryPhotos ?? [];
    if (photos.length >= 60) {
      res.status(400).json({ error: 'Gallery limit of 60 photos reached.' });
      return;
    }

    let imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';

    // Optional base64 image upload (from client-side resized canvas)
    if (typeof req.body?.imageDataUrl === 'string' && req.body.imageDataUrl.startsWith('data:image/')) {
      const rawDataUrl = req.body.imageDataUrl.trim();
      const match = rawDataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Only JPEG, PNG, or WebP images are supported.' });
        return;
      }
      if (req.body?.storeInlineDataUrl === true && rawDataUrl.length <= 295_000) {
        imageUrl = rawDataUrl;
      } else {
        const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.length === 0 || buffer.length > 750 * 1024) {
          res.status(400).json({ error: 'Uploaded photo must be under 750 KB.' });
          return;
        }
        if (!fs.existsSync(GALLERY_UPLOADS_DIR)) {
          fs.mkdirSync(GALLERY_UPLOADS_DIR, { recursive: true });
        }
        const filename = `${crypto.randomUUID()}.${ext}`;
        const resolved = path.resolve(GALLERY_UPLOADS_DIR, filename);
        if (!resolved.startsWith(GALLERY_UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid upload destination.' });
          return;
        }
        fs.writeFileSync(resolved, buffer);
        imageUrl = `/api/gallery-uploads/${filename}`;
      }
    }

    const validation = validateGalleryPhotoInput({
      ...(req.body as Record<string, unknown>),
      imageUrl,
    });
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const newPhoto: GalleryPhoto = {
      id: `photo-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      title: validation.data.title,
      caption: validation.data.caption,
      imageUrl: validation.data.imageUrl,
      birdTag: validation.data.birdTag,
      dateLabel: validation.data.dateLabel,
      objectPosition: 'object-center',
      likes: 0,
      visible: true,
      createdAt: new Date().toISOString(),
    };

    const nextPhotos = [newPhoto, ...photos];
    db = {
      ...db,
      portfolio: {
        ...db.portfolio,
        galleryPhotos: nextPhotos,
      },
    };
    saveDatabase(db);
    responseCache.invalidate('public:', true);
    res.status(201).json({ ok: true, photo: newPhoto, galleryPhotos: nextPhotos });
  });

  app.patch('/api/owner/gallery/:id', writeLimiter, requireOwner, (req, res) => {
    const id = String(req.params.id || '').trim();
    const photos = db.portfolio.galleryPhotos ?? [];
    const target = photos.find((p) => p.id === id);
    if (!target) {
      res.status(404).json({ error: 'Photo not found.' });
      return;
    }
    const nextPhotos = photos.map((p): GalleryPhoto => {
      if (p.id !== id) return p;
      const rawTag = req.body?.birdTag;
      const birdTag =
        rawTag === 'coco' || rawTag === 'mico' || rawTag === 'duo' ? rawTag : p.birdTag;
      return {
        ...p,
        title: typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 80)
          : p.title,
        caption: typeof req.body?.caption === 'string'
          ? req.body.caption.trim().slice(0, 260)
          : p.caption,
        dateLabel: typeof req.body?.dateLabel === 'string'
          ? req.body.dateLabel.trim().slice(0, 24)
          : p.dateLabel,
        birdTag,
        visible: typeof req.body?.visible === 'boolean' ? req.body.visible : p.visible,
      };
    });
    db = {
      ...db,
      portfolio: {
        ...db.portfolio,
        galleryPhotos: nextPhotos,
      },
    };
    saveDatabase(db);
    responseCache.invalidate('public:', true);
    res.json({ ok: true, galleryPhotos: nextPhotos });
  });

  app.delete('/api/owner/gallery/:id', writeLimiter, requireOwner, (req, res) => {
    const id = String(req.params.id || '').trim();
    const photos = db.portfolio.galleryPhotos ?? [];
    const target = photos.find((p) => p.id === id);
    if (!target) {
      res.status(404).json({ error: 'Photo not found.' });
      return;
    }
    if (target.imageUrl.startsWith('/api/gallery-uploads/')) {
      const filename = path.basename(target.imageUrl);
      const resolved = path.resolve(GALLERY_UPLOADS_DIR, filename);
      if (resolved.startsWith(GALLERY_UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
        try {
          fs.unlinkSync(resolved);
        } catch {
          // Ignore file removal errors
        }
      }
    }
    const nextPhotos = photos.filter((p) => p.id !== id);
    db = {
      ...db,
      portfolio: {
        ...db.portfolio,
        galleryPhotos: nextPhotos,
      },
    };
    saveDatabase(db);
    responseCache.invalidate('public:', true);
    res.json({ ok: true, galleryPhotos: nextPhotos });
  });

  // Owner-only Weekly AI Flock Digest status, schedule, generation, and sending
  app.get('/api/owner/digest', readLimiter, requireOwner, (_req, res) => {
    const digest = ensureWeeklyDigestConfig();
    const delivery = getEmailDeliveryConfig();
    res.json({
      schedule: digest.schedule,
      currentDraft: digest.currentDraft,
      history: digest.history,
      subscriberCount: db.portfolio.analytics.subscribers.length,
      emailDeliveryConfigured: delivery.configured,
      emailDeliveryProvider: delivery.provider,
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      nextScheduledRunAt: computeNextWeeklyDigestRun(digest.schedule),
      latestVideos: getLatestVideoLinks(db.portfolio.links).map((v) => ({
        title: v.title,
        url: v.url,
        metricLabel: v.metricLabel,
      })),
    });
  });

  app.put('/api/owner/digest/schedule', writeLimiter, requireOwner, (req, res) => {
    const digest = ensureWeeklyDigestConfig();
    const nextSchedule = validateWeeklyDigestScheduleInput(
      (req.body ?? {}) as Record<string, unknown>,
      digest.schedule,
    );
    db = {
      ...db,
      weeklyDigest: {
        ...digest,
        schedule: nextSchedule,
      },
    };
    saveDatabase(db);
    res.json({
      ok: true,
      schedule: nextSchedule,
      nextScheduledRunAt: computeNextWeeklyDigestRun(nextSchedule),
    });
  });

  app.post('/api/owner/digest/generate', writeLimiter, requireOwner, async (_req, res) => {
    try {
      const draft = await generateAiWeeklyDigestDraft();
      res.json({ ok: true, currentDraft: draft });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to generate weekly email draft.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/owner/digest/send', writeLimiter, requireOwner, idempotencyGuard, async (req, res) => {
    const digest = ensureWeeklyDigestConfig();
    const incomingDraft = req.body?.draft
      ? sanitizeDigestDraft(
          req.body.draft,
          getLatestVideoLinks(db.portfolio.links).map((v) => v.title),
          digest.currentDraft?.generatedBy ?? 'manual',
        )
      : digest.currentDraft;

    if (!incomingDraft) {
      res.status(400).json({ error: 'Generate or write a weekly email draft first.' });
      return;
    }

    const delivery = getEmailDeliveryConfig();
    if (!delivery.configured) {
      res.status(400).json({
        error:
          'To enable automatic sending, add GMAIL_USER and GMAIL_APP_PASSWORD in Settings > Secrets (no domain needed). Or use Open in Gmail right below to send manually in one click!',
      });
      return;
    }

    const testEmail =
      typeof req.body?.testEmail === 'string'
        ? req.body.testEmail.replace(/[\r\n\0]/g, '').trim().toLowerCase()
        : '';

    let recipients: string[];
    if (testEmail) {
      if (testEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail)) {
        res.status(400).json({ error: 'Enter a valid test email address.' });
        return;
      }
      recipients = [testEmail];
    } else {
      recipients = db.portfolio.analytics.subscribers.map((s) => s.email);
      if (recipients.length === 0) {
        res.status(400).json({ error: 'No Flock subscribers yet to send this email to.' });
        return;
      }
    }

    // Save latest edits before sending
    db = {
      ...db,
      weeklyDigest: {
        ...digest,
        currentDraft: incomingDraft,
      },
    };
    saveDatabase(db);

    const result = await sendDigestEmails({
      draft: incomingDraft,
      recipients,
      trigger: 'manual',
      hubUrl: resolveHubBaseUrl(req),
    });

    res.json({
      ok: result.sentCount > 0,
      sentCount: result.sentCount,
      failedCount: result.failedCount,
      history: ensureWeeklyDigestConfig().history,
      schedule: ensureWeeklyDigestConfig().schedule,
      entry: result.entry,
    });
  });

  // Public signed one-click unsubscribe link for weekly Flock emails
  app.get('/api/unsubscribe', publicWriteLimiter, (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const email = verifyUnsubscribeToken(token);
    if (!email) {
      res.status(400).send(`<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Invalid Unsubscribe Link</title></head>
  <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#141a0f;color:#eef2e6;font-family:-apple-system,BlinkMacSystemFont,sans-serif;">
    <div style="max-width:420px;padding:28px;border:1px solid #354229;border-radius:16px;background:#1d2516;text-align:center;">
      <h1 style="margin:0 0 10px;font-size:20px;">Link Expired or Invalid</h1>
      <p style="margin:0;font-size:14px;color:#b8c99d;">We couldn't verify that unsubscribe link. Reply to any Flock email and we'll remove your address right away.</p>
    </div>
  </body>
</html>`);
      return;
    }

    const prev = db.portfolio.analytics.subscribers;
    const next = prev.filter((s) => s.email.toLowerCase() !== email);
    if (next.length !== prev.length) {
      db = {
        ...db,
        portfolio: {
          ...db.portfolio,
          analytics: {
            ...db.portfolio.analytics,
            subscribers: next,
          },
        },
      };
      saveDatabase(db);
    }

    res.status(200).send(`<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Unsubscribed — Coco the Birb</title></head>
  <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#141a0f;color:#eef2e6;font-family:-apple-system,BlinkMacSystemFont,sans-serif;">
    <div style="max-width:420px;padding:28px;border:1px solid #354229;border-radius:16px;background:#1d2516;text-align:center;">
      <h1 style="margin:0 0 10px;font-size:20px;">You're unsubscribed</h1>
      <p style="margin:0 0 18px;font-size:14px;color:#b8c99d;">You won't receive any more weekly Flock check-in emails. Happy chirps anytime you visit Coco &amp; Mico again!</p>
      <a href="/" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#dde6c9;color:#1a2113;text-decoration:none;font-size:13px;font-weight:600;">Back to Bio Hub</a>
    </div>
  </body>
</html>`);
  });

  // Public write-only analytics ingestion (visitors record views/clicks without seeing insights)
  app.post('/api/analytics/event', publicWriteLimiter, (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAnalyticsEventRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many analytics events. Please slow down.' });
      return;
    }
    const type = req.body?.type;
    if (type === 'view') {
      const device = Object.values(DeviceViewport).includes(req.body?.device)
        ? (req.body.device as DeviceViewport)
        : DeviceViewport.Laptop;
      const source = req.body?.source === 'qr' ? 'qr' : 'direct';
      db = { ...db, portfolio: recordPageView(db.portfolio, device, source) };
      saveDatabase(db);
      res.json({ ok: true });
      return;
    }
    if (
      type === 'link_click' &&
      typeof req.body?.linkId === 'string' &&
      db.portfolio.links.some((l) => l.id === req.body.linkId)
    ) {
      db = { ...db, portfolio: recordLinkClick(db.portfolio, req.body.linkId) };
      saveDatabase(db);
      res.json({ ok: true });
      return;
    }
    if (
      type === 'social_click' &&
      typeof req.body?.socialId === 'string' &&
      db.portfolio.socials.some((s) => s.id === req.body.socialId)
    ) {
      db = { ...db, portfolio: recordSocialClick(db.portfolio, req.body.socialId) };
      saveDatabase(db);
      res.json({ ok: true });
      return;
    }
    res.status(400).json({ error: 'Unsupported event type or unknown target.' });
  });

  // Public newsletter/flock subscribe endpoint
  app.post('/api/subscribe', publicWriteLimiter, idempotencyGuard, (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkSubscribeRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
      return;
    }
    const rawEmail =
      typeof req.body?.email === 'string'
        ? req.body.email.replace(/[\r\n\0]/g, '').trim().toLowerCase()
        : '';
    if (rawEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (db.portfolio.analytics.subscribers.length >= 5000) {
      res.status(503).json({ error: 'Subscriber list capacity reached.' });
      return;
    }
    const exists = db.portfolio.analytics.subscribers.some((s) => s.email === rawEmail);
    if (!exists) {
      db = {
        ...db,
        portfolio: {
          ...db.portfolio,
          analytics: {
            ...db.portfolio.analytics,
            subscribers: [
              {
                id: `sub-${Date.now()}`,
                email: rawEmail,
                subscribedAt: new Date().toISOString(),
              },
              ...db.portfolio.analytics.subscribers,
            ],
          },
        },
      };
      saveDatabase(db);
    }
    res.json({ ok: true, message: 'Subscribed to Coco the Birb updates.' });
  });

  // Public sponsor & collab inquiry endpoint (strictly validated & rate-limited)
  app.post('/api/collab-inquiry', publicWriteLimiter, idempotencyGuard, (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkCollabRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many inquiries sent recently. Please try again in a few minutes.' });
      return;
    }

    const validation = validateCollabInquiryInput(req.body as Record<string, unknown>);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const currentInquiries = db.portfolio.analytics.collabInquiries ?? [];
    if (currentInquiries.length >= 1000) {
      res.status(503).json({ error: 'Inquiry inbox capacity reached. Please email directly.' });
      return;
    }

    const entry = {
      id: `inq-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      ...validation.data,
      submittedAt: new Date().toISOString(),
      status: 'new' as const,
    };

    db = {
      ...db,
      portfolio: {
        ...db.portfolio,
        analytics: {
          ...db.portfolio.analytics,
          collabInquiries: [entry, ...currentInquiries],
        },
      },
    };
    saveDatabase(db);

    res.status(201).json({
      ok: true,
      message: 'Thanks for reaching out! Your collab inquiry is saved for Coco the Birb.',
      id: entry.id,
    });
  });

  // Owner-only: mark a collab inquiry reviewed or remove it
  app.patch('/api/owner/collab-inquiries/:id', writeLimiter, requireOwner, (req, res) => {
    const id = String(req.params.id || '').trim();
    const nextStatus: 'new' | 'reviewed' =
      req.body?.status === 'reviewed' ? 'reviewed' : 'new';
    const existing = db.portfolio.analytics.collabInquiries ?? [];
    const found = existing.some((item) => item.id === id);
    if (!found) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    const updated = existing.map((item) =>
      item.id === id ? { ...item, status: nextStatus } : item,
    );
    db = {
      ...db,
      portfolio: {
        ...db.portfolio,
        analytics: {
          ...db.portfolio.analytics,
          collabInquiries: updated,
        },
      },
    };
    saveDatabase(db);
    res.json({ ok: true, collabInquiries: updated });
  });

  app.delete('/api/owner/collab-inquiries/:id', writeLimiter, requireOwner, (req, res) => {
    const id = String(req.params.id || '').trim();
    const existing = db.portfolio.analytics.collabInquiries ?? [];
    const updated = existing.filter((item) => item.id !== id);
    db = {
      ...db,
      portfolio: {
        ...db.portfolio,
        analytics: {
          ...db.portfolio.analytics,
          collabInquiries: updated,
        },
      },
    };
    saveDatabase(db);
    res.json({ ok: true, collabInquiries: updated });
  });

  // Owner-only private analytics & insights
  app.get('/api/analytics', readLimiter, requireOwner, (_req, res) => {
    res.json({
      analytics: db.portfolio.analytics,
      links: db.portfolio.links,
      socials: db.portfolio.socials,
    });
  });

  app.post('/api/analytics/reset', writeLimiter, requireOwner, (_req, res) => {
    const cleared = resetAnalyticsCounters(db.portfolio);
    cleared.analytics.subscribers = db.portfolio.analytics.subscribers;
    cleared.analytics.collabInquiries = db.portfolio.analytics.collabInquiries ?? [];
    db = { ...db, portfolio: cleared };
    saveDatabase(db);
    res.json(db.portfolio);
  });

  // Owner feedback submission endpoint
  app.post('/api/owner/feedback', writeLimiter, requireOwner, (req, res) => {
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim().slice(0, 60)
        : 'Insights Idea';
    const message =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1000) : '';
    if (message.length < 4) {
      res.status(400).json({ error: 'Please enter at least a few words of feedback.' });
      return;
    }

    const currentConfig = db.portfolio.insightsConfig ?? {
      planStatus: 'free-unlimited' as const,
      connectedSocialIds: [],
      completedChecklistIds: ['setup-bio-hub'],
      feedbackSubmissions: [],
    };

    const entry = {
      id: `fb-${Date.now()}`,
      category,
      message,
      submittedAt: new Date().toISOString(),
    };

    db = {
      ...db,
      portfolio: {
        ...db.portfolio,
        insightsConfig: {
          ...currentConfig,
          feedbackSubmissions: [entry, ...currentConfig.feedbackSubmissions].slice(0, 20),
        },
      },
    };
    saveDatabase(db);
    res.json({ ok: true, entry, insightsConfig: db.portfolio.insightsConfig });
  });

  // Server-side Creator Insights Assistant powered by @google/genai (Owner-only)
  app.post('/api/assistant/ask', writeLimiter, requireOwner, async (req, res) => {
    const question =
      typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 600) : '';
    if (!question) {
      res.status(400).json({ error: 'Enter a question to ask the Creator Insights Assistant.' });
      return;
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Open Settings > Secrets to set your API key and enable Ask Insights AI.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const topLinksSummary = [...db.portfolio.links]
        .sort((a, b) => b.clicks - a.clicks)
        .slice(0, 5)
        .map((l) => `- ${l.title} (${l.category}): ${l.clicks} clicks`)
        .join('\n');

      const sourcesSummary = Object.entries(db.portfolio.analytics.referrers)
        .sort((a, b) => b[1] - a[1])
        .map(([src, count]) => `- ${src}: ${count} views`)
        .join('\n');

      const liveSocialSummary = (
        db.portfolio.insightsConfig?.liveSocialMetrics?.platforms ?? []
      )
        .map((p) =>
          p.followers !== null
            ? `- ${p.label} (${p.handle}): ${p.followers.toLocaleString()} followers${p.secondaryStatLabel ? ` (${p.secondaryStatLabel})` : ''}`
            : `- ${p.label} (${p.handle}): ${p.statusNote || p.status}`,
        )
        .join('\n');

      const livePostSummary = (
        db.portfolio.insightsConfig?.liveSocialMetrics?.posts ?? []
      )
        .slice(0, 5)
        .map((post) => `- ${post.title}: ${post.views.toLocaleString()} views, ${post.likes.toLocaleString()} likes`)
        .join('\n');

      const contextText = [
        `Creator: ${db.portfolio.profile.name} (${db.portfolio.profile.handle})`,
        `Total Hub Views: ${db.portfolio.analytics.totalViews}`,
        `QR Scans: ${db.portfolio.analytics.qrScans}`,
        `Subscribers / Contacts: ${db.portfolio.analytics.subscribers.length}`,
        `Live Social Channels:\n${liveSocialSummary || 'Not synced yet'}`,
        `Recent YouTube Videos & Shorts:\n${livePostSummary || 'Not synced yet'}`,
        `Top Hub Links:\n${topLinksSummary}`,
        `Traffic Sources:\n${sourcesSummary}`,
      ].join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Portfolio Metrics Context:\n${contextText}\n\nCreator Question: ${question}`,
        config: {
          systemInstruction:
            'You are the Coco the Birb Creator Insights Advisor. Answer in 2-4 concise, practical, bulleted recommendations grounded specifically in the creator metrics and YouTube Shorts / link-hub context provided. Keep tone helpful and direct.',
        },
      });

      const answer = (response.text ?? '').trim();
      if (!answer) {
        res.status(502).json({ error: 'Assistant returned an empty response. Please try again.' });
        return;
      }

      res.json({ ok: true, answer });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Gemini API right now.';
      res.status(502).json({
        error: `AI Assistant error: ${message}. Verify GEMINI_API_KEY in Settings > Secrets.`,
      });
    }
  });

  // Link Dropper server-side metadata extractor (Owner-only + SSRF guarded)
  app.post('/api/extract-link', writeLimiter, requireOwner, async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const check = validateExternalDropUrl(rawUrl);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    try {
      const { html, oembed } = await fetchSafeExternalPage(check.normalizedUrl);
      const extracted = parseExtractedPageMetadata({
        url: check.normalizedUrl,
        html,
        oembed,
      });
      res.json(extracted);
    } catch (err) {
      const fallback = parseExtractedPageMetadata({
        url: check.normalizedUrl,
        html: '',
        oembed: null,
      });
      res.json({
        ...fallback,
        subtitle:
          err instanceof Error && err.message.includes('Blocked')
            ? err.message
            : fallback.subtitle,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', staticLimiter, (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FolioLink server listening on http://localhost:${PORT}`);
  });
}

void startServer();
