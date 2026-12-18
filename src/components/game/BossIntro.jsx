import EnemyPortrait from '@/components/game/EnemyPortrait';

// Short, non-blocking boss introduction: portrait + cue at the top of the play
// area for a couple of seconds. No sound is triggered here, so a muted session
// stays silent; reduced motion drops the pulse and keeps the text static.
export default function BossIntro({ intro, reducedMotion = false }) {
  if (!intro) return null;
  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-x-0 top-10 z-20 flex justify-center px-4">
      <div className={`flex max-w-sm items-center gap-3 rounded-xl border-2 bg-slate-950/90 p-2.5 pr-4 shadow-xl ${reducedMotion ? 'border-amber-300/60' : 'border-amber-300/60 motion-safe:animate-pulse'}`}>
        <EnemyPortrait id={intro.id} name={intro.name} />
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[.2em] text-amber-300">Boss inbound</p>
          <p className="text-sm font-bold leading-snug text-white">{intro.cue}</p>
        </div>
      </div>
    </div>
  );
}