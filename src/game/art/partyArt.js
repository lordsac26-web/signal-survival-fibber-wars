// Field Kit 0030 — party atlas (912x650, local copy at public/assets/party).
// Rules baked in: nearest-neighbour only, never rotate, integer destinations,
// one preload and one fallback, and no per-frame image work. A missing atlas is
// cosmetic only, so every helper reports failure instead of throwing.

export const PARTY_ATLAS_URL = '/assets/party/atlas-party0.png';

export const PARTY_RECTS = Object.freeze({
  /** Composed 30 Year Veteran ID card (static use only). */
  veteranId: { x: 390, y: 244, w: 384, h: 200 },
  /** Blank ID frame: draw live text inside this instead of the composed card. */
  idFrame: { x: 2, y: 244, w: 384, h: 200 },
  /** Composed final work order (static use only). */
  veteranEnding: { x: 2, y: 2, w: 384, h: 238 },
  /** Blank work order: draw live text inside this. */
  workOrder: { x: 390, y: 2, w: 384, h: 238 },
  /** 8 frames x 64px, horizontal, one-shot. */
  critical: { x: 2, y: 448, w: 512, h: 64 },
  shieldBreak: { x: 2, y: 516, w: 512, h: 64 },
  signal: { x: 2, y: 584, w: 512, h: 64 },
  /** Cosmetic scenery: 64x64, anchor 32,55 (feet). */
  pedestal: { x: 846, y: 2, w: 64, h: 64 },
  pedestalIncident: { x: 778, y: 2, w: 64, h: 64 }
});

export const FX_FRAME_SIZE = 64;
export const FX_FRAME_COUNT = 8;
export const FX_FPS = 24;
export const FX_DURATION_MS = (FX_FRAME_COUNT / FX_FPS) * 1000; // 333ms

let atlas = null;
let pending = null;

// Call once when the party path opens. Resolves null on failure, so the shift
// always starts.
export function loadPartyAtlas() {
  if (atlas) return Promise.resolve(atlas);
  if (pending) return pending;
  if (typeof Image === 'undefined') return Promise.resolve(null);
  pending = new Promise(resolve => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      atlas = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = PARTY_ATLAS_URL;
  });
  return pending;
}

export function getPartyAtlas() {
  return atlas;
}

// Every blit goes through here so smoothing stays off and the destination is
// always an integer pixel. Returns false when the atlas is missing.
export function drawRect(ctx, rect, dx, dy, dw = rect.w, dh = rect.h) {
  if (!atlas) return false;
  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(atlas, rect.x, rect.y, rect.w, rect.h, Math.round(dx), Math.round(dy), dw, dh);
  ctx.imageSmoothingEnabled = prev;
  return true;
}

// One frame from an 8x64px strip. `ageMs` is time since spawn; one-shot only.
export function drawFxFrame(ctx, strip, ageMs, cx, cy, scale = 1) {
  if (!strip || ageMs < 0 || ageMs >= FX_DURATION_MS) return false;
  const frame = Math.min(FX_FRAME_COUNT - 1, Math.floor((ageMs / 1000) * FX_FPS));
  const size = FX_FRAME_SIZE * scale;
  return drawRect(
    ctx,
    { x: strip.x + frame * FX_FRAME_SIZE, y: strip.y, w: FX_FRAME_SIZE, h: FX_FRAME_SIZE },
    cx - size / 2,
    cy - size / 2,
    size,
    size
  );
}

// Cosmetic pedestal scenery. `incident` swaps in the bullet-hole variant.
export function drawPedestal(ctx, x, y, incident) {
  const rect = incident ? PARTY_RECTS.pedestalIncident : PARTY_RECTS.pedestal;
  return drawRect(ctx, rect, x - 32, y - 55, 64, 64);
}