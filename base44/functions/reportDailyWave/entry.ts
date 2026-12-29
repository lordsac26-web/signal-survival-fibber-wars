import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  findTrackedTicket,
  minWaveSpacingSec,
  resolveDailyRunToken,
  trackedWave,
  MAX_TRACKED_WAVE
} from '../../shared/dailyRunLedger.ts';

// Records the START of a wave in a ranked daily run, server-side, as it happens.
// This is the ledger submitDailyScore ranks from, so the ranked wave count is
// never taken from the final submission's own numbers. Ordered and pace-gated:
// wave N can only be recorded after N-1, and never sooner than wave N-1 can be
// played, so a fabricated high wave has to be reported in real time, one wave at
// a time, for as long as the run lasts.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) {
      return Response.json({ error: 'Sign in required to record ranked run progress.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const runToken = await resolveDailyRunToken(base44, body?.runToken);
    if (!runToken) {
      return Response.json(
        {
          error: 'Ranked daily runs must be started through the official client.',
          rejected: true,
          reasons: ['run_token_invalid']
        },
        { status: 403 }
      );
    }
    if (runToken.u !== String(user.id)) {
      return Response.json(
        { error: 'Run token does not belong to this account.', rejected: true, reasons: ['run_token_mismatch'] },
        { status: 403 }
      );
    }

    const wave = Number(body?.wave);
    if (!Number.isInteger(wave) || wave < 2 || wave > MAX_TRACKED_WAVE) {
      return Response.json({ error: 'Invalid wave number.' }, { status: 400 });
    }

    const ticket = await findTrackedTicket(base44, runToken);
    if (!ticket) {
      return Response.json(
        { error: 'This ranked run has no server-side record.', rejected: true, reasons: ['run_not_tracked'] },
        { status: 403 }
      );
    }

    const tracked = trackedWave(ticket);
    // A retried report is a no-op, never a second checkpoint.
    if (wave <= tracked) {
      return Response.json({ ok: true, wave: tracked, duplicate: true });
    }
    if (wave !== tracked + 1) {
      return Response.json(
        { error: 'Wave progress must be recorded in order.', rejected: true, reasons: ['wave_out_of_order'] },
        { status: 422 }
      );
    }

    const now = Date.now();
    const lastAt = Date.parse(String(ticket.lastWaveAt || ticket.issuedAt || ''));
    const gapSec = Number.isFinite(lastAt) ? Math.floor((now - lastAt) / 1000) : -1;
    const requiredSec = minWaveSpacingSec(tracked);
    if (gapSec < requiredSec) {
      return Response.json(
        {
          error: 'Wave reported faster than it can be played.',
          rejected: true,
          reasons: ['wave_pacing'],
          waitSec: requiredSec - Math.max(0, gapSec)
        },
        { status: 429 }
      );
    }

    await base44.asServiceRole.entities.DailyRunStart.update(ticket.id, {
      lastWave: wave,
      lastWaveAt: new Date(now).toISOString()
    });

    return Response.json({ ok: true, wave, trackedAt: new Date(now).toISOString() });
  } catch (error) {
    return Response.json({ error: error?.message || 'Could not record ranked wave progress.' }, { status: 500 });
  }
}