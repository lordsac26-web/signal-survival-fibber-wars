import { itemDeltas } from '@/game/data/stats';

// Explicit stat-delta chips for shop, inventory, and level-up cards:
// emerald "+3 Jacket Protection" upsides, rose "−3% Move Speed" drawbacks.
export default function StatChips({ item }) {
  const deltas = itemDeltas(item);
  if (!deltas.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {deltas.map(d => (
        <span
          key={d.key || d.stat}
          className={`max-w-full break-words rounded-md border px-1.5 py-0.5 text-xs font-black leading-snug tabular-nums ${
            d.positive
              ? 'border-emerald-400/25 bg-emerald-400/15 text-emerald-300'
              : 'border-rose-400/40 bg-rose-500/15 text-rose-300'
          }`}
        >
          {d.text}
        </span>
      ))}
    </div>
  );
}