// DECORATIVE PERIMETER SCENERY (solo + guest, every background).
//
// The same Traffic Barricade art the Traffic Barricade Kit deploys, muted and
// static, standing at the four corners and at spaced intervals along all four
// real world bounds. It is baked ONCE into a world-sized canvas and then
// blitted, so a frame costs one drawImage and allocates nothing. It is pure
// scenery: never inserted into the spatial hash, never collided with, never
// counted against the deployable or enemy caps, and it never touches the RNG,
// spawn director, camera, range or any gameplay value.
//
// Slots are derived from the logical world size only (never the viewport), and
// every tile sits fully inside the world with the sheet's own 4px transparent
// padding left visible, so nothing is clipped at any DPR or window size.
export const PERIMETER_WORLD_W = 1100;
export const PERIMETER_WORLD_H = 800;
export const PERIMETER_TILE_W = 104;
export const PERIMETER_TILE_H = 60;
const INSET = 6;
// Muted against the arena so a deployed barricade still reads as the live one.
const MUTE = 'rgba(12,32,38,.55)';

const spanX = PERIMETER_WORLD_W - PERIMETER_TILE_W - INSET * 2;
const spanY = PERIMETER_WORLD_H - PERIMETER_TILE_H - INSET * 2;
const rowY = i => INSET + Math.round(i * spanX / 4);
const colY = i => INSET + Math.round(i * spanY / 4) - Math.round(PERIMETER_TILE_H / 2);
const PERIMETER_SLOTS = Object.freeze([
  ...Array.from({ length: 5 }, (_, i) => ({ x: rowY(i), y: INSET })),
  ...Array.from({ length: 5 }, (_, i) => ({ x: rowY(i), y: PERIMETER_WORLD_H - PERIMETER_TILE_H - INSET })),
  ...Array.from({ length: 3 }, (_, i) => ({ x: INSET, y: colY(i + 1) })),
  ...Array.from({ length: 3 }, (_, i) => ({ x: PERIMETER_WORLD_W - PERIMETER_TILE_W - INSET, y: colY(i + 1) }))
]);
export { PERIMETER_SLOTS };

const layers = new WeakMap();

// Returns the cached layer for this art object, baking it on first use. A null
// image (art unavailable) returns null and the arena simply has no fence.
export function arenaPerimeterLayer(image) {
  if (!image) return null;
  const cached = layers.get(image);
  if (cached) return cached;
  const tile = document.createElement('canvas');
  tile.width = PERIMETER_TILE_W;
  tile.height = PERIMETER_TILE_H;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;
  tctx.imageSmoothingEnabled = false;
  tctx.drawImage(image, 0, 0, PERIMETER_TILE_W, PERIMETER_TILE_H);
  tctx.globalCompositeOperation = 'source-atop';
  tctx.fillStyle = MUTE;
  tctx.fillRect(0, 0, PERIMETER_TILE_W, PERIMETER_TILE_H);
  const layer = document.createElement('canvas');
  layer.width = PERIMETER_WORLD_W;
  layer.height = PERIMETER_WORLD_H;
  const ctx = layer.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  for (const slot of PERIMETER_SLOTS) ctx.drawImage(tile, slot.x, slot.y);
  layers.set(image, layer);
  return layer;
}