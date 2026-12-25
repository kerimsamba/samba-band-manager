/** One gig, phrase by phrase. No clocks here: the audio transport says when a tick has passed. */
import { bandPower, driftChance, onStreet, sectionPower, sectionsIn, type Band } from "./band";
import { type CallId, type Gig, type Section } from "./data";
import { int, random, type Rng } from "./rng";

export const TICKS = 32;
/** A player who is never cued finds the beat again after this many ticks. */
const DRIFT_TICKS = 14;
const DRIFT_COST = 0.75;
export const STALE = 0.7;

export type Landing = "perfect" | "good" | "miss";
export interface Drift {
  player: number;
  at: number;
  until: number;
  cued: boolean;
}
export interface Live {
  gig: Gig;
  band: Band;
  rng: Rng;
  phrase: number;
  tick: number;
  call: CallId | null;
  feature: Section | null;
  /** What the current call is doing. */
  plan: Plan | null;
  next: CallId | null;
  history: CallId[];
  groove: number;
  puff: number;
  /** Crowd points earned in each phrase, in route order. */
  points: number[];
  featured: Section[];
  drifts: Drift[];
  caught: number;
  landings: Landing[];
  /** A break has been played and nobody has brought the band back in yet. */
  pending: boolean;
  done: boolean;
}

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
export const terrainAt = (l: Live, phrase: number) => l.gig.route[phrase] ?? "open";

export function startLive(gig: Gig, band: Band, rng: Rng, bonus: { puff?: number; groove?: number } = {}): Live {
  const lungs = onStreet(band).filter((p) => p.trait === "lungs").length * 6;
  return {
    gig,
    band,
    rng,
    phrase: -1,
    tick: 0,
    call: null,
    feature: null,
    plan: null,
    next: null,
    history: [],
    groove: clamp(52 + (bonus.groove ?? 0)),
    puff: Math.max(20, 100 + lungs + (band.kit.includes("flask") ? 20 : 0) + (bonus.puff ?? 0)),
    points: gig.route.map(() => 0),
    featured: [],
    drifts: [],
    caught: 0,
    landings: [],
    pending: false,
    done: false,
  };
}

/** The strongest section that hasn't had its moment yet. */
export function nextFeature(l: Live): Section | null {
  const rested = sectionsIn(l.band).filter((s) => !l.featured.includes(s));
  rested.sort((a, b) => sectionPower(l.band, b) - sectionPower(l.band, a));
  return rested[0] ?? null;
}

export const grooveMult = (groove: number) => 0.55 + 0.0065 * groove;
export const puffMult = (puff: number) => (puff <= 0 ? 0.5 : puff < 25 ? 0.75 : 1);

export interface Plan {
  call: CallId;
  feature: Section | null;
  puff: number;
  groove: number;
  /** Crowd points at the current groove if it all goes to plan. */
  points: number;
  /** Points earned while playing, before any break is landed. */
  steady: number;
  /** Points paid when a break is landed cleanly. */
  payoff: number;
  bonus: boolean;
  stale: boolean;
  tired: boolean;
}
/** What a call would do at a given point on the route. The buttons and the rules both use this. */
export function planCall(l: Live, call: CallId, phrase: number, previous: CallId | null): Plan {
  const { band } = l;
  const kit = band.kit;
  const place = terrainAt(l, phrase);
  const power = bandPower(band);
  const feature = call === "feature" ? nextFeature(l) : null;
  let puff = { hold: -4, push: -20, break: -9, feature: 12 }[call];
  let groove = { hold: 16, push: -8, break: 0, feature: 5 }[call];
  if (place === "hill" && !kit.includes("shoes")) puff = puff < 0 ? puff * 2 : puff - 8;
  if (place === "rain" && !kit.includes("skins")) groove -= 12;

  const stale = previous === call;
  const after = clamp(l.puff + puff, 0, 200);
  const scale = power * puffMult(after) * (stale ? STALE : 1);
  let steady = 0;
  let payoff = 0;
  let bonus = false;
  if (call === "hold") {
    bonus = place === "rain";
    steady = 0.78 * (bonus ? 1.4 : 1) * (kit.includes("megaphone") ? 1.4 : 1);
  } else if (call === "push") {
    bonus = place === "square";
    steady = 1.25 * (bonus ? 1.4 : 1);
  } else if (call === "break") {
    bonus = place === "bridge";
    const sparks = onStreet(band).filter((p) => p.trait === "spark").length;
    steady = 0.45;
    payoff = 0.85 * (bonus ? 1.5 : 1) * (1 + sparks * 0.1);
  } else if (feature) {
    bonus = place === "windows";
    const share = power ? sectionPower(band, feature) / power : 0;
    steady = Math.min(1.15, 0.3 + 1.9 * share) * (bonus ? 1.5 : 1);
  }
  const mult = grooveMult(clamp(l.groove + groove));
  return {
    call,
    feature,
    puff,
    groove,
    steady: steady * scale,
    payoff: payoff * scale,
    points: (steady + payoff) * scale * mult,
    bonus,
    stale,
    tired: puffMult(after) < 1,
  };
}

export const canCall = (l: Live, call: CallId) => call !== "feature" || nextFeature(l) !== null;

/** Move to the next stretch of road. Returns false when the route is finished. */
export function beginPhrase(l: Live): boolean {
  if (l.phrase + 1 >= l.gig.route.length) {
    l.done = true;
    l.call = null;
    l.drifts = [];
    return false;
  }
  const previous = l.call;
  let call = l.next ?? "hold";
  if (!canCall(l, call)) call = "hold";
  l.phrase++;
  l.tick = 0;
  l.next = null;
  const plan = planCall(l, call, l.phrase, previous);
  l.call = call;
  l.feature = plan.feature;
  if (plan.feature) l.featured.push(plan.feature);
  l.history.push(call);
  l.puff = clamp(l.puff + plan.puff, 0, 200);
  l.groove = clamp(l.groove + plan.groove);
  l.pending = call === "break";

  const wobble = (call === "hold" ? 0.6 : call === "push" ? 1.35 : 1) * (l.puff < 25 ? 1.4 : 1);
  l.drifts = [];
  for (const p of onStreet(l.band)) {
    const resting = l.feature !== null && p.section !== l.feature;
    if (random(l.rng) < driftChance(l.band, p) * wobble * (resting ? 0.5 : 1)) {
      // Breaks need the last two bars clear.
      const at = int(l.rng, 2, call === "break" ? 14 : 24);
      l.drifts.push({ player: p.id, at, until: at + DRIFT_TICKS, cued: false });
    }
  }
  l.plan = plan;
  return true;
}

export const drifting = (l: Live) => l.drifts.filter((d) => !d.cued && d.at <= l.tick && l.tick < d.until);
export const isDrifting = (l: Live, id: number) => drifting(l).some((d) => d.player === id);

export function tick(l: Live): void {
  if (l.done || l.phrase < 0 || l.tick >= TICKS) return;
  const { plan } = l;
  if (!plan) return;
  l.groove = clamp(l.groove - drifting(l).length * DRIFT_COST);
  l.points[l.phrase] += (plan.steady / TICKS) * grooveMult(l.groove);
  l.tick++;
}

/** Catch a player's eye and bring them back to the beat. */
export function cue(l: Live, id: number): boolean {
  const drift = drifting(l).find((d) => d.player === id);
  if (!drift) return false;
  drift.cued = true;
  l.caught++;
  l.groove = clamp(l.groove + 2);
  return true;
}

/** Seconds either side of the one that still count. Tighter bands get longer. */
export const breakWindow = (l: Live) => (0.1 + 0.0013 * l.groove) * (l.band.kit.includes("whistle") ? 1.4 : 1);
export function judge(l: Live, seconds: number | null): Landing {
  if (seconds === null || Math.abs(seconds) > breakWindow(l)) return "miss";
  return Math.abs(seconds) <= breakWindow(l) * 0.4 ? "perfect" : "good";
}
/** Pays the break into the stretch of road where it was played. */
export function landBreak(l: Live, landing: Landing, phrase = l.phrase): number {
  const { plan } = l;
  if (!l.pending || !plan) return 0;
  l.pending = false;
  l.landings.push(landing);
  const paid = plan.payoff * grooveMult(l.groove) * { perfect: 1.3, good: 1, miss: 0 }[landing];
  l.points[phrase] += paid;
  l.groove = clamp(l.groove + { perfect: 12, good: 6, miss: -22 }[landing]);
  return paid;
}

export const crowdShare = (l: Live) => l.points.reduce((a, b) => a + b, 0) / (l.gig.par * l.gig.route.length);
/** How far up the buildings the colour climbs on each stretch. 1 reaches the rooftops. */
export const reach = (l: Live) => l.points.map((p) => p / l.gig.par);
export const STAR_AT = [0.5, 0.75, 1] as const;
export const starsFor = (share: number) => STAR_AT.filter((s) => share >= s - 1e-9).length;

/** Which arrangement the band manages right now: a level down if ragged, one up if flying. */
export function musicLevel(l: Live, level: number, top: number): number {
  if (l.groove < 28) return Math.max(1, level - 1);
  const played = l.points.slice(0, Math.max(1, l.phrase + 1));
  const form = played.reduce((a, b) => a + b, 0) / (l.gig.par * played.length);
  if (l.phrase >= 2 && l.groove >= 72 && form >= 0.95) return Math.min(top, level + 1);
  return level;
}
