import { useEffect, useState } from 'react';
import { Clock, Trophy } from 'lucide-react';
import GameButton from '@/components/game/GameButton';
import {
  dailyCharacter,
  dailyCharacterName,
  formatCountdown,
  formatUtcDayKey,
  msUntilNextUtcMidnight,
  previousUtcDayKey,
  utcDayKey
} from '@/game/daily/dailyRules';
import { base44 } from '@/api/base44Client';

export default function DailyLeaderboardScreen({ onBack, onStartDaily }) {
  const [tab, setTab] = useState('today');
  const [now, setNow] = useState(() => new Date());
  const [board, setBoard] = useState({ loading: true, error: '', data: null });

  const todayKey = utcDayKey(now);
  const yesterdayKey = previousUtcDayKey(now);
  const activeKey = tab === 'today' ? todayKey : yesterdayKey;
  const activeChar = dailyCharacter(activeKey);
  const countdown = formatCountdown(msUntilNextUtcMidnight(now));

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    setBoard({ loading: true, error: '', data: null });
    base44.functions
      .invoke('getDailyLeaderboard', { dayKey: activeKey })
      .then(res => {
        if (!alive) return;
        setBoard({ loading: false, error: '', data: res?.data || { entries: [], totalEntries: 0 } });
      })
      .catch(err => {
        if (!alive) return;
        setBoard({ loading: false, error: err?.response?.data?.error || err?.message || 'Could not load leaderboard.', data: null });
      });
    return () => {
      alive = false;
    };
  }, [activeKey]);

  const data = board.data;
  const entries = data?.entries || [];

  return (
    <main className="game-grid min-h-screen px-4 py-6 text-game-ink sm:p-9">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button onClick={onBack} className="min-h-11 font-bold text-game-signal">
            ← Back to profile
          </button>
          <div className="flex items-center gap-1.5 rounded-full bg-game-panel px-3 py-1.5 text-xs font-mono text-game-warm">
            <Clock className="size-3.5" />
            <span>UTC Reset {countdown}</span>
          </div>
        </div>

        <header className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-game-warm">
              <Trophy className="size-4" />
              Daily Run Leaderboard
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold sm:text-4xl">
              {formatUtcDayKey(activeKey)}
            </h1>
            <p className="mt-1 text-xs text-game-muted sm:text-sm">
              Technician: <span className="font-semibold text-game-ink">{activeChar.name}</span> • Top 50 ranked shifts
            </p>
          </div>
          {tab === 'today' && onStartDaily && (
            <GameButton
              onClick={() => onStartDaily({ dayKey: todayKey, ranked: !data?.alreadySubmitted })}
              disabled={board.loading}
            >
              {data?.alreadySubmitted ? 'Practice Today' : 'Play Daily Run'}
            </GameButton>
          )}
        </header>

        <div className="mt-5 flex gap-2">
          {[
            ['today', `Today (${todayKey.slice(4, 6)}/${todayKey.slice(6, 8)})`],
            ['yesterday', `Yesterday (${yesterdayKey.slice(4, 6)}/${yesterdayKey.slice(6, 8)})`]
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`min-h-11 flex-1 rounded-xl border px-3 py-2 text-sm font-bold transition sm:flex-none sm:px-5 ${
                tab === id
                  ? 'border-game-signal bg-game-signal/20 text-game-ink'
                  : 'border-white/10 bg-game-panel text-game-muted hover:text-game-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {data?.myEntry && (
          <div className="mt-4 rounded-xl border border-game-signal/40 bg-game-panel p-3.5 text-xs sm:p-4 sm:text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-game-signal">
                Your {tab === 'today' ? 'Today' : 'Yesterday'} Result
                {data.myRank ? ` • Rank #${data.myRank} of ${data.totalEntries}` : ' • Flagged (unlisted)'}
              </span>
              <span className="font-mono font-bold text-game-warm">
                {Number(data.myEntry.score).toLocaleString()} pts
              </span>
            </div>
            <p className="mt-1 text-game-muted">
              Wave {data.myEntry.waveReached} • {data.myEntry.kills} repairs • {Math.floor(data.myEntry.runDurationSec)}s
            </p>
          </div>
        )}

        <section className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-game-panel">
          {board.loading ? (
            <p className="p-6 text-center text-sm text-game-muted" role="status">
              Loading daily standings…
            </p>
          ) : board.error ? (
            <p className="p-6 text-center text-sm text-game-warm" role="alert">
              {board.error}
            </p>
          ) : entries.length === 0 ? (
            <p className="p-6 text-center text-sm text-game-muted">
              No ranked scores recorded for {formatUtcDayKey(activeKey)} yet.
            </p>
          ) : (
            <ul className="divide-y divide-white/10">
              {entries.map(row => (
                <li
                  key={`${row.rank}-${row.submittedAt}`}
                  className={`flex items-center justify-between gap-2 px-3 py-3 text-xs sm:px-5 sm:text-sm ${
                    row.isMe ? 'bg-game-signal/15' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <span className="w-7 shrink-0 text-right font-mono font-bold text-game-warm">
                      #{row.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-game-ink">
                        {row.displayName} {row.isMe ? '(You)' : ''}
                      </p>
                      <p className="truncate text-[11px] text-game-muted">
                        {dailyCharacterName(row.characterId)} • W{row.waveReached} • {row.kills} repairs • {Math.floor(row.runDurationSec)}s
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono font-black text-game-signal">
                    {Number(row.score).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}