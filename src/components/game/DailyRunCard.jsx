import { useEffect, useState } from 'react';
import { Calendar, Clock, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import GameButton from '@/components/game/GameButton';
import {
  dailyCharacter,
  dailyStartingWeapons,
  formatCountdown,
  formatUtcDayKey,
  msUntilNextUtcMidnight,
  utcDayKey
} from '@/game/daily/dailyRules';
import { base44 } from '@/api/base44Client';

export default function DailyRunCard({ onStartDaily, onOpenLeaderboard }) {
  const [now, setNow] = useState(() => new Date());
  const [status, setStatus] = useState({ loading: true, alreadySubmitted: false, myRank: null, myScore: null });

  const dayKey = utcDayKey(now);
  const character = dailyCharacter(dayKey);
  const weapons = dailyStartingWeapons(dayKey);
  const countdown = formatCountdown(msUntilNextUtcMidnight(now));

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    setStatus(s => ({ ...s, loading: true }));
    base44.functions
      .invoke('getDailyLeaderboard', { dayKey })
      .then(res => {
        if (!alive) return;
        const data = res?.data || {};
        setStatus({
          loading: false,
          alreadySubmitted: Boolean(data.alreadySubmitted),
          myRank: data.myRank ?? null,
          myScore: data.myEntry?.score ?? null
        });
      })
      .catch(() => {
        if (alive) setStatus({ loading: false, alreadySubmitted: false, myRank: null, myScore: null });
      });
    return () => {
      alive = false;
    };
  }, [dayKey]);

  const ranked = !status.alreadySubmitted;

  return (
    <section className="rounded-2xl border-2 border-game-signal/40 bg-game-panel p-4 text-game-ink sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="size-4 text-game-signal" />
          <span className="text-xs font-bold uppercase tracking-widest text-game-signal">
            Daily Run • {formatUtcDayKey(dayKey)}
          </span>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-slate-900/70 px-2.5 py-1 text-xs font-mono text-game-warm">
          <Clock className="size-3.5" />
          <span>Reset {countdown}</span>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-lg font-bold sm:text-xl">{character.name}</h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                ranked
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-400/20 text-amber-200'
              }`}
            >
              {ranked ? <ShieldCheck className="size-3.5" /> : <Sparkles className="size-3.5" />}
              {status.loading ? 'Checking status…' : ranked ? 'Ranked attempt ready' : 'Unranked practice'}
            </span>
          </div>
          <p className="mt-1 text-xs text-game-muted sm:text-sm">
            Fixed kit: <span className="font-semibold text-game-ink">{weapons.map(w => w.archetype || w.name).join(' + ')}</span> • Same waves, themes, affixes &amp; shop for all players today. No profile unlocks.
          </p>
          {status.alreadySubmitted && status.myScore != null && (
            <p className="mt-1 text-xs font-semibold text-game-warm">
              Today&apos;s ranked score: {status.myScore.toLocaleString()}
              {status.myRank ? ` (Rank #${status.myRank})` : ' (Pending review)'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2 sm:shrink-0">
          <GameButton
            onClick={() => onStartDaily({ dayKey, ranked })}
            disabled={status.loading}
            className="flex-1 sm:flex-none"
          >
            {ranked ? 'Daily Run' : 'Practice Daily'}
          </GameButton>
          {onOpenLeaderboard && (
            <GameButton tone="dark" onClick={onOpenLeaderboard} className="flex items-center justify-center gap-1.5">
              <Trophy className="size-4 text-game-warm" />
              <span>Board</span>
            </GameButton>
          )}
        </div>
      </div>
    </section>
  );
}