// Non-blocking Dispatch radio caption. Sits at the very top edge of the play
// area, pointer-events off, small and semi-transparent so it can never hide a
// hazard or steal a tap. Announced politely for screen readers.
export default function DispatchRadio({ cue, fixed = false }) {
  if (!cue) return null;
  const veteran = cue.tone === 'veteran';
  return (
    <div aria-live="polite" className={`pointer-events-none ${fixed ? 'fixed' : 'absolute'} inset-x-0 top-1 z-30 flex justify-center px-3`}>
      <p className={`max-w-md rounded-lg border px-3 py-1.5 text-center text-[11px] font-bold leading-snug shadow-lg sm:text-xs ${veteran ? 'border-amber-300/50 bg-slate-950/85 text-amber-100' : 'border-cyan-300/40 bg-slate-950/80 text-cyan-100'}`}>
        <span className={`mr-1.5 uppercase tracking-widest ${veteran ? 'text-amber-300/80' : 'text-cyan-300/80'}`}>{veteran ? 'Veteran' : 'Dispatch'}</span>
        {cue.text}
      </p>
    </div>
  );
}