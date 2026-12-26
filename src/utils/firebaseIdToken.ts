import crypto from 'node:crypto';

export interface VerifiedFirebaseOwner {
  uid: string;
  email: string;
}

interface CertCacheEntry {
  certs: Record<string, string>;
  expiresAtMs: number;
}

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: CertCacheEntry | null = null;

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 300;
  return Math.min(parsed, 3600 * 6);
}

export async function fetchGoogleFirebaseCerts(
  forceRefresh = false,
): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && cachedCerts.expiresAtMs > now) {
    return cachedCerts.certs;
  }

  const res = await fetch(FIREBASE_CERTS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase public keys (${res.status}).`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  cachedCerts = {
    certs,
    expiresAtMs: now + maxAgeSec * 1000,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function verifyFirebaseIdTokenWithCerts(
  idToken: string,
  certs: Record<string, string>,
  expectedProjectId: string,
  expectedOwnerEmail: string,
  nowMs = Date.now(),
): VerifiedFirebaseOwner | null {
  if (typeof idToken !== 'string' || idToken.length < 40 || idToken.length > 10000) {
    return null;
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const certPem = Object.prototype.hasOwnProperty.call(certs, header.kid)
    ? certs[header.kid]
    : undefined;
  if (!certPem || typeof certPem !== 'string') {
    return null;
  }

  let signatureValid = false;
  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    signatureValid = verifier.verify(certPem, Buffer.from(signatureB64, 'base64url'));
  } catch {
    signatureValid = false;
  }
  if (!signatureValid) return null;

  const payload = decodeBase64UrlJson<{
    aud?: unknown;
    iss?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    auth_time?: unknown;
    email?: unknown;
    email_verified?: unknown;
  }>(payloadB64);

  if (!payload || typeof payload !== 'object') return null;

  const nowSec = Math.floor(nowMs / 1000);
  if (payload.aud !== expectedProjectId) return null;
  if (payload.iss !== `https://securetoken.google.com/${expectedProjectId}`) return null;
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    return null;
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    return null;
  }
  if (payload.email_verified !== true || typeof payload.email !== 'string') {
    return null;
  }
  if (payload.email.trim().toLowerCase() !== expectedOwnerEmail.trim().toLowerCase()) {
    return null;
  }

  return {
    uid: payload.sub,
    email: payload.email.trim().toLowerCase(),
  };
}

export async function verifyFirebaseOwnerIdToken(
  idToken: string,
  expectedProjectId: string,
  expectedOwnerEmail: string,
): Promise<VerifiedFirebaseOwner | null> {
  if (!expectedProjectId) return null;
  const certs = await fetchGoogleFirebaseCerts(false);
  const firstPass = verifyFirebaseIdTokenWithCerts(
    idToken,
    certs,
    expectedProjectId,
    expectedOwnerEmail,
  );
  if (firstPass) return firstPass;

  // Retry once with refreshed Google public certificates in case keys rotated
  const freshCerts = await fetchGoogleFirebaseCerts(true);
  return verifyFirebaseIdTokenWithCerts(
    idToken,
    freshCerts,
    expectedProjectId,
    expectedOwnerEmail,
  );
}
