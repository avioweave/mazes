// Deterministic seeded RNG — same shape as avioweave/caverns' rng.js (mulberry32 +
// a stable string hash), kept local to this repo per the family convention that
// each library owns its own seedFromLocation() until/unless a shared primitive lands.

/** Hash a string or number into a 32-bit unsigned integer, stably across runs. */
export function hashSeed(value) {
  const str = String(value);
  let h = 2166136261 >>> 0; // FNV-1a basis
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Combine a base seed with a salt (feature name, index, etc.) into a new seed. */
export function mixSeed(seed, salt) {
  return hashSeed(`${seed}:${salt}`);
}

/** mulberry32 PRNG — deterministic, good enough for placement/jitter use. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic seed derived from quantized world coordinates. */
export function seedFromLocation(coords, salt = '') {
  const qx = Math.round((coords.x ?? 0) * 100);
  const qy = Math.round((coords.y ?? 0) * 100);
  const qz = Math.round((coords.z ?? 0) * 100);
  return hashSeed(`${qx},${qy},${qz}:${salt}`);
}

/** Random float in [min, max). */
export function randRange(rand, min, max) {
  return min + rand() * (max - min);
}

/** Random pick from an array. */
export function randPick(rand, arr) {
  return arr[Math.floor(rand() * arr.length) % arr.length];
}

/** Seed any string/number into a mulberry32 generator in one call. */
export function rngFromSeed(seed) {
  return mulberry32(typeof seed === 'number' ? seed >>> 0 : hashSeed(seed));
}
