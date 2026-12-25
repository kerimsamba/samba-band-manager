import { COLS, MAX_ROWS } from "./band";
import { EVENTS } from "./events";
import { gigById, KIT, SECTIONS, STAGES, TRAITS } from "./data";
import type { Run } from "./run";

const KEY = "sambaBandManager_v3";
const whole = (n: unknown, lo: number, hi = Number.MAX_SAFE_INTEGER) => Number.isInteger(n) && (n as number) >= lo && (n as number) <= hi;

/** Reads a saved season, or returns null if any part of it doesn't add up. */
export function parseRun(text: string | null): Run | null {
  if (!text) return null;
  try {
    const r = JSON.parse(text) as Run;
    const person = (p: Run["players"][number]) =>
      whole(p.id, 1, r.nextId - 1) &&
      typeof p.name === "string" &&
      SECTIONS.includes(p.section) &&
      whole(p.skill, 1, 5) &&
      whole(p.look, 0) &&
      (p.trait === null || p.trait in TRAITS);
    const placed = r.slots.filter((id) => id !== null);
    const ok =
      r.version === 3 &&
      whole(r.rng.seed, 0) &&
      whole(r.stage, 0, STAGES) &&
      whole(r.cash, 0) &&
      ["street", "hall", "over"].includes(r.phase) &&
      (r.phase === "over") === (r.stage === STAGES) &&
      r.outcomes.length === r.stage &&
      r.outcomes.every((o) => gigById(o.gig) && whole(o.stars, 0, 3) && Number.isFinite(o.share)) &&
      (r.phase !== "street" || gigById(r.gig).stage === r.stage) &&
      r.players.length > 0 &&
      r.players.every(person) &&
      r.recruits.every((p) => person(p) && whole(p.cost, 0)) &&
      r.slots.length === COLS * MAX_ROWS &&
      placed.length === r.players.length &&
      r.players.every((p) => placed.includes(p.id)) &&
      [...r.kit, ...r.shelf].every((k) => k in KIT) &&
      (r.event === null || r.event in EVENTS) &&
      r.seenEvents.every((e) => e in EVENTS) &&
      Array.isArray(r.trained) &&
      Number.isFinite(r.bonus.puff) &&
      Number.isFinite(r.bonus.groove);
    return ok ? r : null;
  } catch {
    return null;
  }
}
export function loadRun(): Run | null {
  try {
    return parseRun(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
/** Returns false when the browser won't store anything, so the game can say so. */
export function saveRun(run: Run | null): boolean {
  try {
    if (run) localStorage.setItem(KEY, JSON.stringify(run));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}
