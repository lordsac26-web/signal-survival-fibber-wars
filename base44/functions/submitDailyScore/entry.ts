import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  computeDailyScore,
  evaluateDailySubmission,
  isValidSubmittedDayKey
} from '../../shared/dailyScoring.ts';
import { runTokenElapsedSec, RUN_TOKEN_SKEW_SEC } from '../../shared/dailyRunToken.ts';
import { findTrackedTicket, resolveDailyRunToken, trackedWave } from '../../shared/dailyRunLedger.ts';

function sanitizeDisplayName(user) {
  const raw = String(user?.full_name || user?.email?.split('@')[0] || 'Technician').trim();
  const cleaned = raw.replace(/\s+/g, ' ').slice(0, 40);
  return cleaned || 'Technician';
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(e => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) {
      return Response.json({ error: 'Sign in required to submit a ranked daily score.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const now = new Date();
    const dayKey = typeof body?.dayKey === 'string' ? body.dayKey.trim() : '';
    if (!isValidSubmittedDayKey(dayKey, now)) {
      return Response.json({ error: 'Invalid or expired UTC dayKey.' }, { status: 400 });
    }

    const characterId = typeof body?.characterId === 'string' ? body.characterId.trim() : '';
    const waveReached = Number(body?.waveReached);
    const kills = Number(body?.kills);
    const runDurationSec = Number(body?.runDurationSec);

    if (
      !characterId ||
      !Number.isInteger(waveReached) ||
      waveReached < 1 ||
      !Number.isInteger(kills) ||
      kills < 0 ||
      !Number.isFinite(runDurationSec) ||
      runDurationSec < 0
    ) {
      return Response.json({ error: 'Invalid run telemetry fields.' }, { status: 400 });
    }

    const userId = String(user.id);
    const existing = await base44.asServiceRole.entities.DailyScore.filter({ dayKey, userId });
    if (Array.isArray(existing) && existing.length > 0) {
      return Response.json(
        {
          error: 'Ranked daily score already submitted for this UTC day.',
          duplicate: true,
          existing: {
            dayKey: existing[0].dayKey,
            score: existing[0].score,
            waveReached: existing[0].waveReached,
            kills: existing[0].kills,
            runDurationSec: existing[0].runDurationSec,
            submittedAt: existing[0].submittedAt,
            flagged: Boolean(existing[0].flagged)
          }
        },
        { status: 409 }
      );
    }

    // RUN TOKEN + WAVE LEDGER (trust boundary): the signed token proves the run
    // started through startDailyRun, and reportDailyWave wrote every wave start
    // onto that ticket with a server timestamp while the run was played. The
    // ranked wave count comes from that server-side record, never from this POST.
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
    if (runToken.d !== dayKey || runToken.u !== userId || runToken.c !== characterId) {
      return Response.json(
        { error: 'Run token does not match this run.', rejected: true, reasons: ['run_token_mismatch'] },
        { status: 403 }
      );
    }
    // SERVER-RECORDED PROGRESS: rank the wave count the ledger actually recorded
    // during the run. A claim above it is capped to it, so a fabricated high wave
    // buys nothing, and the plausibility bounds below are applied to the verified
    // wave rather than the claimed one.
    const trackedTicket = await findTrackedTicket(base44, runToken);
    if (!trackedTicket) {
      return Response.json(
        {
          error: 'This ranked run was not tracked by the server, so it cannot be ranked.',
          rejected: true,
          reasons: ['run_not_tracked']
        },
        { status: 403 }
      );
    }
    const rankedWave = Math.min(waveReached, trackedWave(trackedTicket));

    const runElapsedSec = runTokenElapsedSec(runToken.i, now);
    if (!Number.isFinite(runElapsedSec) || runElapsedSec < 0) {
      return Response.json(
        { error: 'Run token clock is invalid.', rejected: true, reasons: ['run_token_clock'] },
        { status: 403 }
      );
    }

    const roundedDuration = Math.max(0, Math.round(runDurationSec));
    if (roundedDuration > runElapsedSec + RUN_TOKEN_SKEW_SEC) {
      return Response.json(
        {
          error: 'Reported run length exceeds the time since the run started.',
          rejected: true,
          reasons: ['duration_exceeds_run_elapsed']
        },
        { status: 422 }
      );
    }

    const sanity = evaluateDailySubmission(
      {
        dayKey,
        characterId,
        waveReached: rankedWave,
        kills,
        runDurationSec: roundedDuration
      },
      // `now` turns on the server wall-clock bound: a claimed run can never be
      // longer than the UTC day has actually existed.
      now
    );

    // TRUST BOUNDARY: the wave count is the server's own record and the run
    // length is bounded by the real time elapsed since the ticket was issued;
    // kills are client input but bounded by that real elapsed time and by the
    // verified wave's ceiling. Anything impossible or time-inconsistent is
    // REJECTED (no row is written, so nothing can be ranked), never stored as a
    // flagged-but-scored entry.
    if (sanity.reasons.length > 0) {
      return Response.json(
        {
          error: 'Run telemetry failed server-side verification and was not ranked.',
          rejected: true,
          reasons: sanity.reasons
        },
        { status: 422 }
      );
    }

    const score = computeDailyScore({ waveReached: rankedWave, kills, runDurationSec: roundedDuration });

    const record = await base44.asServiceRole.entities.DailyScore.create({
      dayKey,
      userId,
      displayName: sanitizeDisplayName(user),
      characterId,
      waveReached: rankedWave,
      kills,
      score,
      runDurationSec: roundedDuration,
      submittedAt: now.toISOString(),
      // Only verified telemetry reaches storage, so rows are never flagged.
      flagged: false
    });

    // Race-condition guard: if two concurrent requests inserted rows for the
    // same (dayKey, userId), keep only the earliest row and remove the extra.
    const allForUser = await base44.asServiceRole.entities.DailyScore.filter({ dayKey, userId });
    if (Array.isArray(allForUser) && allForUser.length > 1) {
      const sorted = [...allForUser].sort(
        (a, b) =>
          String(a.submittedAt || '').localeCompare(String(b.submittedAt || '')) ||
          String(a.id || '').localeCompare(String(b.id || ''))
      );
      const canonical = sorted[0];
      if (canonical && canonical.id !== record.id) {
        await base44.asServiceRole.entities.DailyScore.delete(record.id).catch(() => {});
        return Response.json(
          {
            error: 'Ranked daily score already submitted for this UTC day.',
            duplicate: true,
            existing: {
              dayKey: canonical.dayKey,
              score: canonical.score,
              waveReached: canonical.waveReached,
              kills: canonical.kills,
              runDurationSec: canonical.runDurationSec,
              submittedAt: canonical.submittedAt,
              flagged: Boolean(canonical.flagged)
            }
          },
          { status: 409 }
        );
      }
    }

    return Response.json({
      ok: true,
      flagged: false,
      entry: {
        dayKey: record.dayKey,
        displayName: record.displayName,
        characterId: record.characterId,
        waveReached: record.waveReached,
        kills: record.kills,
        score: record.score,
        runDurationSec: record.runDurationSec,
        submittedAt: record.submittedAt,
        flagged: Boolean(record.flagged)
      }
    });
  } catch (error) {
    return Response.json({ error: error?.message || 'Failed to submit daily score.' }, { status: 500 });
  }
}