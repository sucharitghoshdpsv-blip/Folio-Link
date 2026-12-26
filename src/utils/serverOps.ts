import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { argon2id, argon2Verify } from 'hash-wasm';
import type { Request, Response, NextFunction } from 'express';

// ---------------------------------------------------------------------------
// 1. Redis-Ready TTL Cache (in-memory LRU fallback when REDIS_URL is unset)
// ---------------------------------------------------------------------------

export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class CacheStore {
  private readonly map = new Map<string, CacheEntry<unknown>>();
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;
  readonly redisConfigured: boolean;

  constructor(maxEntries = 200, redisUrl = process.env.REDIS_URL) {
    this.maxEntries = Math.max(10, maxEntries);
    this.redisConfigured = Boolean(redisUrl && redisUrl.trim());
  }

  get<T>(key: string): T | null {
    const entry = this.map.get(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      this.misses += 1;
      return null;
    }
    // Refresh LRU ordering
    this.map.delete(key);
    this.map.set(key, entry);
    this.hits += 1;
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    const safeTtl = Math.max(100, ttlMs);
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, { value, expiresAt: Date.now() + safeTtl });
  }

  invalidate(keyOrPrefix: string, isPrefix = false): number {
    if (!isPrefix) {
      return this.map.delete(keyOrPrefix) ? 1 : 0;
    }
    let removed = 0;
    for (const key of Array.from(this.map.keys())) {
      if (key.startsWith(keyOrPrefix)) {
        this.map.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  stats() {
    const total = this.hits + this.misses;
    return {
      backend: this.redisConfigured ? 'redis-configured-with-l1' : 'in-memory-lru',
      entries: this.map.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
      hitRatePercent: total > 0 ? Math.round((this.hits / total) * 1000) / 10 : 0,
    };
  }
}

// ---------------------------------------------------------------------------
// 2. Brotli / Gzip HTTP Compression Middleware (Node built-in zlib)
// ---------------------------------------------------------------------------

const COMPRESSIBLE_CONTENT_TYPE_RE =
  /^(text\/|application\/(json|javascript|xml|x-javascript|manifest\+json)|image\/svg\+xml)/i;

export function createCompressionMiddleware(minBytes = 1024) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method === 'HEAD' || req.method === 'OPTIONS') {
      next();
      return;
    }
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const encoding: 'br' | 'gzip' | null = /\bbr\b/i.test(acceptEncoding)
      ? 'br'
      : /\bgzip\b/i.test(acceptEncoding)
        ? 'gzip'
        : null;

    if (!encoding) {
      next();
      return;
    }

    const originalJson = res.json.bind(res);
    const originalSend = res.send.bind(res);

    const tryCompress = (payload: Buffer, contentType: string): boolean => {
      if (res.headersSent || res.getHeader('Content-Encoding')) return false;
      if (payload.length < minBytes) return false;
      if (!COMPRESSIBLE_CONTENT_TYPE_RE.test(contentType)) return false;

      try {
        const compressed =
          encoding === 'br'
            ? zlib.brotliCompressSync(payload, {
                params: {
                  [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
                  [zlib.constants.BROTLI_PARAM_SIZE_HINT]: payload.length,
                },
              })
            : zlib.gzipSync(payload, { level: 6 });

        if (compressed.length >= payload.length) {
          return false;
        }
        res.setHeader('Content-Encoding', encoding);
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(compressed.length));
        res.end(compressed);
        return true;
      } catch {
        return false;
      }
    };

    res.json = ((body: unknown) => {
      const jsonText = JSON.stringify(body);
      const buf = Buffer.from(jsonText, 'utf8');
      if (!res.getHeader('Content-Type')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      if (tryCompress(buf, 'application/json')) {
        return res;
      }
      return originalJson(body);
    }) as Response['json'];

    res.send = ((body?: unknown) => {
      if (typeof body === 'string') {
        const ct = String(res.getHeader('Content-Type') || 'text/html; charset=utf-8');
        if (tryCompress(Buffer.from(body, 'utf8'), ct)) {
          return res;
        }
      } else if (Buffer.isBuffer(body)) {
        const ct = String(res.getHeader('Content-Type') || '');
        if (tryCompress(body, ct)) {
          return res;
        }
      }
      return originalSend(body as Parameters<Response['send']>[0]);
    }) as Response['send'];

    next();
  };
}

// ---------------------------------------------------------------------------
// 3. Pagination Helper
// ---------------------------------------------------------------------------

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export function paginateArray<T>(
  items: T[],
  rawPage: unknown,
  rawLimit: unknown,
  defaultLimit = 12,
  maxLimit = 100,
): { items: T[]; pagination: PaginationMeta } {
  const totalItems = items.length;
  const parsedLimit = Number(rawLimit);
  const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1
    ? Math.min(maxLimit, Math.floor(parsedLimit))
    : defaultLimit;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const parsedPage = Number(rawPage);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1
    ? Math.min(totalPages, Math.floor(parsedPage))
    : 1;
  const start = (page - 1) * limit;
  const sliced = items.slice(start, start + limit);

  return {
    items: sliced,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

// ---------------------------------------------------------------------------
// 4. Argon2id Password Hashing (with seamless scrypt legacy verification)
// ---------------------------------------------------------------------------

export async function hashPasswordArgon2id(passcode: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  return argon2id({
    password: passcode,
    salt,
    parallelism: 1,
    iterations: 2,
    memorySize: 19456, // 19 MiB OWASP interactive recommendation
    hashLength: 32,
    outputType: 'encoded',
  });
}

export function isArgon2Hash(hash: string | null | undefined): boolean {
  return typeof hash === 'string' && hash.startsWith('$argon2id$');
}

function timingSafeHexEqual(hexA: string, hexB: string): boolean {
  const bufA = Buffer.from(hexA, 'hex');
  const bufB = Buffer.from(hexB, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function verifyStoredPassword(
  passcode: string,
  storedHash: string | null | undefined,
  legacySalt: string | null | undefined,
): Promise<{ valid: boolean; needsUpgrade: boolean }> {
  if (!storedHash || typeof storedHash !== 'string') {
    return { valid: false, needsUpgrade: false };
  }
  if (isArgon2Hash(storedHash)) {
    try {
      const valid = await argon2Verify({ password: passcode, hash: storedHash });
      return { valid, needsUpgrade: false };
    } catch {
      return { valid: false, needsUpgrade: false };
    }
  }
  if (!legacySalt || typeof legacySalt !== 'string') {
    return { valid: false, needsUpgrade: false };
  }
  const candidate = crypto.scryptSync(passcode, legacySalt, 64).toString('hex');
  const valid = timingSafeHexEqual(candidate, storedHash);
  return { valid, needsUpgrade: valid };
}

// ---------------------------------------------------------------------------
// 5. Circuit Breaker for External Dependencies
// ---------------------------------------------------------------------------

export type CircuitState = 'closed' | 'open' | 'half_open';

export class CircuitBreaker {
  private state: CircuitState = 'closed';
  private failures = 0;
  private successes = 0;
  private openedAt = 0;
  readonly name: string;
  private readonly failureThreshold: number;
  private readonly resetTimeoutMs: number;

  constructor(name: string, failureThreshold = 3, resetTimeoutMs = 30_000) {
    this.name = name;
    this.failureThreshold = Math.max(1, failureThreshold);
    this.resetTimeoutMs = Math.max(1000, resetTimeoutMs);
  }

  getState(): CircuitState {
    if (this.state === 'open' && Date.now() - this.openedAt >= this.resetTimeoutMs) {
      this.state = 'half_open';
    }
    return this.state;
  }

  async execute<T>(fn: () => Promise<T>, fallback?: () => T): Promise<T> {
    const current = this.getState();
    if (current === 'open') {
      if (fallback) return fallback();
      throw new Error(`Circuit breaker "${this.name}" is open`);
    }
    try {
      const result = await fn();
      this.failures = 0;
      this.successes += 1;
      this.state = 'closed';
      return result;
    } catch (err) {
      this.failures += 1;
      if (current === 'half_open' || this.failures >= this.failureThreshold) {
        this.state = 'open';
        this.openedAt = Date.now();
      }
      if (fallback) return fallback();
      throw err;
    }
  }

  snapshot() {
    return {
      name: this.name,
      state: this.getState(),
      failures: this.failures,
      successes: this.successes,
      failureThreshold: this.failureThreshold,
      resetTimeoutMs: this.resetTimeoutMs,
    };
  }
}

// ---------------------------------------------------------------------------
// 6. Async Background Job Queue with Concurrency Limit & Retries
// ---------------------------------------------------------------------------

export interface JobRecord {
  id: string;
  name: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  attempts: number;
  maxRetries: number;
  createdAt: string;
  completedAt?: string;
  error?: string;
}

interface InternalJob {
  record: JobRecord;
  dedupeKey?: string;
  run: () => Promise<void>;
}

export class BackgroundJobQueue {
  private readonly pending: InternalJob[] = [];
  private readonly activeKeys = new Set<string>();
  private readonly history: JobRecord[] = [];
  private running = 0;
  private readonly concurrency: number;
  private readonly maxHistory: number;

  constructor(concurrency = 2, maxHistory = 40) {
    this.concurrency = Math.max(1, concurrency);
    this.maxHistory = Math.max(5, maxHistory);
  }

  enqueue(
    name: string,
    run: () => Promise<void>,
    options: { dedupeKey?: string; maxRetries?: number } = {},
  ): JobRecord {
    const dedupeKey = options.dedupeKey;
    if (dedupeKey && this.activeKeys.has(dedupeKey)) {
      const existing = this.pending.find((j) => j.dedupeKey === dedupeKey);
      if (existing) return existing.record;
      return {
        id: `dedup_${dedupeKey}`,
        name,
        status: 'running',
        attempts: 1,
        maxRetries: options.maxRetries ?? 2,
        createdAt: new Date().toISOString(),
      };
    }

    const record: JobRecord = {
      id: `job_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      name,
      status: 'queued',
      attempts: 0,
      maxRetries: Math.max(0, options.maxRetries ?? 2),
      createdAt: new Date().toISOString(),
    };

    const job: InternalJob = { record, dedupeKey, run };
    if (dedupeKey) this.activeKeys.add(dedupeKey);
    this.pending.push(job);
    this.drain();
    return record;
  }

  private drain(): void {
    while (this.running < this.concurrency && this.pending.length > 0) {
      const job = this.pending.shift()!;
      this.running += 1;
      job.record.status = 'running';
      void this.executeJob(job);
    }
  }

  private async executeJob(job: InternalJob): Promise<void> {
    try {
      while (true) {
        job.record.attempts += 1;
        try {
          await job.run();
          job.record.status = 'completed';
          job.record.completedAt = new Date().toISOString();
          break;
        } catch (err) {
          if (job.record.attempts <= job.record.maxRetries) {
            const backoffMs = Math.min(2000, 150 * 2 ** (job.record.attempts - 1));
            await new Promise((r) => setTimeout(r, backoffMs));
            continue;
          }
          job.record.status = 'failed';
          job.record.completedAt = new Date().toISOString();
          job.record.error = err instanceof Error ? err.message.slice(0, 200) : 'Job failed';
          break;
        }
      }
    } finally {
      this.running -= 1;
      if (job.dedupeKey) this.activeKeys.delete(job.dedupeKey);
      this.history.unshift({ ...job.record });
      if (this.history.length > this.maxHistory) {
        this.history.length = this.maxHistory;
      }
      this.drain();
    }
  }

  getDepth(): number {
    return this.pending.length + this.running;
  }

  snapshot() {
    return {
      running: this.running,
      queued: this.pending.length,
      concurrency: this.concurrency,
      recentJobs: this.history.slice(0, 15),
    };
  }
}

// ---------------------------------------------------------------------------
// 7. Idempotency-Key Middleware
// ---------------------------------------------------------------------------

interface StoredIdempotentResponse {
  status: number;
  body: unknown;
  expiresAt: number;
}

const SAFE_IDEMPOTENCY_KEY_RE = /^[a-zA-Z0-9._:-]{1,128}$/;

export function createIdempotencyMiddleware(
  ttlMs = 24 * 60 * 60 * 1000,
  maxEntries = 500,
) {
  const store = new Map<string, StoredIdempotentResponse>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const rawKey = req.get('Idempotency-Key');
    if (!rawKey) {
      next();
      return;
    }
    const trimmed = rawKey.trim();
    if (!SAFE_IDEMPOTENCY_KEY_RE.test(trimmed)) {
      res.status(400).json({ error: 'Invalid Idempotency-Key header format.' });
      return;
    }

    const scopedKey = `${req.method}:${req.path}:${trimmed}`;
    const existing = store.get(scopedKey);
    if (existing) {
      if (Date.now() <= existing.expiresAt) {
        res.setHeader('X-Idempotent-Replay', 'true');
        res.status(existing.status).json(existing.body);
        return;
      }
      store.delete(scopedKey);
    }

    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.statusCode < 500) {
        if (store.size >= maxEntries) {
          const oldest = store.keys().next().value;
          if (oldest !== undefined) store.delete(oldest);
        }
        store.set(scopedKey, {
          status: res.statusCode,
          body,
          expiresAt: Date.now() + ttlMs,
        });
      }
      return originalJson(body);
    }) as Response['json'];

    next();
  };
}

// ---------------------------------------------------------------------------
// 8. Structured Logging, W3C Trace Context (OpenTelemetry) & p95 Latency
// ---------------------------------------------------------------------------

export interface TraceContext {
  traceId: string;
  spanId: string;
  traceparent: string;
}

const TRACEPARENT_RE = /^00-([a-f0-9]{32})-([a-f0-9]{16})-[a-f0-9]{2}$/i;

export function parseOrCreateTraceContext(headerValue?: string | null): TraceContext {
  const trimmed = String(headerValue || '').trim();
  const match = TRACEPARENT_RE.exec(trimmed);
  const traceId = match ? match[1].toLowerCase() : crypto.randomBytes(16).toString('hex');
  const spanId = crypto.randomBytes(8).toString('hex');
  return {
    traceId,
    spanId,
    traceparent: `00-${traceId}-${spanId}-01`,
  };
}

export function logEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  fields: Record<string, unknown> = {},
): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...fields,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function computePercentile(sortedValues: number[], percentile: number): number {
  if (sortedValues.length === 0) return 0;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sortedValues.length) - 1),
  );
  return Math.round(sortedValues[idx] * 100) / 100;
}

export class LatencyTracker {
  private readonly samples: number[] = [];
  private readonly byRoute = new Map<string, number[]>();
  private readonly maxSamples: number;
  private totalRequests = 0;
  private errorRequests = 0;

  constructor(maxSamples = 1000) {
    this.maxSamples = Math.max(50, maxSamples);
  }

  record(routeKey: string, durationMs: number, statusCode: number): void {
    const cleanDuration = Math.max(0, durationMs);
    this.totalRequests += 1;
    if (statusCode >= 500) this.errorRequests += 1;

    this.samples.push(cleanDuration);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }

    let routeSamples = this.byRoute.get(routeKey);
    if (!routeSamples) {
      if (this.byRoute.size >= 40) {
        const oldest = this.byRoute.keys().next().value;
        if (oldest !== undefined) this.byRoute.delete(oldest);
      }
      routeSamples = [];
      this.byRoute.set(routeKey, routeSamples);
    }
    routeSamples.push(cleanDuration);
    if (routeSamples.length > 200) {
      routeSamples.shift();
    }
  }

  summary() {
    const sorted = [...this.samples].sort((a, b) => a - b);
    const routes: Record<string, { count: number; p50Ms: number; p95Ms: number }> = {};
    for (const [route, values] of this.byRoute.entries()) {
      const s = [...values].sort((a, b) => a - b);
      routes[route] = {
        count: s.length,
        p50Ms: computePercentile(s, 50),
        p95Ms: computePercentile(s, 95),
      };
    }
    return {
      totalRequests: this.totalRequests,
      errorRequests: this.errorRequests,
      sampleCount: sorted.length,
      p50Ms: computePercentile(sorted, 50),
      p95Ms: computePercentile(sorted, 95),
      p99Ms: computePercentile(sorted, 99),
      routes,
    };
  }
}

// ---------------------------------------------------------------------------
// 9. Automated Rotating Backup Helper (strictly confined to backupDir)
// ---------------------------------------------------------------------------

export function createRotatingBackup(
  sourceFilePath: string,
  backupDir: string,
  options: { maxBackups?: number; minIntervalMs?: number; lastBackupAt?: number } = {},
): { created: boolean; backupPath?: string; timestamp: number } {
  const now = Date.now();
  const minIntervalMs = options.minIntervalMs ?? 60 * 60 * 1000;
  if (options.lastBackupAt && now - options.lastBackupAt < minIntervalMs) {
    return { created: false, timestamp: options.lastBackupAt };
  }
  if (!fs.existsSync(sourceFilePath)) {
    return { created: false, timestamp: options.lastBackupAt ?? 0 };
  }

  const resolvedBackupDir = path.resolve(backupDir);
  if (!fs.existsSync(resolvedBackupDir)) {
    fs.mkdirSync(resolvedBackupDir, { recursive: true });
  }

  const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
  const fileName = `portfolio-backup-${stamp}.json`;
  const targetPath = path.resolve(resolvedBackupDir, fileName);
  if (!targetPath.startsWith(resolvedBackupDir + path.sep)) {
    throw new Error('Backup target escaped backup directory.');
  }

  fs.copyFileSync(sourceFilePath, targetPath);

  const maxBackups = Math.max(1, options.maxBackups ?? 7);
  const files = fs
    .readdirSync(resolvedBackupDir)
    .filter((f) => /^portfolio-backup-[0-9TZ-]+\.json$/.test(f))
    .sort()
    .reverse();

  for (const stale of files.slice(maxBackups)) {
    const stalePath = path.resolve(resolvedBackupDir, stale);
    if (stalePath.startsWith(resolvedBackupDir + path.sep)) {
      fs.unlinkSync(stalePath);
    }
  }

  return { created: true, backupPath: targetPath, timestamp: now };
}

// ---------------------------------------------------------------------------
// 10. Standardized Fetch Timeout Helper
// ---------------------------------------------------------------------------

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 8000,
): Promise<globalThis.Response> {
  const signal = init.signal
    ? AbortSignal.any([init.signal, AbortSignal.timeout(timeoutMs)])
    : AbortSignal.timeout(timeoutMs);
  return fetch(url, { ...init, signal });
}
