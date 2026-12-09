import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { SEED_PORTFOLIO_STATE } from './src/data/seedPortfolio.ts';
import {
  DeviceViewport,
  type LiveSocialMetricsSnapshot,
  type LiveSocialPlatformMetric,
  type PortfolioState,
  type PublicPortfolioPayload,
} from './src/types/portfolio.ts';
import {
  recordLinkClick,
  recordPageView,
  recordSocialClick,
  resetAnalyticsCounters,
} from './src/utils/analytics.ts';
import {
  isPrivateOrLoopbackIp,
  parseExtractedPageMetadata,
  validateExternalDropUrl,
} from './src/utils/linkExtractor.ts';
import {
  parseFacebookPageHtml,
  parseInstagramProfileHtml,
  parseThreadsProfileHtml,
  parseYoutubeAboutHtml,
  parseYoutubeRssCommunityPosts,
} from './src/utils/socialSync.ts';
import {
  applyYoutubeSyncToState,
  COCO_YOUTUBE_CHANNEL_ID,
  COCO_YOUTUBE_HANDLE_URL,
  extractVideoIdsFromHtml,
  isWeeklySyncDue,
  parseYoutubeRssEntries,
  type ParsedYoutubeItem,
} from './src/utils/youtubeFeed.ts';

interface StoredDatabase {
  portfolio: PortfolioState;
  ownerAuth: {
    passcodeHash: string | null;
    salt: string | null;
  };
}

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'portfolio-store.json');

// Session signing secret: process.env.SESSION_SECRET or ephemeral random key
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function hashPasscodeScrypt(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function timingSafeHexEqual(hexA: string, hexB: string): boolean {
  const bufA = Buffer.from(hexA, 'hex');
  const bufB = Buffer.from(hexB, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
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
            },
          },
          ownerAuth: {
            passcodeHash: parsed.ownerAuth?.passcodeHash ?? null,
            salt: parsed.ownerAuth?.salt ?? null,
          },
        };
      }
    }
  } catch {
    // Fall back to clean seed store
  }

  return {
    portfolio: structuredClone(SEED_PORTFOLIO_STATE),
    ownerAuth: {
      passcodeHash: null,
      salt: null,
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
    profile: portfolio.profile,
    links: portfolio.links.map(({ clicks: _c, ...rest }) => rest),
    socials: portfolio.socials.map(({ clicks: _c, ...rest }) => rest),
    customDomain: portfolio.customDomain,
    security: portfolio.security,
    seo: portfolio.seo,
    youtubeSync: portfolio.youtubeSync,
    publicSocialStats: portfolio.insightsConfig?.liveSocialMetrics?.platforms ?? [],
  };
}

function extractBearerToken(req: express.Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

async function fetchSafeExternalPage(urlStr: string): Promise<{
  html: string;
  oembed: { title?: string; author_name?: string; thumbnail_url?: string } | null;
}> {
  const parsed = new URL(urlStr);
  const lookupResults = await dns.lookup(parsed.hostname, { all: true });
  for (const entry of lookupResults) {
    if (isPrivateOrLoopbackIp(entry.address)) {
      throw new Error('Blocked private or loopback address.');
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    let oembed: { title?: string; author_name?: string; thumbnail_url?: string } | null = null;
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      try {
        const oembedRes = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(urlStr)}&format=json`,
          { signal: controller.signal },
        );
        if (oembedRes.ok) {
          oembed = (await oembedRes.json()) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
          };
        }
      } catch {
        // Ignore oEmbed errors for channels without direct video oEmbed
      }
    }

    const res = await fetch(urlStr, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; FolioLinkExtractor/1.0; +https://foliolink.app)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    // Re-check final redirected hostname
    if (res.url) {
      const finalUrl = new URL(res.url);
      if (finalUrl.protocol !== 'http:' && finalUrl.protocol !== 'https:') {
        throw new Error('Blocked non-HTTP redirect.');
      }
      const finalDns = await dns.lookup(finalUrl.hostname, { all: true });
      for (const entry of finalDns) {
        if (isPrivateOrLoopbackIp(entry.address)) {
          throw new Error('Blocked redirect to private address.');
        }
      }
    }

    const rawText = await res.text();
    return {
      html: rawText.slice(0, 512_000),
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
  const urlCheck = validateExternalDropUrl(urlStr);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error || 'Blocked invalid URL');
  }
  const parsed = new URL(urlCheck.normalizedUrl);
  const lookupResults = await dns.lookup(parsed.hostname, { all: true });
  for (const entry of lookupResults) {
    if (isPrivateOrLoopbackIp(entry.address)) {
      throw new Error('Blocked private or loopback address.');
    }
  }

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

    const res = await fetch(urlCheck.normalizedUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers,
    });
    if (res.url) {
      const finalUrl = new URL(res.url);
      if (finalUrl.protocol !== 'http:' && finalUrl.protocol !== 'https:') {
        throw new Error('Blocked non-HTTP redirect.');
      }
      const finalDns = await dns.lookup(finalUrl.hostname, { all: true });
      for (const entry of finalDns) {
        if (isPrivateOrLoopbackIp(entry.address)) {
          throw new Error('Blocked redirect to private address.');
        }
      }
    }
    return (await res.text()).slice(0, 1_500_000);
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  let db = loadDatabase();
  let syncInFlight: Promise<{ updated: boolean; shortsCount: number; hasVideo: boolean }> | null = null;
  let socialSyncInFlight: Promise<LiveSocialMetricsSnapshot> | null = null;

  async function syncCocoYoutubeFeed(force = false): Promise<{
    updated: boolean;
    shortsCount: number;
    hasVideo: boolean;
  }> {
    const channelId = db.portfolio.youtubeSync?.channelId || COCO_YOUTUBE_CHANNEL_ID;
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
          fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`, {
            signal: controller.signal,
            headers: ytHeaders,
          }),
          fetch(`${COCO_YOUTUBE_HANDLE_URL}/videos`, {
            signal: controller.signal,
            headers: ytHeaders,
          }),
        ]);

        let rssEntries: ParsedYoutubeItem[] = [];
        if (rssRes.status === 'fulfilled' && rssRes.value.ok) {
          const xml = await rssRes.value.text();
          rssEntries = parseYoutubeRssEntries(xml);
        }

        const recentShorts = rssEntries.filter((item) => item.isShort).slice(0, 4);
        let latestVideo: ParsedYoutubeItem | null =
          rssEntries.find((item) => !item.isShort) ?? null;

        if (!latestVideo && videosRes.status === 'fulfilled' && videosRes.value.ok) {
          const videosHtml = await videosRes.value.text();
          const videoIds = extractVideoIdsFromHtml(videosHtml);
          const topVideoId = videoIds[0];
          if (topVideoId) {
            try {
              const oembedRes = await fetch(
                `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${topVideoId}`)}&format=json`,
                { signal: controller.signal },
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
                    oembedData.thumbnail_url ||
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

        if (!latestVideo) {
          const existingWeekly = db.portfolio.links.find((l) => l.sourceTag === 'weekly-video');
          if (existingWeekly) {
            latestVideo = {
              videoId: existingWeekly.id.replace(/^link-yt-video-/, ''),
              title: existingWeekly.title,
              url: existingWeekly.url,
              thumbnail: existingWeekly.thumbnail || '',
              publishedAt: new Date().toISOString(),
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

  async function syncLiveSocialMetrics(force = false): Promise<LiveSocialMetricsSnapshot> {
    const existing = db.portfolio.insightsConfig?.liveSocialMetrics;
    const hasMissingPublicSite = Boolean(
      existing?.platforms?.some(
        (p) => p.id !== 'instagram' && p.status === 'unavailable',
      ),
    );
    const isFresh =
      !hasMissingPublicSite &&
      existing?.lastFetchedAt &&
      Date.now() - Date.parse(existing.lastFetchedAt) < 15 * 60 * 1000;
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
      const igStats =
        igRes.status === 'fulfilled' ? parseInstagramProfileHtml(igRes.value) : null;

      const platforms: LiveSocialPlatformMetric[] = [
        {
          id: 'youtube',
          platform: 'youtube',
          label: 'YouTube',
          handle: ytAcc?.handle || '@Coco_the_birb',
          profileUrl: ytAcc?.url || COCO_YOUTUBE_HANDLE_URL,
          followers: ytStats?.subscribers ?? null,
          followersText: ytStats?.subscribersText || undefined,
          secondaryStatLabel: ytStats?.secondaryStatLabel || undefined,
          status: ytStats?.subscribers !== null && ytStats !== null ? 'live' : 'unavailable',
          statusNote:
            ytStats?.subscribers !== null && ytStats !== null
              ? 'Live from YouTube'
              : 'Could not reach YouTube right now',
          fetchedAt: nowIso,
        },
        {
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
        },
        {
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
        },
        {
          id: 'instagram',
          platform: 'instagram',
          label: 'Instagram',
          handle: igAcc?.handle || '@its_cocothebirb',
          profileUrl: igUrl,
          followers: igStats?.followers ?? null,
          followersText: igStats?.followersText,
          secondaryStatLabel: igStats?.secondaryStatLabel,
          status: igStats?.status ?? 'login_required',
          statusNote:
            igStats?.statusNote ??
            'Instagram requires login to read public follower metrics',
          fetchedAt: nowIso,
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

  // Trigger initial background live sync so real social counts are ready
  void syncLiveSocialMetrics(false).catch(() => {});

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const requireOwner: express.RequestHandler = (req, res, next) => {
    const token = extractBearerToken(req);
    if (!verifyOwnerToken(token)) {
      res.status(401).json({ error: 'Owner authentication required.' });
      return;
    }
    next();
  };

  // Owner session status (publicly safe booleans only)
  app.get('/api/owner/session', (req, res) => {
    const token = extractBearerToken(req);
    const envPasscode = (process.env.OWNER_PASSCODE || '').trim();
    res.json({
      authenticated: verifyOwnerToken(token),
      claimed: Boolean(db.ownerAuth.passcodeHash) || Boolean(envPasscode),
      envConfigured: Boolean(envPasscode),
    });
  });

  // First-run owner passcode claim (only allowed when unset in env and not yet claimed)
  app.post('/api/owner/claim', (req, res) => {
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
    const salt = crypto.randomBytes(16).toString('hex');
    const passcodeHash = hashPasscodeScrypt(passcode, salt);
    db = {
      ...db,
      ownerAuth: { passcodeHash, salt },
    };
    saveDatabase(db);
    res.json({ token: signOwnerToken(), claimed: true });
  });

  // Owner sign-in
  app.post('/api/owner/login', (req, res) => {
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
      res.json({ token: signOwnerToken() });
      return;
    }

    if (!db.ownerAuth.passcodeHash || !db.ownerAuth.salt) {
      res.status(400).json({ error: 'No owner password claimed yet.' });
      return;
    }

    const candidate = hashPasscodeScrypt(passcode, db.ownerAuth.salt);
    if (!timingSafeHexEqual(candidate, db.ownerAuth.passcodeHash)) {
      res.status(401).json({ error: 'Incorrect owner password.' });
      return;
    }

    res.json({ token: signOwnerToken() });
  });

  // Update owner password (Owner-only)
  app.post('/api/owner/password', requireOwner, (req, res) => {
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
    const salt = crypto.randomBytes(16).toString('hex');
    const passcodeHash = hashPasscodeScrypt(nextPasscode, salt);
    db = {
      ...db,
      ownerAuth: { passcodeHash, salt },
    };
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Public portfolio payload (ZERO analytics, ZERO click counts, ZERO subscriber emails)
  app.get('/api/portfolio', async (_req, res) => {
    if (
      db.portfolio.youtubeSync?.weeklyAutoSync &&
      isWeeklySyncDue(db.portfolio.youtubeSync?.lastSyncedAt)
    ) {
      void syncCocoYoutubeFeed(false);
    }
    const cachedSocials = db.portfolio.insightsConfig?.liveSocialMetrics;
    if (!cachedSocials || cachedSocials.platforms.length === 0) {
      await Promise.race([
        syncLiveSocialMetrics(false).catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 3500)),
      ]);
    } else {
      void syncLiveSocialMetrics(false).catch(() => {});
    }
    res.json(toPublicPayload(db.portfolio));
  });

  // Refresh recent Shorts + 1 latest weekly video from @Coco_the_birb YouTube channel
  app.post('/api/youtube/refresh', async (req, res) => {
    const token = extractBearerToken(req);
    const isAuthenticatedOwner = verifyOwnerToken(token);
    const result = await syncCocoYoutubeFeed(true);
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
  app.get('/api/owner/portfolio', requireOwner, async (_req, res) => {
    try {
      await syncLiveSocialMetrics(false);
    } catch {
      // Return cached DB state if external sites briefly fail
    }
    res.json(db.portfolio);
  });

  // Live social media data sync (Owner-only)
  app.post('/api/owner/social-sync', requireOwner, async (_req, res) => {
    try {
      const liveSocialMetrics = await syncLiveSocialMetrics(true);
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

  // Update portfolio configuration (Owner-only)
  app.put('/api/owner/portfolio', requireOwner, (req, res) => {
    const incoming = req.body as Partial<PortfolioState> | undefined;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Invalid portfolio payload.' });
      return;
    }

    db = {
      ...db,
      portfolio: {
        ...db.portfolio,
        theme: incoming.theme ?? db.portfolio.theme,
        darkMode:
          typeof incoming.darkMode === 'boolean'
            ? incoming.darkMode
            : db.portfolio.darkMode,
        profile: incoming.profile ?? db.portfolio.profile,
        links: Array.isArray(incoming.links) ? incoming.links : db.portfolio.links,
        socials: Array.isArray(incoming.socials)
          ? incoming.socials
          : db.portfolio.socials,
        customDomain: incoming.customDomain ?? db.portfolio.customDomain,
        security: incoming.security ?? db.portfolio.security,
        seo: incoming.seo ?? db.portfolio.seo,
        insightsConfig: incoming.insightsConfig ?? db.portfolio.insightsConfig,
      },
    };
    saveDatabase(db);
    res.json(db.portfolio);
  });

  // Public write-only analytics ingestion (visitors record views/clicks without seeing insights)
  app.post('/api/analytics/event', (req, res) => {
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
    if (type === 'link_click' && typeof req.body?.linkId === 'string') {
      db = { ...db, portfolio: recordLinkClick(db.portfolio, req.body.linkId) };
      saveDatabase(db);
      res.json({ ok: true });
      return;
    }
    if (type === 'social_click' && typeof req.body?.socialId === 'string') {
      db = { ...db, portfolio: recordSocialClick(db.portfolio, req.body.socialId) };
      saveDatabase(db);
      res.json({ ok: true });
      return;
    }
    res.status(400).json({ error: 'Unsupported event type.' });
  });

  // Public newsletter/flock subscribe endpoint
  app.post('/api/subscribe', (req, res) => {
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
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

  // Owner-only private analytics & insights
  app.get('/api/analytics', requireOwner, (_req, res) => {
    res.json({
      analytics: db.portfolio.analytics,
      links: db.portfolio.links,
      socials: db.portfolio.socials,
    });
  });

  app.post('/api/analytics/reset', requireOwner, (_req, res) => {
    const cleared = resetAnalyticsCounters(db.portfolio);
    cleared.analytics.subscribers = db.portfolio.analytics.subscribers;
    db = { ...db, portfolio: cleared };
    saveDatabase(db);
    res.json(db.portfolio);
  });

  // Owner feedback submission endpoint
  app.post('/api/owner/feedback', requireOwner, (req, res) => {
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
  app.post('/api/assistant/ask', requireOwner, async (req, res) => {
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
  app.post('/api/extract-link', requireOwner, async (req, res) => {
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
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FolioLink server listening on http://localhost:${PORT}`);
  });
}

void startServer();
