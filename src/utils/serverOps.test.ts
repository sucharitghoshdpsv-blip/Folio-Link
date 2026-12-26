import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import zlib from 'node:zlib';
import express from 'express';
import {
  BackgroundJobQueue,
  CacheStore,
  CircuitBreaker,
  LatencyTracker,
  computePercentile,
  createCompressionMiddleware,
  createIdempotencyMiddleware,
  createRotatingBackup,
  hashPasswordArgon2id,
  isArgon2Hash,
  paginateArray,
  parseOrCreateTraceContext,
  verifyStoredPassword,
} from './serverOps';

describe('CacheStore', () => {
  it('tracks hits, misses, LRU eviction, and prefix invalidation', () => {
    const cache = new CacheStore(10, '');
    assert.equal(cache.get('missing'), null);
    for (let i = 0; i < 10; i++) {
      cache.set(`public:item-${i}`, i, 10_000);
    }
    // Touch item-0 so item-1 becomes oldest
    assert.equal(cache.get('public:item-0'), 0);
    cache.set('public:item-10', 10, 10_000);
    assert.equal(cache.get('public:item-1'), null);
    assert.equal(cache.get('public:item-0'), 0);

    cache.set('private:token', 'secret', 10_000);
    const removed = cache.invalidate('public:', true);
    assert.ok(removed >= 9);
    assert.equal(cache.get('private:token'), 'secret');

    const stats = cache.stats();
    assert.equal(stats.backend, 'in-memory-lru');
    assert.ok(stats.hits >= 3);
    assert.ok(stats.misses >= 2);
  });

  it('expires entries after TTL elapses', async () => {
    const cache = new CacheStore(10, '');
    cache.set('short', 'value', 100);
    assert.equal(cache.get('short'), 'value');
    await new Promise((r) => setTimeout(r, 130));
    assert.equal(cache.get('short'), null);
  });
});

describe('paginateArray', () => {
  it('paginates slices and clamps out-of-range parameters safely', () => {
    const items = Array.from({ length: 25 }, (_, i) => i + 1);
    const page2 = paginateArray(items, 2, 10);
    assert.deepEqual(page2.items, [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    assert.deepEqual(page2.pagination, {
      page: 2,
      limit: 10,
      totalItems: 25,
      totalPages: 3,
      hasNext: true,
      hasPrev: true,
    });

    const clamped = paginateArray(items, 99, 500, 10, 20);
    assert.equal(clamped.pagination.limit, 20);
    assert.equal(clamped.pagination.page, 2);
    assert.equal(clamped.items.length, 5);
    assert.equal(clamped.pagination.hasNext, false);

    const empty = paginateArray([], 1, 10);
    assert.equal(empty.items.length, 0);
    assert.equal(empty.pagination.totalPages, 1);
  });
});

describe('Argon2id password hashing and legacy migration', () => {
  it('hashes and verifies passwords with Argon2id and rejects wrong passcodes', async () => {
    const encoded = await hashPasswordArgon2id('CocoFlock!2026');
    assert.equal(isArgon2Hash(encoded), true);

    const okResult = await verifyStoredPassword('CocoFlock!2026', encoded, null);
    assert.deepEqual(okResult, { valid: true, needsUpgrade: false });

    const badResult = await verifyStoredPassword('WrongPasscode', encoded, null);
    assert.deepEqual(badResult, { valid: false, needsUpgrade: false });
  });

  it('verifies legacy scrypt hashes and flags them for upgrade to Argon2id', async () => {
    const salt = crypto.randomBytes(16).toString('hex');
    const legacyHash = crypto.scryptSync('LegacyBirbPass', salt, 64).toString('hex');

    const okResult = await verifyStoredPassword('LegacyBirbPass', legacyHash, salt);
    assert.deepEqual(okResult, { valid: true, needsUpgrade: true });

    const badResult = await verifyStoredPassword('WrongPass', legacyHash, salt);
    assert.deepEqual(badResult, { valid: false, needsUpgrade: false });
  });
});

describe('CircuitBreaker', () => {
  it('opens after consecutive failures and recovers through half_open', async () => {
    const breaker = new CircuitBreaker('test-service', 2, 1000);
    await assert.rejects(() =>
      breaker.execute(async () => {
        throw new Error('upstream down');
      }),
    );
    const fallbackVal = await breaker.execute(
      async () => {
        throw new Error('upstream down');
      },
      () => 'cached-fallback',
    );
    assert.equal(fallbackVal, 'cached-fallback');
    assert.equal(breaker.getState(), 'open');

    // Open breaker serves fallback immediately without invoking fn
    let invoked = false;
    const openFallback = await breaker.execute(
      async () => {
        invoked = true;
        return 'live';
      },
      () => 'fast-fail-fallback',
    );
    assert.equal(invoked, false);
    assert.equal(openFallback, 'fast-fail-fallback');

    await new Promise((r) => setTimeout(r, 1050));
    assert.equal(breaker.getState(), 'half_open');

    const recovered = await breaker.execute(async () => 'recovered');
    assert.equal(recovered, 'recovered');
    assert.equal(breaker.getState(), 'closed');
  });
});

describe('BackgroundJobQueue', () => {
  it('deduplicates active keys, retries transient errors, and records history', async () => {
    const queue = new BackgroundJobQueue(2, 10);
    let attempts = 0;

    const first = queue.enqueue(
      'sync-feed',
      async () => {
        attempts += 1;
        if (attempts === 1) {
          throw new Error('transient timeout');
        }
      },
      { dedupeKey: 'feed:1', maxRetries: 2 },
    );

    const dup = queue.enqueue('sync-feed', async () => {}, { dedupeKey: 'feed:1' });
    assert.equal(dup.id.startsWith('dedup_') || dup.id === first.id, true);

    await new Promise((r) => setTimeout(r, 400));
    const snap = queue.snapshot();
    assert.equal(snap.running, 0);
    assert.equal(snap.queued, 0);
    assert.equal(attempts, 2);
    assert.equal(snap.recentJobs[0]?.status, 'completed');
    assert.equal(snap.recentJobs[0]?.attempts, 2);
  });
});

describe('Observability helpers', () => {
  it('preserves valid W3C traceparent IDs and generates new ones for invalid headers', () => {
    const incoming = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
    const continued = parseOrCreateTraceContext(incoming);
    assert.equal(continued.traceId, '4bf92f3577b34da6a3ce929d0e0e4736');
    assert.notEqual(continued.spanId, '00f067aa0ba902b7');
    assert.match(continued.traceparent, /^00-4bf92f3577b34da6a3ce929d0e0e4736-[a-f0-9]{16}-01$/);

    const fresh = parseOrCreateTraceContext('not-a-valid-header');
    assert.match(fresh.traceparent, /^00-[a-f0-9]{32}-[a-f0-9]{16}-01$/);
  });

  it('computes p50, p95, and p99 latencies accurately', () => {
    const sorted = Array.from({ length: 100 }, (_, i) => i + 1);
    assert.equal(computePercentile(sorted, 50), 50);
    assert.equal(computePercentile(sorted, 95), 95);
    assert.equal(computePercentile(sorted, 99), 99);
    assert.equal(computePercentile([], 95), 0);

    const tracker = new LatencyTracker(100);
    for (let i = 1; i <= 20; i++) {
      tracker.record('GET /api/portfolio', i * 5, i === 20 ? 500 : 200);
    }
    const summary = tracker.summary();
    assert.equal(summary.totalRequests, 20);
    assert.equal(summary.errorRequests, 1);
    assert.equal(summary.p50Ms, 50);
    assert.equal(summary.p95Ms, 95);
    assert.equal(summary.routes['GET /api/portfolio'].count, 20);
  });
});

describe('createRotatingBackup', () => {
  it('writes snapshots, respects throttle interval, and prunes beyond maxBackups', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coco-backup-test-'));
    try {
      const source = path.join(tmpDir, 'portfolio-db.json');
      const backupDir = path.join(tmpDir, 'backups');
      fs.writeFileSync(source, JSON.stringify({ hello: 'coco' }));

      const first = createRotatingBackup(source, backupDir, { maxBackups: 2, minIntervalMs: 60_000 });
      assert.equal(first.created, true);

      const throttled = createRotatingBackup(source, backupDir, {
        maxBackups: 2,
        minIntervalMs: 60_000,
        lastBackupAt: first.timestamp,
      });
      assert.equal(throttled.created, false);

      // Seed 2 older backups so pruning keeps strictly 2 newest files
      fs.writeFileSync(path.join(backupDir, 'portfolio-backup-2020-01-01T00-00-00-000Z.json'), '{}');
      fs.writeFileSync(path.join(backupDir, 'portfolio-backup-2021-01-01T00-00-00-000Z.json'), '{}');

      const pruned = createRotatingBackup(source, backupDir, { maxBackups: 2, minIntervalMs: 0 });
      assert.equal(pruned.created, true);
      const remaining = fs.readdirSync(backupDir).filter((f) => f.endsWith('.json'));
      assert.equal(remaining.length, 2);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('HTTP middleware integration (compression + idempotency)', () => {
  it('compresses large JSON with Brotli and Gzip and replays idempotent POST requests', async () => {
    const app = express();
    app.use(express.json());
    app.use(createCompressionMiddleware(256));
    const idempotency = createIdempotencyMiddleware(60_000, 50);

    let callCount = 0;
    const bigPayload = {
      items: Array.from({ length: 80 }, (_, i) => ({
        id: `link-${i}`,
        title: `Coco and Mico adorable adventure clip #${i}`,
      })),
    };

    app.get('/api/big', (_req, res) => {
      res.json(bigPayload);
    });

    app.post('/api/action', idempotency, (req, res) => {
      callCount += 1;
      res.status(201).json({ count: callCount, echo: req.body?.name ?? '' });
    });

    app.post('/api/fail', idempotency, (_req, res) => {
      res.status(500).json({ error: 'transient' });
    });

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === 'object');
      const port = addr.port;

      const requestRaw = (
        method: string,
        urlPath: string,
        headers: Record<string, string>,
        body?: string,
      ) =>
        new Promise<{ status: number; headers: http.IncomingHttpHeaders; raw: Buffer }>((resolve, reject) => {
          const req = http.request(
            { host: '127.0.0.1', port, method, path: urlPath, headers },
            (res) => {
              const chunks: Buffer[] = [];
              res.on('data', (chunk: Buffer) => chunks.push(chunk));
              res.on('end', () => {
                resolve({
                  status: res.statusCode ?? 0,
                  headers: res.headers,
                  raw: Buffer.concat(chunks),
                });
              });
            },
          );
          req.on('error', reject);
          if (body) req.write(body);
          req.end();
        });

      // Brotli roundtrip
      const brRes = await requestRaw('GET', '/api/big', { 'Accept-Encoding': 'br' });
      assert.equal(brRes.status, 200);
      assert.equal(brRes.headers['content-encoding'], 'br');
      const brDecoded = JSON.parse(zlib.brotliDecompressSync(brRes.raw).toString('utf8'));
      assert.equal(brDecoded.items.length, 80);

      // Gzip roundtrip
      const gzRes = await requestRaw('GET', '/api/big', { 'Accept-Encoding': 'gzip' });
      assert.equal(gzRes.status, 200);
      assert.equal(gzRes.headers['content-encoding'], 'gzip');
      const gzDecoded = JSON.parse(zlib.gunzipSync(gzRes.raw).toString('utf8'));
      assert.equal(gzDecoded.items.length, 80);

      // Idempotency replay
      const bodyStr = JSON.stringify({ name: 'coco' });
      const post1 = await requestRaw(
        'POST',
        '/api/action',
        { 'Content-Type': 'application/json', 'Idempotency-Key': 'req-key-001' },
        bodyStr,
      );
      assert.equal(post1.status, 201);
      assert.equal(JSON.parse(post1.raw.toString('utf8')).count, 1);

      const post2 = await requestRaw(
        'POST',
        '/api/action',
        { 'Content-Type': 'application/json', 'Idempotency-Key': 'req-key-001' },
        bodyStr,
      );
      assert.equal(post2.status, 201);
      assert.equal(post2.headers['x-idempotent-replay'], 'true');
      assert.equal(JSON.parse(post2.raw.toString('utf8')).count, 1);
      assert.equal(callCount, 1);

      // Invalid Idempotency-Key header rejected
      const badKey = await requestRaw(
        'POST',
        '/api/action',
        { 'Content-Type': 'application/json', 'Idempotency-Key': 'bad key with spaces!!' },
        bodyStr,
      );
      assert.equal(badKey.status, 400);

      // 500 errors are not cached for replay
      const fail1 = await requestRaw(
        'POST',
        '/api/fail',
        { 'Content-Type': 'application/json', 'Idempotency-Key': 'fail-key-1' },
        '{}',
      );
      assert.equal(fail1.status, 500);
      const fail2 = await requestRaw(
        'POST',
        '/api/fail',
        { 'Content-Type': 'application/json', 'Idempotency-Key': 'fail-key-1' },
        '{}',
      );
      assert.equal(fail2.status, 500);
      assert.equal(fail2.headers['x-idempotent-replay'], undefined);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
