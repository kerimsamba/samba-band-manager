/** Small seeded generator (mulberry32). State lives in the run, so saves replay exactly. */
export interface Rng {
  seed: number;
}
export function random(r: Rng): number {
  r.seed = (r.seed + 0x6d2b79f5) >>> 0;
  let t = r.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const int = (r: Rng, min: number, max: number) => min + Math.floor(random(r) * (max - min + 1));
export const pick = <T>(r: Rng, list: readonly T[]): T => list[Math.floor(random(r) * list.length)];
export function shuffle<T>(r: Rng, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random(r) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
