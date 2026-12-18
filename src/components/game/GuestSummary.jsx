import { useState } from 'react';
import GameButton from '@/components/game/GameButton';
import { formatCompact } from '@/game/data/stats';
import { billingLines, performanceTitle, ticketState, PEDESTAL_LINE, KEEPSAKE, VETERAN_VICTORY } from '@/game/guest/guestWorkOrder';
import { VETERAN_ID } from '@/game/guest/veteranLines';

// Work-order result: real run numbers first, then clearly-fictional paperwork.
export default function GuestSummary({ result, scores, onReplay, onPassNext, onInitials }) {
  const [dismissed, setDismissed] = useState(false);
  const [initials, setInitials] = useState(result?.initials || '');
  if (!result) return null;
  const veteran = result.characterId === VETERAN_ID;
  const showSecret = veteran && result.won && !dismissed;
  const lines = billingLines(result, 2);
  const commit = value => {
    const next = value.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase();
    setInitials(next);
    onInitials?.(next);
  };
  return (
    <main className="game-grid flex min-h-screen items-center justify-center p-4 text-white sm:p-6">
      <section className="w-full max-w-2xl rounded-3xl border-2 border-game-signal/40 bg-slate-950/85 p-5 shadow-2xl sm:p-8">
        <p className="font-black uppercase tracking-[.3em] text-cyan-200">Work order</p>
        <h1 className="mt-1 font-heading text-2xl font-black uppercase sm:text-4xl">
          {result.won ? 'Ticket closed' : 'Ticket reopened'}
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          {ticketState(result)} · {performanceTitle(result)}
        </p>

        {showSecret && (
          <div className="mt-4 rounded-2xl border-2 border-amber-300 bg-amber-300/10 p-4">
            <p className="text-[11px] font-black uppercase tracking-[.25em] text-amber-300">Secret</p>
            <p className="mt-1 font-heading text-xl font-black text-amber-200">{VETERAN_VICTORY[0]}</p>
            <p className="mt-2 text-sm text-amber-100">{VETERAN_VICTORY[1]}</p>
            <p className="mt-1 text-sm font-bold text-amber-200">{VETERAN_VICTORY[2]}</p>
            <button type="button" onClick={() => setDismissed(true)} className="mt-3 min-h-10 rounded-lg border border-amber-300/60 px-3 text-xs font-bold text-amber-200">Dismiss</button>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Wave" value={result.wave} />
          <Stat label="Repairs" value={result.kills} />
          <Stat label="Seconds" value={result.runDurationSec} />
          <Stat label="Score" value={result.score} highlight />
        </div>

        <dl className="mt-4 grid grid-cols-1 gap-1 rounded-xl bg-slate-900/80 p-3 text-sm sm:grid-cols-2">
          <Row label="Technician" value={result.characterName} />
          <Row label="Mode" value={result.quick ? 'Emergency Trouble Ticket' : 'Guest shift'} />
          <Row label="Outcome" value={result.won ? 'Restored' : 'Truck-rolled'} />
          <Row label="Device rank" value={rankOf(result, scores)} />
        </dl>

        <label className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-300">
          Initials (optional)
          <input value={initials} onChange={e => commit(e.target.value)} maxLength={3} placeholder="AAA"
            aria-label="Initials for this device score, up to three letters"
            className="min-h-10 w-24 rounded-lg border border-cyan-300/40 bg-slate-900 px-2 text-center font-black uppercase tracking-[.3em] text-white" />
        </label>

        <div className="mt-4 rounded-xl border border-slate-700 bg-slate-900/60 p-3">
          <p className="text-[11px] font-black uppercase tracking-[.2em] text-slate-400">Paperwork (flavour only, not a real charge)</p>
          {lines.map(line => <p key={line} className="mt-1 text-xs text-slate-300">{line}</p>)}
          <p className="mt-1 text-xs text-slate-300">{PEDESTAL_LINE}</p>
          {veteran && <p className="mt-2 text-xs font-bold text-amber-200">Keepsake: {KEEPSAKE.name} — {KEEPSAKE.text}</p>}
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <GameButton className="flex-1" onClick={onReplay}>Replay this ticket</GameButton>
          <GameButton tone="dark" className="flex-1" onClick={onPassNext}>Pass to next tech</GameButton>
        </div>
      </section>
    </main>
  );
}

function rankOf(result, scores) {
  if (!scores?.length) return '—';
  const index = scores.findIndex(s => s.at === result.at);
  return index >= 0 ? `#${index + 1} of ${scores.length}` : 'logged';
}

function Stat({ label, value, highlight }) {
  const text = formatCompact(value);
  return (
    <div className="min-w-0 rounded-xl bg-slate-900 p-2.5 text-center">
      <div className={`overflow-hidden text-ellipsis whitespace-nowrap font-black tabular-nums ${highlight ? 'text-amber-300' : 'text-white'} ${text.length > 5 ? 'text-base' : 'text-xl'}`}>{text}</div>
      <div className="truncate text-[10px] font-black uppercase text-slate-400">{label}</div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-slate-400">{label}</dt>
      <dd className="min-w-0 truncate font-bold">{value}</dd>
    </div>
  );
}