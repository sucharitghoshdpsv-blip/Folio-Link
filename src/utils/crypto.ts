const PASSCODE_KDF_SALT = 'coco-foliolink-visitor-lock-v2';
const PASSCODE_KDF_ITERATIONS = 210_000;
const PASSCODE_KDF_BYTES = 32; // 64 hex characters (matches firestore.rules constraint)

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPasscode(passcode: string): Promise<string> {
  const normalized = passcode.trim();
  const encoder = new TextEncoder();

  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      encoder.encode(normalized),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const derived = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: encoder.encode(PASSCODE_KDF_SALT),
        iterations: PASSCODE_KDF_ITERATIONS,
        hash: 'SHA-256',
      },
      keyMaterial,
      PASSCODE_KDF_BYTES * 8,
    );
    const bytes = Array.from(new Uint8Array(derived));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // Node fallback using matching PBKDF2-HMAC-SHA256 parameters
  const nodeCrypto = await import('node:crypto');
  return nodeCrypto
    .pbkdf2Sync(
      normalized,
      PASSCODE_KDF_SALT,
      PASSCODE_KDF_ITERATIONS,
      PASSCODE_KDF_BYTES,
      'sha256',
    )
    .toString('hex');
}

export async function verifyPasscode(
  inputPasscode: string,
  expectedHash: string,
): Promise<boolean> {
  if (!inputPasscode.trim() || !expectedHash) {
    return false;
  }
  const candidateHash = await hashPasscode(inputPasscode);
  return constantTimeHexEqual(candidateHash.toLowerCase(), expectedHash.toLowerCase());
}

export function validateNewPasscode(passcode: string): {
  valid: boolean;
  error?: string;
} {
  const trimmed = passcode.trim();
  if (trimmed.length < 4) {
    return { valid: false, error: 'Passcode must be at least 4 characters long.' };
  }
  if (trimmed.length > 32) {
    return { valid: false, error: 'Passcode must be 32 characters or fewer.' };
  }
  return { valid: true };
}
