// Fast, deterministic seeded PRNG (mulberry32) with isolated named streams.
// Named streams ensure cosmetic randomness ('fx') can never shift gameplay
// rolls ('spawns', 'encounter', 'enemyAi', 'combat', 'loot', 'shop').

export function hashSeed(input) {
  if (typeof input === 'number' && Number.isFinite(input)) {
    let x = (input >>> 0) || 1;
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
    return ((x ^ (x >>> 16)) >>> 0) || 1;
  }
  const str = String(input ?? '');
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function mulberry32(seed) {
  let a = hashSeed(seed);
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSeededStreams(baseSeed) {
  const root = String(baseSeed ?? 1);
  const cache = new Map();
  return {
    seed: root,
    stream(name) {
      const key = String(name || 'default');
      let fn = cache.get(key);
      if (!fn) {
        fn = mulberry32(`${root}:${key}`);
        cache.set(key, fn);
      }
      return fn;
    },
    fork(name, subKey) {
      return mulberry32(`${root}:${String(name || 'default')}:${String(subKey ?? '')}`);
    }
  };
}

export function createWaveStreams(baseSeed, wave = 1) {
  const streams = createSeededStreams(`${baseSeed}:w${wave}`);
  return {
    spawns: streams.stream('spawns'),
    encounter: streams.stream('encounter'),
    enemyAi: streams.stream('enemyAi'),
    combat: streams.stream('combat'),
    loot: streams.stream('loot'),
    shop: streams.stream('shop'),
    fx: streams.stream('fx'),
    stream: streams.stream,
    fork: streams.fork
  };
}