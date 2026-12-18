import { useState } from 'react';
import CharacterPortrait from '@/components/game/CharacterPortrait';
import GameButton from '@/components/game/GameButton';
import { STAT_INFO, charStatText } from '@/game/data/stats';
import { techIdCard } from '@/game/guest/guestRoster';
import { VETERAN_ID } from '@/game/guest/veteranLines';
import PartyIdCard from '@/components/game/PartyIdCard';

// Employee ID card for the guest roster: animated idle portrait, department,
// quote, three headline stat bars with the exact value beside each bar, an
// expandable full stat list, and a small signature demo. Presentation only.
export default function GuestTechCard({ character, onStart, reducedMotion = false }) {
  const [demo, setDemo] = useState(false);
  const card = techIdCard(character);
  return (
    <article className="flex flex-col rounded-2xl border-2 border-game-signal/30 bg-game-panel p-4 transition-transform duration-200 motion-safe:hover:-translate-y-0.5">
      {character.id === VETERAN_ID ? (
        <PartyIdCard />
      ) : (
        <>
          <div className="flex items-center gap-3">
            <CharacterPortrait character={character} />
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[.2em] text-game-warm">Employee ID</p>
              <h3 className="font-heading text-lg font-bold leading-tight">{character.name}</h3>
              <p className="truncate text-xs text-game-muted">{card.department}</p>
            </div>
          </div>
          <p className="mt-2 text-sm italic leading-snug text-game-signal">“{card.quote}”</p>
        </>
      )}

      <div className="mt-3 space-y-1.5">
        {card.bars.map(bar => (
          <div key={bar.stat}>
            <div className="flex items-baseline justify-between gap-2 text-[11px] font-bold text-game-muted">
              <span className="truncate">{bar.label}</span>
              <span className="shrink-0 tabular-nums text-game-ink">{bar.exact}</span>
            </div>
            <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-game-bg" role="img" aria-label={`${bar.label}: ${bar.exact}`}>
              <div className="h-full rounded-full bg-game-signal" style={{ width: `${Math.round(bar.ratio * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>

      <details className="mt-3">
        <summary className="min-h-9 cursor-pointer text-xs font-bold text-game-signal">Exact values</summary>
        <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
          {Object.entries(character.stats).map(([key, value]) => (
            <div key={key} className="min-w-0">
              <dt className="truncate text-game-muted">{STAT_INFO[key]?.label || key}</dt>
              <dd className="font-bold tabular-nums">{charStatText(key, value)}</dd>
            </div>
          ))}
        </dl>
      </details>

      <div className="mt-3 rounded-lg bg-game-bg p-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-xs font-bold text-game-warm">{card.signature.name} • {card.signature.cooldown}s</p>
          <button type="button" onClick={() => setDemo(v => !v)} aria-pressed={demo}
            className="min-h-9 shrink-0 rounded-lg border border-game-signal/40 px-2 text-[11px] font-bold text-game-signal">
            {demo ? 'Stop' : 'Demo'}
          </button>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-game-panel">
          <div className={`h-full rounded-full bg-game-warm ${demo && !reducedMotion ? 'motion-safe:animate-pulse' : ''}`} style={{ width: demo ? '100%' : '0%', transition: 'width .6s linear' }} />
        </div>
        <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-game-muted">{card.signature.desc}</p>
      </div>

      <GameButton className="mt-3 w-full" onClick={() => onStart(character.id, false)}>Clock in as temp</GameButton>
    </article>
  );
}