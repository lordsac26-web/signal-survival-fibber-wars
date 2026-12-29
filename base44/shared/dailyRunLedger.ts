// Server-side wave ledger for ranked daily runs.
//
// The signed run token proves only that a ranked run STARTED; the numbers in the
// final POST are still authored by the client. So progress is recorded by the
// server as it happens: reportDailyWave writes each wave start onto the ticket
// row with a server timestamp, and submitDailyScore ranks the wave count the
// server itself recorded. Claiming a high wave now means reporting it wave by
// wave, at the real pace the wave curve allows, for as long as the run lasts.

import { verifyDailyRunToken } from './dailyRunToken.ts';
import { configuredDailyRunSecrets, getDailyRunSigningKey } from './dailyRunKey.ts';
import { waveDurationSec } from './dailyScoring.ts';

export const TRACKED_TICKET_ENTITY = 'DailyRunStart';
export const MAX_TRACKED_WAVE = 100;

// A completed wave always lasts its full curve duration in game time, and game
// time never runs faster than the wall clock (fixed step, throttled tabs slow it
// down), so two wave starts can never be closer than that. 10% is slack for the
// clock, the same tolerance the duration bounds already use.
export const WAVE_PACING_TOLERANCE = 0.9;

export function minWaveSpacingSec(previousWave) {
  return Math.floor(waveDurationSec(Math.max(1, Number(previousWave) || 1)) * WAVE_PACING_TOLERANCE);
}

// Verifies a ranked run token against every key the app can hold: either
// configured secret first, then the stored DailyRunKey record (a run started
// while a secret was still propagating between runtimes still verifies).
export async function resolveDailyRunToken(base44, token) {
  for (const key of configuredDailyRunSecrets()) {
    const payload = await verifyDailyRunToken(token, key);
    if (payload) return payload;
  }
  const storedKey = await getDailyRunSigningKey(base44, '');
  return storedKey ? await verifyDailyRunToken(token, storedKey) : null;
}

function firstRow(result) {
  if (Array.isArray(result)) return result[0] || null;
  const items = result?.items;
  return Array.isArray(items) ? items[0] || null : null;
}

// The ticket this token was issued for, or null when the run was never tracked.
export async function findTrackedTicket(base44, payload) {
  return firstRow(
    await base44.asServiceRole.entities[TRACKED_TICKET_ENTITY].filter({
      dayKey: payload.d,
      userId: payload.u,
      nonce: payload.n
    })
  );
}

// Highest wave start the server recorded. A run that died on wave 1 has no
// checkpoint yet, so the floor is 1.
export function trackedWave(ticket) {
  const wave = Number(ticket?.lastWave);
  return Number.isInteger(wave) && wave >= 1 ? Math.min(wave, MAX_TRACKED_WAVE) : 1;
}