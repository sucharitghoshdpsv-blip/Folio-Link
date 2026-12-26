import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyFirebaseIdTokenWithCerts } from './firebaseIdToken';

function makeSignedToken(
  payload: Record<string, unknown>,
  privateKeyPem: string,
  kid = 'key-1',
) {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${body}`);
  signer.end();
  const sig = signer.sign(privateKeyPem).toString('base64url');
  return `${header}.${body}.${sig}`;
}

test('verifyFirebaseIdTokenWithCerts accepts valid verified owner token and rejects wrong email, unverified, or forged tokens', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const certs = { 'key-1': publicKey };
  const nowSec = Math.floor(Date.now() / 1000);
  const basePayload = {
    aud: 'winged-name-wxq1s',
    iss: 'https://securetoken.google.com/winged-name-wxq1s',
    sub: 'owner_uid_123',
    iat: nowSec - 60,
    auth_time: nowSec - 60,
    exp: nowSec + 3600,
    email: 'sucharitghoshdpsv@gmail.com',
    email_verified: true,
  };

  const validToken = makeSignedToken(basePayload, privateKey);
  const verified = verifyFirebaseIdTokenWithCerts(
    validToken,
    certs,
    'winged-name-wxq1s',
    'sucharitghoshdpsv@gmail.com',
    nowSec * 1000,
  );
  assert.deepEqual(verified, {
    uid: 'owner_uid_123',
    email: 'sucharitghoshdpsv@gmail.com',
  });

  const wrongEmail = makeSignedToken(
    { ...basePayload, email: 'attacker@example.com' },
    privateKey,
  );
  assert.equal(
    verifyFirebaseIdTokenWithCerts(
      wrongEmail,
      certs,
      'winged-name-wxq1s',
      'sucharitghoshdpsv@gmail.com',
      nowSec * 1000,
    ),
    null,
  );

  const unverified = makeSignedToken(
    { ...basePayload, email_verified: false },
    privateKey,
  );
  assert.equal(
    verifyFirebaseIdTokenWithCerts(
      unverified,
      certs,
      'winged-name-wxq1s',
      'sucharitghoshdpsv@gmail.com',
      nowSec * 1000,
    ),
    null,
  );

  const expired = makeSignedToken(
    { ...basePayload, exp: nowSec - 10 },
    privateKey,
  );
  assert.equal(
    verifyFirebaseIdTokenWithCerts(
      expired,
      certs,
      'winged-name-wxq1s',
      'sucharitghoshdpsv@gmail.com',
      nowSec * 1000,
    ),
    null,
  );

  const [h, , s] = validToken.split('.');
  const tamperedBody = Buffer.from(
    JSON.stringify({ ...basePayload, sub: 'other_uid' }),
  ).toString('base64url');
  assert.equal(
    verifyFirebaseIdTokenWithCerts(
      `${h}.${tamperedBody}.${s}`,
      certs,
      'winged-name-wxq1s',
      'sucharitghoshdpsv@gmail.com',
      nowSec * 1000,
    ),
    null,
  );
});
