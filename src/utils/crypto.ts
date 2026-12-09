export async function hashPasscode(passcode: string): Promise<string> {
  const normalized = passcode.trim();
  const encoder = new TextEncoder();
  const data = encoder.encode(normalized);

  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(digest));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // Fallback for environments without SubtleCrypto
  const nodeCrypto = await import('node:crypto');
  return nodeCrypto.createHash('sha256').update(normalized).digest('hex');
}

export async function verifyPasscode(
  inputPasscode: string,
  expectedHash: string,
): Promise<boolean> {
  if (!inputPasscode.trim() || !expectedHash) {
    return false;
  }
  const candidateHash = await hashPasscode(inputPasscode);
  return candidateHash === expectedHash;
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
