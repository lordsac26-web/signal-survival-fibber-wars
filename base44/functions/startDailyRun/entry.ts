import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { secrets } from 'base44:runtime';
import { dailyCharacterId, isValidSubmittedDayKey, utcDayKey } from '../../shared/dailyScoring.ts';
import { signDailyRunToken } from '../../shared/dailyRunToken.ts';
import { getDailyRunSigningKey } from '../../shared/dailyRunKey.ts';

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

    const secret = await getDailyRunSigningKey(base44, secrets.get('DAILY_RUN_SECRET') || secrets.get('ACTOR_TOKEN_SECRET'));
    if (!secret) {
      return Response.json({ error: 'Ranked daily runs are not configured.' }, { status: 500 });
    }

    const characterId = dailyCharacterId(dayKey);
    const issuedAt = now.getTime();
    const token = await signDailyRunToken(
      { dayKey, userId: String(user.id), characterId, issuedAt, nonce: crypto.randomUUID() },
      secret
    );

    return Response.json({ ok: true, token, dayKey, characterId, issuedAt });
  } catch (error) {
    return Response.json({ error: error?.message || 'Could not start a ranked daily run.' }, { status: 500 });
  }
}