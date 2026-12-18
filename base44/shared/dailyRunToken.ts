// HMAC-signed ranked daily-run tokens.
//
// Plausibility bounds alone only reject IMPOSSIBLE telemetry; a caller can still
// POST internally consistent, plausible numbers without ever playing. A ranked
// run must therefore be started through startDailyRun, which issues this token
// bound to the user, the UTC day and the day's seeded technician. submitDailyScore
// verifies it and bounds the claimed run length by the real time elapsed since
// the server issued it, so a fabricated long run has to be waited out for real.

export const RUN_TOKEN_VERSION = 1;

// Slack allowed between the token's issue time and the claimed run length, for
// clock skew and the final wave's bookkeeping.
export const RUN_TOKEN_SKEW_SEC = 45;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacBase64Url(secret, data) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signDailyRunToken({ dayKey, userId, characterId, issuedAt, nonce }, secret) {
  const payload = {
    v: RUN_TOKEN_VERSION,
    d: String(dayKey),
    u: String(userId),
    c: String(characterId),
    i: Number(issuedAt),
    n: String(nonce)
  };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = await hmacBase64Url(secret, body);
  return `${body}.${sig}`;
}

// Returns the verified payload, or null for a missing, tampered, malformed or
// wrong-version token. Never throws on bad input.
export async function verifyDailyRunToken(token, secret) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 2048) return null;
  if (!secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expected = await hmacBase64Url(secret, body);
  if (!constantTimeEqual(expected, sig)) return null;

  let payload = null;
  try {
    payload = JSON.parse(decoder.decode(fromBase64Url(body)));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;
  if (payload.v !== RUN_TOKEN_VERSION) return null;
  if (typeof payload.d !== 'string' || typeof payload.u !== 'string' || typeof payload.c !== 'string') return null;
  if (typeof payload.n !== 'string' || !Number.isFinite(Number(payload.i))) return null;
  return { ...payload, i: Number(payload.i) };
}

// Whole seconds between the token's issue time and now (negative if the token
// claims to have been issued in the future).
export function runTokenElapsedSec(issuedAt, now = new Date()) {
  const issued = Number(issuedAt);
  if (!Number.isFinite(issued)) return NaN;
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  return Math.floor((nowMs - issued) / 1000);
}