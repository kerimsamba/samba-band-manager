/** The season: six gigs, and what you do with the band between them. */
import { COLS, MAX_SKILL, slotOf, type Band, type Player } from "./band";
import { EVENTS, type EventId, type Option } from "./events";
import { GIGS, gigById, KIT, NAMES, SECTIONS, STAGES, TRAITS, type Gig, type KitId, type Section, type TraitId } from "./data";
import { crowdShare, starsFor, type Live } from "./live";
import { int, pick, random, shuffle, type Rng } from "./rng";

export interface Recruit extends Player {
  cost: number;
}
export interface Outcome {
  gig: string;
  share: number;
  stars: number;
  people: number;
  cash: number;
  caught: number;
  perfect: number;
  reach: number[];
}
export interface Run extends Band {
  version: 3;
  rng: Rng;
  stage: number;
  /** street: ready to play. hall: between gigs. over: season finished. */
  phase: "street" | "hall" | "over";
  gig: string;
  cash: number;
  nextId: number;
  recruits: Recruit[];
  shelf: KitId[];
  event: EventId | null;
  eventReply: string | null;
  seenEvents: EventId[];
  trained: number[];
  bonus: { puff: number; groove: number };
  outcomes: Outcome[];
}

export const rowsAt = (stage: number) => Math.min(4, 2 + Math.floor(stage / 2));
export const capacity = (r: Run) => rowsAt(r.stage) * COLS;
export const freeSlot = (r: Run) => {
  const slot = r.slots.findIndex((id, i) => id === null && i < capacity(r));
  return slot < 0 ? null : slot;
};
export const gigChoices = (stage: number): Gig[] => GIGS.filter((g) => g.stage === stage);
export const trainCost = (p: Player) => 15 + p.skill * 15;

export function newPlayer(r: Run, section: Section, skill: number, trait: TraitId | null): Player {
  const taken = new Set([...r.players, ...r.recruits].map((p) => p.name));
  const name = pick(
    r.rng,
    NAMES.filter((n) => !taken.has(n)),
  );
  return { id: r.nextId++, name, section, skill, trait, look: int(r.rng, 0, 9999) };
}

export function newRun(seed: number): Run {
  const r: Run = {
    version: 3,
    rng: { seed: seed >>> 0 },
    stage: 0,
    phase: "street",
    gig: "byres",
    cash: 0,
    nextId: 1,
    players: [],
    slots: Array(16).fill(null),
    kit: [],
    recruits: [],
    shelf: [],
    event: null,
    eventReply: null,
    seenEvents: [],
    trained: [],
    bonus: { puff: 0, groove: 0 },
    outcomes: [],
  };
  const start: [Section, number, number, TraitId | null][] = [
    ["surdo", 2, 5, "steady"],
    ["surdo", 1, 6, null],
    ["caixa", 2, 1, null],
    ["caixa", 1, 2, "keen"],
    ["tamborim", 1, 0, null],
  ];
  for (const [section, skill, slot, trait] of start) {
    const p = newPlayer(r, section, skill, trait);
    r.players.push(p);
    r.slots[slot] = p.id;
  }
  return r;
}

/** Actions take a run and return a changed copy, or throw with a reason the player can read. */
function change(r: Run, fn: (next: Run) => void): Run {
  const next = structuredClone(r);
  fn(next);
  return next;
}
function pay(r: Run, amount: number) {
  if (r.cash < amount) throw new Error(`You need £${amount - r.cash} more.`);
  r.cash -= amount;
}
const inHall = (r: Run) => {
  if (r.phase !== "hall") throw new Error("That has to wait until you're back at the hall.");
};

function stockHall(r: Run) {
  const covered = new Set(r.players.map((p) => p.section));
  const missing = shuffle(
    r.rng,
    SECTIONS.filter((s) => !covered.has(s)),
  );
  r.recruits = [];
  for (let i = 0; i < 4; i++) {
    // Always offer something the band hasn't got, so nobody is stuck.
    const section = missing[i] && i < 2 ? missing[i] : pick(r.rng, SECTIONS);
    const skill = Math.min(4, 1 + Math.floor(r.stage / 2) + (random(r.rng) < 0.5 ? 1 : 0));
    const trait = random(r.rng) < 0.5 ? pick(r.rng, Object.keys(TRAITS) as TraitId[]) : null;
    const p = newPlayer(r, section, skill, trait);
    r.recruits.push({ ...p, cost: 25 + skill * 13 + (trait ? 8 : 0) });
  }
  r.shelf = shuffle(
    r.rng,
    (Object.keys(KIT) as KitId[]).filter((k) => !r.kit.includes(k)),
  ).slice(0, 2);
  r.trained = [];
  const fresh = (Object.keys(EVENTS) as EventId[]).filter((e) => !r.seenEvents.includes(e) && EVENTS[e].when(r));
  r.event = fresh.length ? pick(r.rng, fresh) : null;
  r.eventReply = null;
  if (r.event) r.seenEvents.push(r.event);
}

/** Bank a finished gig and head back to the hall, or finish the season. */
export function finishGig(run: Run, live: Live): Run {
  if (run.phase !== "street") throw new Error("That gig is already in the book.");
  if (!live.done) throw new Error("The gig is still going.");
  return change(run, (r) => {
    const gig = gigById(r.gig);
    const share = crowdShare(live);
    const stars = starsFor(share);
    const vans = r.players.filter((p) => p.trait === "van").length * 15;
    const hat = gig.hat * Math.min(1.4, share) * (r.kit.includes("bucket") ? 1.4 : 1);
    const cash = Math.round(gig.fee + hat + vans);
    r.rng = { ...live.rng };
    r.outcomes.push({
      gig: gig.id,
      share,
      stars,
      people: Math.round(gig.size * share),
      cash,
      caught: live.caught,
      perfect: live.landings.filter((x) => x === "perfect").length,
      reach: live.points.map((p) => p / gig.par),
    });
    r.cash += cash;
    if (stars >= 2) for (const p of r.players) if (p.trait === "keen") p.skill = Math.min(MAX_SKILL, p.skill + 1);
    r.bonus = { puff: 0, groove: 0 };
    r.stage++;
    if (r.stage >= STAGES) {
      r.phase = "over";
      r.recruits = [];
      r.shelf = [];
      r.event = null;
    } else {
      r.phase = "hall";
      stockHall(r);
    }
  });
}

export function hire(run: Run, id: number): Run {
  return change(run, (r) => {
    inHall(r);
    const recruit = r.recruits.find((p) => p.id === id);
    if (!recruit) throw new Error("They've already gone home.");
    const slot = freeSlot(r);
    if (slot === null) throw new Error("No room in the formation. Let someone go first.");
    pay(r, recruit.cost);
    const { cost: _cost, ...player } = recruit;
    r.players.push(player);
    r.slots[slot] = player.id;
    r.recruits = r.recruits.filter((p) => p.id !== id);
  });
}
export function letGo(run: Run, id: number): Run {
  return change(run, (r) => {
    inHall(r);
    if (r.players.length <= 4) throw new Error("Four is the least you can call a band.");
    const slot = slotOf(r, id);
    if (slot < 0) throw new Error("They're not in the band.");
    r.slots[slot] = null;
    r.players = r.players.filter((p) => p.id !== id);
  });
}
export function train(run: Run, id: number): Run {
  return change(run, (r) => {
    inHall(r);
    const p = r.players.find((x) => x.id === id);
    if (!p) throw new Error("They're not in the band.");
    if (p.skill >= MAX_SKILL) throw new Error(`${p.name} could teach the class.`);
    if (r.trained.includes(id)) throw new Error(`${p.name} has had a lesson this week.`);
    pay(r, trainCost(p));
    p.skill++;
    r.trained.push(id);
  });
}
export function buyKit(run: Run, id: KitId): Run {
  return change(run, (r) => {
    inHall(r);
    if (!r.shelf.includes(id)) throw new Error("That's not for sale this week.");
    pay(r, KIT[id].cost);
    r.kit.push(id);
    r.shelf = r.shelf.filter((k) => k !== id);
  });
}
export function swap(run: Run, a: number, b: number): Run {
  return change(run, (r) => {
    inHall(r);
    const cap = capacity(r);
    if (![a, b].every((n) => Number.isInteger(n) && n >= 0 && n < cap)) throw new Error("That's off the edge of the road.");
    [r.slots[a], r.slots[b]] = [r.slots[b], r.slots[a]];
  });
}
export function answer(run: Run, option: 0 | 1): Run {
  return change(run, (r) => {
    inHall(r);
    if (!r.event || r.eventReply !== null) throw new Error("That's already settled.");
    const choice: Option = EVENTS[r.event].options[option];
    if (choice.cost) pay(r, choice.cost);
    r.eventReply = choice.run(r, newPlayer);
  });
}
export function chooseGig(run: Run, id: string): Run {
  return change(run, (r) => {
    inHall(r);
    const gig = gigById(id);
    if (gig.stage !== r.stage) throw new Error("That one isn't on this week.");
    r.gig = id;
    r.phase = "street";
  });
}

export const totalStars = (r: Run) => r.outcomes.reduce((n, o) => n + o.stars, 0);
export const totalPeople = (r: Run) => r.outcomes.reduce((n, o) => n + o.people, 0);
export function ending(r: Run) {
  const stars = totalStars(r);
  if (stars >= 17)
    return {
      title: "Legends of the Clyde",
      text: "They've had to close three streets. Nobody has complained. This is Glasgow, so that is a miracle.",
    };
  if (stars >= 13)
    return { title: "The whole town's humming", text: "Bus drivers are tapping it on the steering wheel. There's talk of a mural." };
  if (stars >= 8) return { title: "A proper street band", text: "Strangers know your names now. Most of them say them nicely." };
  if (stars >= 4)
    return { title: "Loud and mostly together", text: "You made some streets louder and a few of them brighter. Same again next year?" };
  return { title: "Soaked, but still playing", text: "Hardly anyone came. The ones who did have started lessons." };
}
