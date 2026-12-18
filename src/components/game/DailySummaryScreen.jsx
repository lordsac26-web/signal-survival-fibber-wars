import { useEffect, useRef, useState } from 'react';
import { Clock, ShieldAlert, Skull, Trophy, Waves } from 'lucide-react';
import GameButton from '@/components/game/GameButton';
import { computeDailyScore, formatUtcDayKey } from '@/game/daily/dailyRules';
import { base44 } from '@/api/base44Client';

export default function DailySummaryScreen({ run, onMenu, onPractice, onOpenLeaderboard }) {
  const submittedRef = useRef(false);
  const durationSec = Math.max(0, Math.round(run.runDurationSec || 0));
  const localScore = computeDailyScore({
    waveReached: run.wave,
    kills: run.kills,
    runDurationSec: durationSec
  });

  const [state, setState] = useState({
    loading: true,
    submitted: false,
    duplicate: false,
    flagged: false,
    error: '',
    score: localScore,
    myRank: null,
    totalEntries: 0,
    top10: []
  });

  useEffect(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    let alive = true;

    async function runFlow() {
      let submitted = false;
      let duplicate = false;
      let flagged = false;
      let serverScore = localScore;
      let error = '';

      if (run.dailyRanked) {
        try {
          const res = await base44.functions.invoke('submitDailyScore', {
            dayKey: run.dailyDayKey,
            characterId: run.character.id,
            waveReached: run.wave,
            kills: run.kills,
            runDurationSec: durationSec,
            runToken: run.dailyRunToken
          });
          const payload = res?.data || {};
          submitted = Boolean(payload.ok);
          flagged = Boolean(payload.flagged);
          if (typeof payload.entry?.score === 'number') serverScore = payload.entry.score;
        } catch (err) {
          const status = err?.response?.status;
          const payload = err?.response?.data || {};
          if (status === 409 || payload.duplicate) {
            duplicate = true;
          } else {
            error = payload.error || err?.message || 'Could not submit ranked score.';
          }
        }
      }

      try {
        const boardRes = await base44.functions.invoke('getDailyLeaderboard', {
          dayKey: run.dailyDayKey
        });
        const board = boardRes?.data || {};
        if (!alive) return;
        setState({
          loading: false,
          submitted,
          duplicate,
          flagged,
          error,
          score: serverScore,
          myRank: board.myRank ?? null,
          totalEntries: board.totalEntries || 0,
          top10: (board.entries || []).slice(0, 10)
        });
      } catch (err) {
        if (!alive) return;
        setState(s => ({
          ...s,
          loading: false,
          submitted,
          duplicate,
          flagged,
          error: error || err?.message || 'Could not load standings.',
          score: serverScore
        }));
      }
    }

    runFlow();
    return () => {
      alive = false;
    };
  }, [run.dailyDayKey, run.dailyRanked, run.character.id, run.wave, run.kills, durationSec, localScore]);

  return (
    <main className="game-grid flex min-h-screen items-center justify-center px-4 py-6 text-white sm:p-8">
      <section className="w-full max-w-2xl rounded-3xl border-2 border-game-signal/35 bg-slate-950/85 p-5 shadow-2xl sm:p-8">
        <div className="text-center">
          <p className="text-xs font-black uppercase tracking-[.25em] text-game-signal">
            Daily Run • {formatUtcDayKey(run.dailyDayKey)}
          </p>
          <h1 className="mt-1 font-heading text-2xl font-black uppercase sm:text-4xl">
            {run.dailyRanked ? 'Ranked Shift Complete' : 'Unranked Practice Complete'}
          </h1>
          <p className="mt-1 text-xs text-slate-300 sm:text-sm">
            {run.character.name} • No career unlocks or profile changes are recorded in Daily mode.
          </p>
        </div>

        <div className="mt-5 rounded-2xl border border-game-signal/30 bg-slate-900/90 p-4 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Daily Score</p>
          <p className="mt-1 font-mono text-3xl font-black text-game-warm sm:text-4xl">
            {state.score.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-300">
            {state.loading
              ? 'Syncing daily standings…'
              : !run.dailyRanked
              ? 'Practice attempt — not submitted to the daily board.'
              : state.duplicate
              ? 'Your earlier ranked attempt for today remains on the board.'
              : state.flagged
              ? 'Submitted, but flagged by sanity checks and excluded from public standings.'
              : state.myRank
              ? `Ranked #${state.myRank} of ${state.totalEntries} today`
              : state.error || 'Score recorded.'}
          </p>
        </div>

        {state.error && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-200" role="alert">
            <ShieldAlert className="size-4 shrink-0" />
            <span>{state.error}</span>
          </div>
        )}

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-900 p-3">
            <Waves className="mx-auto mb-1 size-4 text-cyan-300" />
            <div className="font-mono text-xl font-black">{run.wave}</div>
            <div className="text-[11px] font-bold uppercase text-slate-400">Wave</div>
          </div>
          <div className="rounded-xl bg-slate-900 p-3">
            <Skull className="mx-auto mb-1 size-4 text-cyan-300" />
            <div className="font-mono text-xl font-black">{run.kills}</div>
            <div className="text-[11px] font-bold uppercase text-slate-400">Repairs</div>
          </div>
          <div className="rounded-xl bg-slate-900 p-3">
            <Clock className="mx-auto mb-1 size-4 text-cyan-300" />
            <div className="font-mono text-xl font-black">{durationSec}s</div>
            <div className="text-[11px] font-bold uppercase text-slate-400">Survived</div>
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 font-heading text-sm font-bold uppercase tracking-wider text-game-warm">
              <Trophy className="size-4" />
              Today&apos;s Top 10
            </h2>
            <button onClick={onOpenLeaderboard} className="text-xs font-bold text-game-signal underline">
              Full board
            </button>
          </div>
          <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-900/80">
            {state.loading ? (
              <p className="p-4 text-center text-xs text-slate-400">Loading top 10…</p>
            ) : state.top10.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-400">No ranked entries yet today.</p>
            ) : (
              <ul className="divide-y divide-white/10">
                {state.top10.map(row => (
                  <li
                    key={`${row.rank}-${row.submittedAt}`}
                    className={`flex items-center justify-between gap-2 px-3 py-2 text-xs ${
                      row.isMe ? 'bg-game-signal/15 font-bold' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-6 shrink-0 text-right font-mono font-bold text-game-warm">
                        #{row.rank}
                      </span>
                      <span className="truncate">{row.displayName}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 font-mono">
                      <span className="text-slate-400">W{row.waveReached}</span>
                      <span className="font-bold text-game-signal">{Number(row.score).toLocaleString()}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <GameButton tone="dark" onClick={onMenu} className="flex-1">
            Break Room
          </GameButton>
          <GameButton onClick={() => onPractice({ dayKey: run.dailyDayKey, ranked: false })} className="flex-1">
            Practice Again
          </GameButton>
        </div>
      </section>
    </main>
  );
}