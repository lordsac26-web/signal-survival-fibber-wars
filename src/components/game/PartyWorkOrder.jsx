import { useEffect, useRef, useState } from 'react';
import { PARTY_RECTS, drawRect, loadPartyAtlas } from '@/game/art/partyArt';

// Blank work order from the party atlas with live text painted inside it, plus
// the same text as real text for screen readers. Shown only for a Veteran win,
// so it can never claim a service restoration that did not happen. If the atlas
// is missing the order degrades to plain text instead of an empty sheet.
const WORK_ORDER_TEXT = {
  headerLeft: { x: 24, y: 23 },
  headerRight: { x: 278, y: 25 },
  title: { x: 24, y: 70 },
  body: { x: 25, y: 108, lineHeight: 22 },
  footer: { x: 24, y: 199 }
};

export const WORK_ORDER = Object.freeze({
  ticket: 'MHF / TICKET 0030',
  status: 'CLOSED',
  title: 'A JOB WELL DONE',
  lines: ['Service restored.', 'Tools accounted for.', 'No outstanding tickets.'],
  footer: 'For once, Dispatch has nothing else for you.'
});

export default function PartyWorkOrder({ className = '', data = WORK_ORDER }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const w = PARTY_RECTS.workOrder.w;
  const h = PARTY_RECTS.workOrder.h;
  const { ticket, status, title, lines, footer } = data;

  useEffect(() => {
    let cancelled = false;
    loadPartyAtlas().then(img => {
      if (cancelled || !img || !ref.current) return;
      const ctx = ref.current.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      drawRect(ctx, PARTY_RECTS.workOrder, 0, 0);
      ctx.textBaseline = 'top';
      ctx.font = '700 19px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillStyle = '#081322';
      ctx.fillText(ticket, WORK_ORDER_TEXT.headerLeft.x, WORK_ORDER_TEXT.headerLeft.y);
      ctx.font = '700 17px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillStyle = '#cb5733';
      ctx.fillText(status, WORK_ORDER_TEXT.headerRight.x, WORK_ORDER_TEXT.headerRight.y);
      ctx.font = '700 25px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillStyle = '#11263b';
      ctx.fillText(title, WORK_ORDER_TEXT.title.x, WORK_ORDER_TEXT.title.y);
      ctx.font = '700 15px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillStyle = '#081322';
      lines.forEach((line, i) => {
        ctx.fillText(line, WORK_ORDER_TEXT.body.x, WORK_ORDER_TEXT.body.y + i * WORK_ORDER_TEXT.body.lineHeight);
      });
      ctx.font = '700 12px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillText(footer, WORK_ORDER_TEXT.footer.x, WORK_ORDER_TEXT.footer.y);
      setReady(true);
    });
    return () => { cancelled = true; };
  }, [ticket, status, title, lines, footer, w, h]);

  // EXPLICIT LOCAL DOWNLOAD ONLY: the order is painted on this device's canvas,
  // so sharing is a user-initiated PNG save. Nothing is uploaded and no remote
  // image service is involved; the file only exists if they choose to save it.
  const download = () => {
    const canvas = ref.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = 'fibber-wars-work-order-0030.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className={className}>
      <canvas
        ref={ref}
        width={w}
        height={h}
        role="img"
        aria-label={`Work order ${ticket}. ${status}. ${title}. ${lines.join(' ')} ${footer}`}
        className={ready ? 'block h-auto w-full rounded-lg' : 'hidden'}
        style={{ imageRendering: 'pixelated' }}
      />
      {ready && (
        <button type="button" onClick={download}
          className="mt-2 min-h-10 w-full rounded-lg border border-amber-300/60 px-3 text-xs font-bold text-amber-200">
          Download this ticket
        </button>
      )}
      {ready ? (
        <p className="sr-only">{`Work order ${ticket}. ${status}. ${title}. ${lines.join(' ')} ${footer}`}</p>
      ) : (
        <div className="rounded-lg border border-amber-300/50 bg-slate-950/60 p-3 text-left">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-[11px] font-black tracking-wide text-amber-100">{ticket}</p>
            <p className="text-[11px] font-black tracking-wide text-amber-400">{status}</p>
          </div>
          <p className="mt-1 font-heading text-lg font-black text-amber-200">{title}</p>
          {lines.map(line => <p key={line} className="mt-0.5 text-xs text-amber-100">{line}</p>)}
          <p className="mt-2 text-[11px] font-bold text-amber-300">{footer}</p>
        </div>
      )}
    </div>
  );
}