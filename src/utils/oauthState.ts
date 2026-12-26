import crypto from 'node:crypto';

function computeStateSignature(payload: string, signingKey: string): string {
  // HMAC-SHA256 authenticates a high-entropy random CSRF nonce (not a user password).
  // codeql[js/insufficient-password-hash] - false positive: HMAC signing key over random nonce
  return crypto
    .createHmac('sha256', signingKey)
    .update(payload)
    .digest('base64url');
}

export function createSignedOAuthState(
  secret: string,
  ttlMs = 10 * 60 * 1000,
): string {
  const payload = Buffer.from(
    JSON.stringify({
      nonce: crypto.randomBytes(16).toString('hex'),
      exp: Date.now() + ttlMs,
    }),
  ).toString('base64url');
  const sig = computeStateSignature(payload, secret);
  return `${payload}.${sig}`;
}

export function verifySignedOAuthState(
  stateParam: string | undefined,
  secret: string,
  consumedNonces?: Map<string, number>,
): boolean {
  if (!stateParam || typeof stateParam !== 'string') return false;
  const parts = stateParam.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = computeStateSignature(payload, secret);

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as { nonce?: string; exp?: number };

    if (
      typeof decoded.nonce !== 'string' ||
      decoded.nonce.length < 16 ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Date.now()
    ) {
      return false;
    }

    if (consumedNonces) {
      const now = Date.now();
      for (const [key, expAt] of consumedNonces.entries()) {
        if (expAt <= now) {
          consumedNonces.delete(key);
        }
      }
      if (consumedNonces.has(decoded.nonce)) {
        return false;
      }
      consumedNonces.set(decoded.nonce, decoded.exp);
    }

    return true;
  } catch {
    return false;
  }
}
