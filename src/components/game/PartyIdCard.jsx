import { useEffect, useRef, useState } from 'react';
import { PARTY_RECTS, drawRect, loadPartyAtlas } from '@/game/art/partyArt';

// Blank ID frame from the party atlas with live text painted inside it. The
// same fields are repeated as real text for screen readers, because canvas
// pixels are not readable. If the atlas is missing the card degrades to plain
// text instead of an empty box. Static art: no game state, no simulation.
const ID_CARD_TEXT = {
  headerLeft: { x: 17, y: 16 },
  headerRight: { x: 287, y: 18 },
  name: { x: 131, y: 58 },
  role: { x: 132, y: 90 },
  quote: { x: 132, y: 116 },
  footer: { x: 132, y: 158 }
};

export default function PartyIdCard({
  name = '30 YEAR VETERAN',
  role = 'SENIOR TECHNICIAN',
  quote = '“I’m on it”',
  footer = 'E / KNOWLEDGE DUMP',
  className = ''
}) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const w = PARTY_RECTS.idFrame.w;
  const h = PARTY_RECTS.idFrame.h;

  useEffect(() => {
    let cancelled = false;
    loadPartyAtlas().then(img => {
      if (cancelled || !img || !ref.current) return;
      const ctx = ref.current.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      drawRect(ctx, PARTY_RECTS.idFrame, 0, 0);
      ctx.textBaseline = 'top';
      ctx.font = '700 16px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillStyle = '#081322';
      ctx.fillText('MHF / FIELD OPERATIONS', ID_CARD_TEXT.headerLeft.x, ID_CARD_TEXT.headerLeft.y);
      ctx.font = '700 15px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillText('ID 0030', ID_CARD_TEXT.headerRight.x, ID_CARD_TEXT.headerRight.y);
      ctx.font = '700 23px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillStyle = '#11263b';
      ctx.fillText(name, ID_CARD_TEXT.name.x, ID_CARD_TEXT.name.y);
      ctx.font = '700 14px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillStyle = '#62f5d6';
      ctx.fillText(role, ID_CARD_TEXT.role.x, ID_CARD_TEXT.role.y);
      ctx.font = '700 18px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillStyle = '#ffc244';
      ctx.fillText(quote, ID_CARD_TEXT.quote.x, ID_CARD_TEXT.quote.y);
      ctx.font = '700 15px "DejaVu Sans Mono", ui-monospace, monospace';
      ctx.fillStyle = '#efffff';
      ctx.fillText(footer, ID_CARD_TEXT.footer.x, ID_CARD_TEXT.footer.y);
      setReady(true);
    });
    return () => { cancelled = true; };
  }, [name, role, quote, footer, w, h]);

  return (
    <div className={className}>
      <canvas
        ref={ref}
        width={w}
        height={h}
        role="img"
        aria-label={`Veteran ID card. ${name}. ${role}. ${quote}. ${footer}.`}
        className={ready ? 'block h-auto w-full rounded-lg' : 'hidden'}
        style={{ imageRendering: 'pixelated' }}
      />
      {ready ? (
        <p className="sr-only">{`Veteran ID card. ${name}. ${role}. ${quote}. ${footer}.`}</p>
      ) : (
        <div className="rounded-lg border border-game-signal/30 bg-game-bg p-3">
          <p className="text-[10px] font-black uppercase tracking-[.2em] text-game-warm">MHF / Field operations · ID 0030</p>
          <p className="mt-1 font-heading text-base font-bold leading-tight">{name}</p>
          <p className="text-xs font-bold text-game-signal">{role}</p>
          <p className="mt-1 text-xs italic text-game-warm">{quote}</p>
          <p className="mt-1 text-[11px] text-game-muted">{footer}</p>
        </div>
      )}
    </div>
  );
}