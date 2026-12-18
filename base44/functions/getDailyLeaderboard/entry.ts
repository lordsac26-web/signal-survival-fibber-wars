import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { isValidDayKeyFormat, previousUtcDayKey, utcDayKey } from '../../shared/dailyScoring.ts';

// Cost bounds. The board only ever shows the top 50, so one capped page of the
// highest scores ranks it correctly. Recent days only, and a light per-caller
// limit, so nobody can page through every past day or hammer the read path.
const MAX_FETCH_ROWS = 200;
const TOP_ENTRIES = 50;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_CALLS = 30;

const recentCalls = new Map();

function callerIp(req) {
  const header = req?.headers?.get
    ? req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')
    : '';
  return String(header || '').split(',')[0].trim();
}

// Best-effort per-runtime sliding window: enough to blunt a loop, no storage cost.
function isRateLimited(key, max, nowMs) {
  const fresh = (recentCalls.get(key) || []).filter((t) => nowMs - t < RATE_WINDOW_MS);
  fresh.push(nowMs);
  recentCalls.set(key, fresh);
  if (recentCalls.size > 2000) {
    for (const [k, stamps] of recentCalls) {
      if (!stamps.some((t) => nowMs - t < RATE_WINDOW_MS)) recentCalls.delete(k);
    }
  }
  return fresh.length > max;
}

function isRecentDayKey(dayKey, now) {
  return dayKey === utcDayKey(now) || dayKey === previousUtcDayKey(now);
}

async function fetchTopRows(base44, dayKey) {
  const res = await base44.asServiceRole.entities.DailyScore.filter(
    { dayKey, flagged: false },
    { sort: '-score', limit: MAX_FETCH_ROWS }
  );
  if (Array.isArray(res)) return res;
  return Array.isArray(res?.items) ? res.items : [];
}

// Exact rank for a player outside the fetched window, without reading the board.
async function rankOf(base44, dayKey, row) {
  const score = Number(row.score) || 0;
  const higher = await base44.asServiceRole.entities.DailyScore.count({
    dayKey,
    flagged: false,
    score: { $gt: score }
  });
  const earlier = row.submittedAt
    ? await base44.asServiceRole.entities.DailyScore.count({
        dayKey,
        flagged: false,
        score,
        submittedAt: { $lt: row.submittedAt }
      })
    : 0;
  return Number(higher || 0) + Number(earlier || 0) + 1;
}

function mapEntry(row) {
  return {
    displayName: row.displayName || 'Technician',
    characterId: row.characterId,
    waveReached: row.waveReached,
    kills: row.kills,
    score: row.score,
    runDurationSec: row.runDurationSec,
    submittedAt: row.submittedAt
  };
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const now = new Date();
    const requestedKey = typeof body?.dayKey === 'string' && body.dayKey.trim()
      ? body.dayKey.trim()
      : utcDayKey(now);

    if (!isValidDayKeyFormat(requestedKey)) {
      return Response.json({ error: 'Invalid dayKey format (expected YYYYMMDD).' }, { status: 400 });
    }
    if (!isRecentDayKey(requestedKey, now)) {
      return Response.json({ error: 'Only today and yesterday are ranked boards.' }, { status: 400 });
    }

    const user = await base44.auth.me().catch(e => (e?.status === 401 ? null : Promise.reject(e)));
    const userId = user?.id ? String(user.id) : null;

    const ip = callerIp(req);
    const rateKey = userId ? `user:${userId}` : `ip:${ip || 'unknown'}`;
    if (isRateLimited(rateKey, ip ? RATE_MAX_CALLS : RATE_MAX_CALLS * 4, now.getTime())) {
      return Response.json({ error: 'Too many leaderboard requests. Try again in a minute.' }, { status: 429 });
    }

    const rows = await fetchTopRows(base44, requestedKey);
    rows.sort(
      (a, b) =>
        (Number(b.score) || 0) - (Number(a.score) || 0) ||
        String(a.submittedAt || '').localeCompare(String(b.submittedAt || '')) ||
        String(a.id || '').localeCompare(String(b.id || ''))
    );

    const entries = rows.slice(0, TOP_ENTRIES).map((row, idx) => ({
      rank: idx + 1,
      ...mapEntry(row),
      isMe: Boolean(userId && row.userId === userId)
    }));

    const totalEntries = await base44.asServiceRole.entities.DailyScore.count({
      dayKey: requestedKey,
      flagged: false
    });

    let myRank = null;
    let myEntry = null;
    let alreadySubmitted = false;

    if (userId) {
      const inList = entries.find((e) => e.isMe) || null;
      const ownRows = inList
        ? []
        : await base44.asServiceRole.entities.DailyScore.filter({ dayKey: requestedKey, userId });
      const mine = inList || (Array.isArray(ownRows) ? ownRows[0] : null);
      if (mine) {
        alreadySubmitted = true;
        const flagged = Boolean(mine.flagged);
        if (!flagged) {
          myRank = inList ? inList.rank : await rankOf(base44, requestedKey, mine);
        }
        myEntry = { rank: myRank, ...mapEntry(mine), flagged };
      }
    }

    return Response.json({
      dayKey: requestedKey,
      totalEntries,
      entries,
      myRank,
      myEntry,
      alreadySubmitted
    });
  } catch (error) {
    return Response.json({ error: error?.message || 'Failed to load daily leaderboard.' }, { status: 500 });
  }
}