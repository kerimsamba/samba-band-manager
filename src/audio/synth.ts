/**
 * Stand-in samba, rendered sample by sample into 8-bar loops. It exists so the
 * game has something to play until real recordings are added (see src/music).
 * No browser APIs here, so it can run in a worker, in Node or in a test.
 */
import { PATTERNS, stepTime } from "./patterns";
import { random, type Rng } from "../game/rng";

export const RATE = 44100;
export const BARS = 8;
export const BPM = [98, 102, 106, 110, 114, 118] as const;
export interface Rendered {
  left: Float32Array;
  right: Float32Array;
  bpm: number;
}
type Voice = Float32Array;
const TAU = Math.PI * 2;
const seconds = (s: number) => new Float32Array(Math.round(s * RATE));

/** A struck skin: a few inharmonic modes that drop in pitch, plus stick noise. */
function skin(
  r: Rng,
  o: { f: number; bend: number; decay: number; modes: [number, number, number][]; click: number; clickDecay: number; clickTone: number },
): Voice {
  const out = seconds(Math.min(1.4, o.decay * 5));
  let low = 0;
  const phase = o.modes.map(() => 0);
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const f = o.f * (1 + o.bend * Math.exp(-t * 38));
    let v = 0;
    o.modes.forEach(([ratio, level, decay], m) => {
      phase[m] += (TAU * f * ratio) / RATE;
      v += Math.sin(phase[m]) * level * Math.exp(-t / (o.decay * decay));
    });
    const white = random(r) * 2 - 1;
    low += o.clickTone * (white - low);
    v += low * o.click * Math.exp(-t / o.clickDecay);
    out[i] = v * Math.min(1, i / 24);
  }
  return out;
}
/** Filtered noise with an envelope: snares, jingles, claps. */
function hiss(r: Rng, length: number, decay: number, high: number, low: number, attack = 0.001): Voice {
  const out = seconds(length);
  let hp = 0;
  let last = 0;
  let lp = 0;
  const a = Math.exp((-TAU * high) / RATE);
  const b = 1 - Math.exp((-TAU * low) / RATE);
  for (let i = 0; i < out.length; i++) {
    const white = random(r) * 2 - 1;
    hp = a * (hp + white - last);
    last = white;
    lp += b * (hp - lp);
    const t = i / RATE;
    out[i] = lp * Math.min(1, t / attack) * Math.exp(-Math.max(0, t - attack) / decay);
  }
  return out;
}
const mixVoices = (...parts: [Voice, number][]): Voice => {
  const out = new Float32Array(Math.max(...parts.map(([v]) => v.length)));
  for (const [v, g] of parts) for (let i = 0; i < v.length; i++) out[i] += v[i] * g;
  return out;
};
function bell(f: number, decay: number): Voice {
  const out = seconds(decay * 5);
  const partials: [number, number, number][] = [
    [1, 0.7, 1],
    [1.504, 0.34, 0.7],
    [2.43, 0.4, 0.5],
    [3.87, 0.2, 0.28],
    [5.3, 0.12, 0.16],
  ];
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    for (const [ratio, level, d] of partials) out[i] += Math.sin(TAU * f * ratio * t) * level * Math.exp(-t / (decay * d));
    out[i] *= Math.min(1, i / 12);
  }
  return out;
}
function cuica(from: number, to: number, length: number): Voice {
  const out = seconds(length);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / out.length;
    phase += (TAU * (from + (to - from) * Math.sqrt(t))) / RATE;
    const rub = 0.65 + 0.35 * Math.sin((TAU * 58 * i) / RATE);
    out[i] =
      (Math.sin(phase) + 0.42 * Math.sin(phase * 2) + 0.2 * Math.sin(phase * 3)) * rub * Math.sin(Math.PI * Math.min(1, t * 1.02)) * 0.6;
  }
  return out;
}

function kit(r: Rng) {
  const surdo = (f: number, decay: number) =>
    skin(r, {
      f,
      bend: 0.32,
      decay,
      modes: [
        [1, 0.95, 1],
        [1.59, 0.3, 0.45],
        [2.14, 0.16, 0.28],
      ],
      click: 0.7,
      clickDecay: 0.012,
      clickTone: 0.12,
    });
  const caixa = (hard: boolean) =>
    mixVoices(
      [
        skin(r, {
          f: 205,
          bend: 0.12,
          decay: 0.045,
          modes: [
            [1, 0.6, 1],
            [1.8, 0.3, 0.7],
          ],
          click: 0.6,
          clickDecay: 0.004,
          clickTone: 0.6,
        }),
        hard ? 0.7 : 0.35,
      ],
      [hiss(r, 0.3, hard ? 0.075 : 0.045, 1700, 9500), hard ? 0.95 : 0.6],
    );
  const repinique = (f: number) =>
    skin(r, {
      f,
      bend: 0.1,
      decay: 0.085,
      modes: [
        [1, 0.7, 1],
        [1.6, 0.4, 0.7],
        [2.3, 0.3, 0.5],
        [3.4, 0.16, 0.3],
      ],
      click: 0.9,
      clickDecay: 0.005,
      clickTone: 0.7,
    });
  const tamborim = (f: number) =>
    skin(r, {
      f,
      bend: 0.06,
      decay: 0.032,
      modes: [
        [1, 0.7, 1],
        [1.7, 0.45, 0.8],
        [2.6, 0.3, 0.6],
      ],
      click: 1.1,
      clickDecay: 0.003,
      clickTone: 0.9,
    });
  return {
    primeira: [surdo(58, 0.34)],
    segunda: [surdo(70, 0.27)],
    terceira: [surdo(92, 0.15)],
    caixaHard: [caixa(true), caixa(true), caixa(true)],
    caixaSoft: [caixa(false), caixa(false), caixa(false)],
    repHigh: [repinique(318), repinique(326)],
    repLow: [repinique(248), repinique(254)],
    tamborim: [tamborim(690), tamborim(735), tamborim(712)],
    bellHigh: [bell(1046, 0.13)],
    bellLow: [bell(784, 0.16)],
    chocalho: [0, 1, 2, 3].map(() => hiss(r, 0.16, 0.03, 5200, 14000, 0.008)),
    cuicaUp: [cuica(390, 620, 0.17)],
    cuicaDown: [cuica(560, 330, 0.2)],
  };
}
type Kit = ReturnType<typeof kit>;

/** Eight bars for a given level of band, 1 to 6. Tails wrap round, so it loops cleanly. */
export function renderLoop(level: number): Rendered {
  const r: Rng = { seed: 9000 + level * 17 };
  const voices: Kit = kit(r);
  const bpm = BPM[level - 1];
  const beat = 60 / bpm;
  const length = Math.round(BARS * 4 * beat * RATE);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const send = new Float32Array(length);
  /** Beginners wander; the carnival band doesn't. */
  const slop = [0.024, 0.014, 0.009, 0.006, 0.0045, 0.0035][level - 1];

  const hit = (voice: Voice[], bar: number, step: number, gain: number, pan: number, wet = 0.2) => {
    const v = voice[Math.floor(random(r) * voice.length)];
    const late = (random(r) + random(r) - 1) * slop;
    const at = Math.round((bar * 4 * beat + stepTime(step, beat) + late) * RATE);
    const g = gain * (0.92 + random(r) * 0.16);
    const l = g * Math.cos(((pan + 1) * Math.PI) / 4);
    const rr = g * Math.sin(((pan + 1) * Math.PI) / 4);
    for (let i = 0, j = ((at % length) + length) % length; i < v.length; i++) {
      left[j] += v[i] * l;
      right[j] += v[i] * rr;
      send[j] += v[i] * g * wet;
      if (++j === length) j = 0;
    }
  };
  const line = (pattern: readonly number[], bar: number, play: (step: number, force: number) => void) =>
    pattern.forEach((force, step) => force && play(step, force));

  for (let bar = 0; bar < BARS; bar++) {
    // A good band stops dead in bar eight and lets the repinique bring it back.
    const stop = level >= 5 && bar === 7;
    const until = stop ? 4 : 16;
    const from = level === 6 && bar === 7 ? 12 : 16;
    const on = (step: number) => step < until || step >= from;

    line(PATTERNS.segunda, bar, (s, f) => on(s) && hit(voices.segunda, bar, s, f * 0.085, -0.12, 0.1));
    line(PATTERNS.primeira, bar, (s, f) => on(s) && hit(voices.primeira, bar, s, f * 0.095, 0.1, 0.1));
    if (level >= 3)
      line(PATTERNS.terceira, bar, (s, f) => {
        if (!on(s) || (level === 3 && s < 6)) return;
        hit(voices.terceira, bar, s, f * 0.06, 0.02, 0.12);
      });

    const caixas = [1, 2, 2, 3, 3, 4][level - 1];
    for (let n = 0; n < caixas; n++)
      line(PATTERNS.caixa, bar, (s, f) => {
        // The first week they can only manage the accents and a few in between.
        if (!on(s) || (level === 1 && f < 5 && s % 2 === 1)) return;
        const hard = f > 5;
        hit(hard ? voices.caixaHard : voices.caixaSoft, bar, s, (f * 0.036) / Math.sqrt(caixas), -0.45 + n * 0.3);
      });

    const tambs = [1, 1, 2, 2, 3, 4][level - 1];
    const roll = level === 6 && (bar === 4 || bar === 5);
    for (let n = 0; n < tambs; n++)
      line(roll ? PATTERNS.carreteiro : PATTERNS.tamborim, bar, (s, f) => {
        if (!on(s) || (level < 3 && s % 4 !== 0 && s !== 7 && s !== 11)) return;
        hit(voices.tamborim, bar, s, (f * 0.04) / Math.sqrt(tambs), 0.35 + n * 0.14, 0.26);
      });

    if (level >= 4) {
      const calling = bar === 7 || (level >= 5 && bar === 3);
      const call = [9, 0, 0, 8, 0, 0, 8, 0, 9, 0, 8, 0, 9, 7, 8, 9];
      line(calling ? call : PATTERNS.repinique, bar, (s, f) =>
        hit(s % 4 === 0 || calling ? voices.repHigh : voices.repLow, bar, s, f * (calling ? 0.058 : 0.034), -0.28, 0.24),
      );
    } else if (bar === 7) {
      for (const s of [8, 10, 12, 13, 14, 15]) hit(voices.caixaHard, bar, s, 0.18 + s * 0.008, -0.1);
    }
    if (level >= 3)
      for (let n = 0; n < (level >= 5 ? 3 : 1); n++)
        line(PATTERNS.chocalho, bar, (s, f) => on(s) && hit(voices.chocalho, bar, s, f * (level >= 5 ? 0.042 : 0.03), 0.6 - n * 0.6, 0.15));
    if (level >= 5)
      line(PATTERNS.agogo, bar, (s, f) => on(s) && hit(f > 0 ? voices.bellHigh : voices.bellLow, bar, s, Math.abs(f) * 0.019, 0.5, 0.3));
    if (level >= 6 && bar % 2 === 1)
      line(PATTERNS.cuica, bar, (s, f) => on(s) && hit(f > 0 ? voices.cuicaUp : voices.cuicaDown, bar, s, Math.abs(f) * 0.02, -0.6, 0.3));
  }

  street(send, left, right);
  finish(left, right, [0.105, 0.115, 0.125, 0.135, 0.145, 0.155][level - 1]);
  return { left, right, bpm };
}

/** Short echo off sandstone. Two passes, so the end of the loop rings into its start. */
function street(send: Float32Array, left: Float32Array, right: Float32Array) {
  for (const [out, delays] of [
    [left, [1309, 1637, 1811, 1927]],
    [right, [1367, 1583, 1873, 1999]],
  ] as const)
    for (const size of delays) {
      const line = new Float32Array(size);
      let at = 0;
      let damp = 0;
      for (let pass = 0; pass < 2; pass++)
        for (let i = 0; i < send.length; i++) {
          const y = line[at];
          damp += 0.45 * (y - damp);
          line[at] = send[i] + damp * 0.72;
          if (++at === size) at = 0;
          if (pass) out[i] += y * 0.25;
        }
    }
}
/** Bring a loop to a target loudness and round off the peaks. */
function finish(left: Float32Array, right: Float32Array, target: number) {
  let sum = 0;
  for (let i = 0; i < left.length; i++) sum += left[i] ** 2 + right[i] ** 2;
  const gain = target / Math.sqrt(sum / (left.length * 2) || 1);
  for (const ch of [left, right]) for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * gain * 1.15) * 0.93;
}

export const EFFECTS = ["whistle", "clap", "cheer", "cue", "clatter", "call", "crash", "coin", "slap", "boom"] as const;
export type Effect = (typeof EFFECTS)[number];
export function renderEffect(name: Effect): Float32Array {
  const r: Rng = { seed: 77 };
  if (name === "whistle") {
    const out = seconds(0.5);
    let phase = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      phase += (TAU * (2350 + 190 * Math.sign(Math.sin(TAU * 34 * t)))) / RATE;
      out[i] = (Math.sin(phase) * 0.3 + (random(r) - 0.5) * 0.05) * Math.min(1, t / 0.012) * Math.min(1, (0.5 - t) / 0.09);
    }
    return out;
  }
  if (name === "clap") {
    const out = seconds(0.35);
    for (let n = 0; n < 14; n++) {
      const v = hiss(r, 0.14, 0.022, 700 + random(r) * 500, 4200 + random(r) * 2500);
      const at = Math.floor(random(r) * 0.024 * RATE);
      for (let i = 0; i < v.length; i++) out[at + i] += v[i] * 0.34;
    }
    return out;
  }
  if (name === "cheer") {
    const out = seconds(2.6);
    for (let n = 0; n < 26; n++) {
      const f = 260 + random(r) * 480;
      const at = random(r) * 0.5;
      const len = 0.7 + random(r) * 1.3;
      const wob = 3 + random(r) * 5;
      let phase = random(r) * TAU;
      for (let i = Math.floor(at * RATE); i < Math.min(out.length, (at + len) * RATE); i++) {
        const t = i / RATE - at;
        phase += (TAU * f * (1 + 0.22 * Math.sin(Math.PI * (t / len)) + 0.02 * Math.sin(TAU * wob * t))) / RATE;
        out[i] += (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.4 * Math.sin(3 * phase)) * Math.sin(Math.PI * (t / len)) * 0.018;
      }
    }
    const air = hiss(r, 2.6, 0.9, 900, 3600, 0.35);
    return mixVoices([out, 1], [air, 0.35]);
  }
  if (name === "cue") return mixVoices([bell(1568, 0.07), 0.3], [bell(2093, 0.09), 0.18]);
  if (name === "coin") return mixVoices([bell(1318, 0.1), 0.25], [bell(1976, 0.14), 0.2]);
  if (name === "slap") return mixVoices([hiss(r, 0.12, 0.02, 300, 2600), 0.7]);
  if (name === "crash") return mixVoices([hiss(r, 1.9, 0.5, 2600, 12000), 0.55], [kit(r).primeira[0], 0.6]);
  if (name === "boom") return mixVoices([kit(r).primeira[0], 0.8]);
  const k = kit(r);
  const out = seconds(1);
  const spots = name === "call" ? [0] : [0, 0.06, 0.15, 0.19, 0.31, 0.36, 0.5];
  spots.forEach((at, n) => {
    const v = name === "call" ? k.repHigh[0] : [k.caixaHard, k.tamborim, k.repLow, k.terceira][n % 4][0];
    for (let i = 0; i < v.length && i + at * RATE < out.length; i++) out[i + Math.floor(at * RATE)] += v[i] * (name === "call" ? 0.6 : 0.4);
  });
  return name === "call" ? out.slice(0, Math.floor(0.45 * RATE)) : out;
}
