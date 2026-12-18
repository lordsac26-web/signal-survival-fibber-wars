// Server-only HMAC signing key for ranked daily-run tokens.
//
// Prefers the app's DAILY_RUN_SECRET (then ACTOR_TOKEN_SECRET) when it has a
// value. Otherwise it uses a server-generated key stored in DailyRunKey, whose
// row-level security lets only admins (and the service role) read it — so the
// client can never derive a valid token on its own and the leaderboard keeps
// working without manual setup.

import { secrets } from 'base44:runtime';

const FALLBACK_ENTITY = 'DailyRunKey';

// A declared-but-unset secret must never break a ranked run: the read is
// guarded, so the DailyRunKey fallback still answers when nothing is configured.
function readSecret(name) {
  try {
    const value = secrets.get(name);
    return typeof value === 'string' ? value.trim() : '';
  } catch {
    return '';
  }
}

// Every configured key a token may have been signed with, in preference order.
// A secret can reach one function's runtime before another's, so a run started
// under one key must still verify under the other.
export function configuredDailyRunSecrets() {
  return [...new Set([readSecret('DAILY_RUN_SECRET'), readSecret('ACTOR_TOKEN_SECRET')].filter(Boolean))];
}

// The key new ranked runs are signed with.
export function configuredDailyRunSecret() {
  return configuredDailyRunSecrets()[0] || '';
}

function firstRow(result) {
  if (Array.isArray(result)) return result[0] || null;
  const items = result?.items;
  return Array.isArray(items) ? items[0] || null : null;
}

export async function getDailyRunSigningKey(base44, configuredSecret) {
  const configured = typeof configuredSecret === 'string' ? configuredSecret.trim() : '';
  if (configured) return configured;

  // Oldest row wins, so a first-use race between two concurrent starts still
  // converges on one key instead of invalidating the loser's token.
  const existing = firstRow(
    await base44.asServiceRole.entities[FALLBACK_ENTITY].filter({}, { sort: 'created_date', limit: 1 })
  );
  if (existing?.value) return String(existing.value);

  const created = await base44.asServiceRole.entities[FALLBACK_ENTITY].create({
    value: `${crypto.randomUUID()}${crypto.randomUUID()}`,
    createdAt: new Date().toISOString()
  });

  const oldest = firstRow(
    await base44.asServiceRole.entities[FALLBACK_ENTITY].filter({}, { sort: 'created_date', limit: 1 })
  );
  return String(oldest?.value || created?.value || '');
}