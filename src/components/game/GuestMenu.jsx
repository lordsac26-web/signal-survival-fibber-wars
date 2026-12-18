import { useState } from 'react';
import { Link } from 'react-router-dom';
import SiteNav from '@/components/game/SiteNav';
import GameButton from '@/components/game/GameButton';
import GuestTechCard from '@/components/game/GuestTechCard';
import { CHARACTERS } from '@/game/data/characters';
import { QUICK_WAVES } from '@/game/guest/guestRules';
import { getAudio, setAudio } from '@/game/audio';

// Signed-out landing for the party: Temporary Contractor path plus the
// Emergency Trouble Ticket quick run. Everything here is device-local.
export default function GuestMenu({ prefs, onPrefs, scores, onStart, onStartQuick, reducedMotion }) {
  const [initials, setInitials] = useState(prefs?.initials || '');
  // Local mute for the guest path: the same device-local audio settings the
  // break-room page writes, reachable without leaving the party menu.
  const [audio, setAudioState] = useState(getAudio);
  const toggleMute = () => {
    const next = { ...audio, muted: !audio.muted };
    setAudioState(next);
    setAudio(next);
  };
  // The party ticket defaults to the 30 Year Veteran; the select still offers
  // all eight technicians.
  const [tech, setTech] = useState(prefs?.lastTech || (CHARACTERS.some(c => c.id === 'veteran') ? 'veteran' : CHARACTERS[0].id));
  // Pride of place for the 30 Year Veteran without locking anyone else out:
  // he leads the roster, the other seven follow in their normal order.
  const roster = CHARACTERS.some(c => c.id === 'veteran')
    ? [CHARACTERS.find(c => c.id === 'veteran'), ...CHARACTERS.filter(c => c.id !== 'veteran')]
    : CHARACTERS;
  const commitInitials = value => {
    const next = value.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase();
    setInitials(next);
    onPrefs({ ...prefs, initials: next });
  };
  return (
    <main className="game-grid min-h-screen pb-12 text-game-ink">
      <SiteNav />
      <section className="mx-auto max-w-6xl px-5 pt-5">
        <p className="font-bold uppercase tracking-widest text-game-warm">Temporary Contractor • no sign-in</p>
        <h1 className="mt-1 font-heading text-3xl font-bold sm:text-4xl">Borrow a jacket. Grab a van.</h1>
        <p className="mt-2 max-w-2xl text-sm text-game-muted">
          Guest shifts run in memory only: no account, no cloud scores, no career unlocks, no checkpoints. Close the tab and the shift is gone — device scores stay.
        </p>

        <div className="mt-4 rounded-2xl border-2 border-game-warm/60 bg-game-panel p-4 sm:p-5">
          <p className="text-[11px] font-black uppercase tracking-[.2em] text-game-warm">Emergency Trouble Ticket</p>
          <h2 className="mt-1 font-heading text-2xl font-bold sm:text-3xl">Dispatch said it would only take five minutes.</h2>
          <p className="mt-2 text-sm text-game-muted">
            {QUICK_WAVES} waves, roughly 4–6 minutes. Fast levels, short shop breaks you can skip, and a squirrel with opinions on wave {QUICK_WAVES}. Win by putting the boss down; lose by getting truck-rolled.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-stretch">
            <label className="flex min-h-12 items-center gap-2 rounded-xl border border-game-warm/40 bg-game-bg px-3">
              <span className="text-xs font-bold uppercase tracking-wide text-game-muted">Tech</span>
              <select value={tech} onChange={e => { setTech(e.target.value); onPrefs({ ...prefs, lastTech: e.target.value }); }}
                aria-label="Technician for the emergency ticket"
                className="min-h-9 flex-1 bg-transparent text-sm font-bold text-game-ink outline-none">
                {CHARACTERS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <GameButton tone="warm" className="w-full sm:w-auto" onClick={() => onStartQuick(tech)}>Start the trouble ticket</GameButton>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="rounded-xl border border-game-signal/25 bg-game-bg p-3">
            <span className="block text-xs font-bold uppercase tracking-wide text-game-muted">Initials for device scores (optional)</span>
            <input value={initials} onChange={e => commitInitials(e.target.value)} placeholder="AAA" maxLength={3}
              aria-label="Initials for device scores, up to three letters"
              className="mt-1 min-h-11 w-28 rounded-lg border border-game-signal/30 bg-game-panel px-3 text-center font-black uppercase tracking-[.3em] text-game-ink" />
          </label>
          <div className="rounded-xl border border-game-signal/25 bg-game-bg p-3">
            <label className="flex min-h-11 items-center justify-between gap-3">
              <span className="text-xs font-bold uppercase tracking-wide text-game-muted">Reduced motion</span>
              <input type="checkbox" checked={Boolean(prefs?.reducedMotion)} onChange={e => onPrefs({ ...prefs, reducedMotion: e.target.checked })}
                className="size-6 accent-cyan-400" />
            </label>
            <label className="flex min-h-11 items-center justify-between gap-3 border-t border-game-signal/15 pt-2">
              <span className="text-xs font-bold uppercase tracking-wide text-game-muted">Sound (this device)</span>
              <input type="checkbox" checked={!audio.muted} onChange={toggleMute} aria-label="Sound on this device"
                className="size-6 accent-cyan-400" />
            </label>
            <label className="flex min-h-11 items-center justify-between gap-3 border-t border-game-signal/15 pt-2">
              <span className="text-xs font-bold uppercase tracking-wide text-game-muted">Guest experiments (off by default)</span>
              <input type="checkbox" checked={Boolean(prefs?.experiments?.workOrders)} onChange={e => onPrefs({ ...prefs, experiments: { ...(prefs?.experiments || {}), workOrders: e.target.checked } })}
                className="size-6 accent-cyan-400" />
            </label>
            <p className="mt-1 text-[11px] leading-snug text-game-muted">Randomized work orders with an optional bonus reroll. Isolated to guest runs and never part of a saved score.</p>
          </div>
        </div>

        <h2 className="mt-6 font-heading text-xl font-bold">All eight technicians, no paperwork</h2>
        <p className="mt-1 text-sm text-game-muted">Every guest run is issued a legal starting kit automatically, so it starts in one tap.</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {roster.map(c => (
            <GuestTechCard key={c.id} character={c} reducedMotion={reducedMotion} onStart={(id) => onStart(id, false)} />
          ))}
        </div>

        <div className="mt-7 grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-game-signal/25 bg-game-panel p-4">
            <h2 className="font-heading text-lg font-bold">Device top scores</h2>
            {!scores?.length ? (
              <p className="mt-2 text-sm text-game-muted">No tickets closed on this device yet. Your initials are optional.</p>
            ) : (
              <ol className="mt-2 space-y-1 text-sm">
                {scores.slice(0, 5).map((s, i) => (
                  <li key={`${s.at}-${i}`} className="flex items-baseline justify-between gap-2 border-b border-game-signal/10 pb-1">
                    <span className="min-w-0 truncate"><b className="tabular-nums">{s.initials}</b> · {s.characterName}{s.quick ? ' · ticket' : ''}</span>
                    <span className="shrink-0 tabular-nums text-game-warm">{s.score}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-2 text-[11px] text-game-muted">Device-only. Never sent anywhere, never mixed with the Daily leaderboard.</p>
          </div>
          <div className="rounded-2xl border border-game-signal/25 bg-game-panel p-4">
            <h2 className="font-heading text-lg font-bold">How a shift works</h2>
            <ul className="mt-2 space-y-1 text-sm text-game-muted">
              <li><b className="text-game-ink">Move:</b> WASD / arrow keys, or the on-screen joystick on a phone.</li>
              <li><b className="text-game-ink">Fire:</b> automatic — tools pick their own targets.</li>
              <li><b className="text-game-ink">Signature:</b> E on a keyboard, or tap the special button.</li>
              <li><b className="text-game-ink">Deploy:</b> Q places a structure, C cycles them (buttons on touch).</li>
              <li><b className="text-game-ink">Stats:</b> Tab / Esc, or the clipboard button.</li>
            </ul>
            <p className="mt-3 text-xs text-game-muted">Van detail: the passenger mirror is held on with a work order.</p>
            <Link to="/field-guide" className="mt-3 inline-flex min-h-11 items-center font-bold text-game-signal">Read the Field Guide →</Link>
          </div>
        </div>
      </section>
    </main>
  );
}