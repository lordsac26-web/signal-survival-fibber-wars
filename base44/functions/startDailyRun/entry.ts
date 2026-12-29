import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { dailyCharacterId, isValidSubmittedDayKey, utcDayKey } from '../../shared/dailyScoring.ts';
import { signDailyRunToken } from '../../shared/dailyRunToken.ts';
import { configuredDailyRunSecret, getDailyRunSigningKey } from '../../shared/dailyRunKey.ts';

// One ranked score per account per UTC day is all the board accepts, so a
// generous handful of starts is enough for restarts while still stopping a
// script from minting tickets all day long.
const MAX_TICKETS_PER_DAY = 5;

// Starts a RANKED daily run. The returned token is the server's record that the
// run began now, bound to this user, the UTC day and that day's seeded
// technician. submitDailyScore refuses any ranked submission without a valid
// token and bounds the claimed duration by the time elapsed since issuance.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e?.status === 401 ? null : Promise.reject(e)));
    if (!user) {
      return Response.json({ error: 'Sign in required to start a ranked daily run.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const now = new Date();
    const dayKey = typeof body?.dayKey === 'string' && body.dayKey.trim() ? body.dayKey.trim() : utcDayKey(now);
    if (!isValidSubmittedDayKey(dayKey, now)) {
      return Response.json({ error: 'Invalid or expired UTC dayKey.' }, { status: 400 });
    }

    const secret = await getDailyRunSigningKey(base44, configuredDailyRunSecret());
    if (!secret) {
      return Response.json({ error: 'Ranked daily runs are not configured.' }, { status: 500 });
    }

    const userId = String(user.id);
    const issuedToday = await base44.asServiceRole.entities.DailyRunStart.filter({ dayKey, userId });
    if (Array.isArray(issuedToday) && issuedToday.length >= MAX_TICKETS_PER_DAY) {
      return Response.json(
        {
          error: `Ranked shift tickets for today are used up (${MAX_TICKETS_PER_DAY} per account per UTC day). Today's run can still be played unranked.`,
          limited: true
        },
        { status: 429 }
      );
    }

    const characterId = dailyCharacterId(dayKey);
    const issuedAt = now.getTime();
    // The nonce ties the signed token to this ticket row, which is also the row
    // reportDailyWave writes the run's wave ledger onto.
    const nonce = crypto.randomUUID();
    const token = await signDailyRunToken({ dayKey, userId, characterId, issuedAt, nonce }, secret);

    const start = await base44.asServiceRole.entities.DailyRunStart.create({
      dayKey,
      userId,
      characterId,
      issuedAt: new Date(issuedAt).toISOString(),
      nonce,
      lastWave: 1,
      lastWaveAt: new Date(issuedAt).toISOString()
    });

    // Race guard: concurrent starts can all pass the check above. Keep the
    // earliest tickets and refuse the ones that pushed the account past the cap.
    const issuedAfter = await base44.asServiceRole.entities.DailyRunStart.filter({ dayKey, userId });
    if (Array.isArray(issuedAfter) && issuedAfter.length > MAX_TICKETS_PER_DAY) {
      await base44.asServiceRole.entities.DailyRunStart.delete(start.id).catch(() => {});
      return Response.json(
        {
          error: `Ranked shift tickets for today are used up (${MAX_TICKETS_PER_DAY} per account per UTC day). Today's run can still be played unranked.`,
          limited: true
        },
        { status: 429 }
      );
    }

    return Response.json({ ok: true, token, dayKey, characterId, issuedAt });
  } catch (error) {
    return Response.json({ error: error?.message || 'Could not start a ranked daily run.' }, { status: 500 });
  }
}