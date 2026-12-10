import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isValidDayKeyFormat, utcDayKey } from '../../shared/dailyScoring.ts';

async function fetchAllUnflagged(base44, dayKey) {
  const rows = [];
  let cursor = undefined;
  for (let pageIdx = 0; pageIdx < 4; pageIdx++) {
    const opts = cursor ? { limit: 500, cursor } : { limit: 500 };
    const res = await base44.asServiceRole.entities.DailyScore.filter({ dayKey, flagged: false }, opts);
    if (Array.isArray(res)) {
      rows.push(...res);
      break;
    }
    const items = Array.isArray(res?.items) ? res.items : [];
    rows.push(...items);
    if (!res?.has_more || !res?.next_cursor) break;
    cursor = res.next_cursor;
  }
  return rows;
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const requestedKey = typeof body?.dayKey === 'string' && body.dayKey.trim()
      ? body.dayKey.trim()
      : utcDayKey(new Date());

    if (!isValidDayKeyFormat(requestedKey)) {
      return Response.json({ error: 'Invalid dayKey format (expected YYYYMMDD).' }, { status: 400 });
    }

    const user = await base44.auth.me().catch(e => (e?.status === 401 ? null : Promise.reject(e)));
    const userId = user?.id ? String(user.id) : null;

    const unflagged = await fetchAllUnflagged(base44, requestedKey);
    unflagged.sort(
      (a, b) =>
        (Number(b.score) || 0) - (Number(a.score) || 0) ||
        String(a.submittedAt || '').localeCompare(String(b.submittedAt || '')) ||
        String(a.id || '').localeCompare(String(b.id || ''))
    );

    const top50 = unflagged.slice(0, 50).map((row, idx) => ({
      rank: idx + 1,
      displayName: row.displayName || 'Technician',
      characterId: row.characterId,
      waveReached: row.waveReached,
      kills: row.kills,
      score: row.score,
      runDurationSec: row.runDurationSec,
      submittedAt: row.submittedAt,
      isMe: Boolean(userId && row.userId === userId)
    }));

    let myRank = null;
    let myEntry = null;
    let alreadySubmitted = false;

    if (userId) {
      const idx = unflagged.findIndex(r => r.userId === userId);
      if (idx >= 0) {
        myRank = idx + 1;
        const mine = unflagged[idx];
        alreadySubmitted = true;
        myEntry = {
          rank: myRank,
          displayName: mine.displayName || 'Technician',
          characterId: mine.characterId,
          waveReached: mine.waveReached,
          kills: mine.kills,
          score: mine.score,
          runDurationSec: mine.runDurationSec,
          submittedAt: mine.submittedAt,
          flagged: false
        };
      } else {
        const ownRows = await base44.asServiceRole.entities.DailyScore.filter({ dayKey: requestedKey, userId });
        if (Array.isArray(ownRows) && ownRows.length > 0) {
          alreadySubmitted = true;
          const mine = ownRows[0];
          myEntry = {
            rank: null,
            displayName: mine.displayName || 'Technician',
            characterId: mine.characterId,
            waveReached: mine.waveReached,
            kills: mine.kills,
            score: mine.score,
            runDurationSec: mine.runDurationSec,
            submittedAt: mine.submittedAt,
            flagged: Boolean(mine.flagged)
          };
        }
      }
    }

    return Response.json({
      dayKey: requestedKey,
      totalEntries: unflagged.length,
      entries: top50,
      myRank,
      myEntry,
      alreadySubmitted
    });
  } catch (error) {
    return Response.json({ error: error?.message || 'Failed to load daily leaderboard.' }, { status: 500 });
  }
}