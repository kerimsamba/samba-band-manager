/** Plays whole seasons with different kinds of manager and prints how they get on. */
import { bandLevel, bandPower, neighbours } from "../src/game/band.ts";
import { CALL_IDS, type CallId } from "../src/game/data.ts";
import { beginPhrase, canCall, cue, drifting, landBreak, planCall, startLive, tick, TICKS, type Live } from "../src/game/live.ts";
import { random, type Rng } from "../src/game/rng.ts";
import {
  answer,
  buyKit,
  capacity,
  chooseGig,
  finishGig,
  gigChoices,
  hire,
  newRun,
  swap,
  totalStars,
  train,
  trainCost,
  type Run,
} from "../src/game/run.ts";
import { gigById } from "../src/game/data.ts";

export interface Style {
  /** Chance per tick of noticing a player who has lost the beat. */
  attention: number;
  /** How the next call is picked. */
  calls: "greedy" | "biggest" | "random" | "hold" | "push";
  landing: (r: Rng) => "perfect" | "good" | "miss";
  formation: boolean;
  spend: boolean;
}
const landing = (perfect: number, good: number) => (r: Rng) => {
  const x = random(r);
  return x < perfect ? "perfect" : x < perfect + good ? "good" : "miss";
};
export const STYLES: Record<string, Style> = {
  sharp: { attention: 0.4, calls: "greedy", landing: landing(0.6, 0.35), formation: true, spend: true },
  decent: { attention: 0.2, calls: "greedy", landing: landing(0.25, 0.55), formation: true, spend: true },
  // A first go: reads the biggest number, forgets the formation.
  newcomer: { attention: 0.12, calls: "biggest", landing: landing(0.15, 0.45), formation: false, spend: true },
  casual: { attention: 0.1, calls: "random", landing: landing(0.15, 0.5), formation: false, spend: true },
  idle: { attention: 0, calls: "hold", landing: landing(0, 0), formation: false, spend: false },
  masher: { attention: 0.1, calls: "push", landing: landing(0, 0.5), formation: false, spend: true },
};

function decide(l: Live, style: Style, r: Rng): CallId {
  const options = CALL_IDS.filter((c) => canCall(l, c));
  if (style.calls === "random") return options[Math.floor(random(r) * options.length)];
  if (style.calls === "hold" || style.calls === "push") return style.calls;
  const greedy = style.calls === "greedy";
  const phrase = l.phrase + 1;
  const left = l.gig.route.length - phrase;
  const value = (c: CallId) => {
    const p = planCall(l, c, phrase, l.call);
    // Puff and groove are worth something while there is road left to use them on.
    const puff = Math.min(l.puff + p.puff, 100) - l.puff;
    return p.points + (greedy && left > 1 ? (puff * 0.012 + p.groove * 0.008) * l.gig.par : 0);
  };
  return options.sort((a, b) => value(b) - value(a))[0];
}
export function playGig(run: Run, style: Style, r: Rng): Live {
  const l = startLive(gigById(run.gig), run, { ...run.rng }, run.bonus);
  for (;;) {
    l.next = decide(l, style, r);
    if (!beginPhrase(l)) return l;
    for (let t = 0; t < TICKS; t++) {
      for (const d of drifting(l)) if (random(r) < style.attention) cue(l, d.player);
      tick(l);
    }
    if (l.pending) landBreak(l, style.landing(r));
  }
}
const attempt = (run: Run, fn: (r: Run) => Run) => {
  try {
    return fn(run);
  } catch {
    return run;
  }
};
function arrange(run: Run): Run {
  // Keep making whichever swap helps most, on one scratch copy.
  const r = structuredClone(run);
  const flip = (a: number, b: number) => ([r.slots[a], r.slots[b]] = [r.slots[b], r.slots[a]]);
  const score = () =>
    bandPower(r) + r.players.filter((p) => neighbours(r, r.slots.indexOf(p.id)).some((n) => n.section === "surdo")).length * 0.6;
  for (let i = 0; i < 12; i++) {
    let best = score() + 1e-6;
    let move: [number, number] | null = null;
    for (let a = 0; a < capacity(r); a++)
      for (let b = a + 1; b < capacity(r); b++) {
        flip(a, b);
        const now = score();
        if (now > best) [best, move] = [now, [a, b]];
        flip(a, b);
      }
    if (!move) break;
    flip(...move);
  }
  return r;
}
export function playSeason(seed: number, style: Style) {
  let run = newRun(seed);
  const r: Rng = { seed: seed * 7 + 1 };
  const log: { gig: string; level: number; power: number; share: number; stars: number; cash: number; n: number }[] = [];
  while (run.phase !== "over") {
    const l = playGig(run, style, r);
    const power = bandPower(run);
    const level = bandLevel(run);
    const n = run.players.length;
    run = finishGig(run, l);
    const last = run.outcomes.at(-1)!;
    log.push({ gig: last.gig, level, power, share: last.share, stars: last.stars, cash: last.cash, n });
    if (run.phase !== "hall") break;
    if (run.event) run = attempt(run, (x) => answer(x, random(r) < 0.5 ? 0 : 1));
    if (run.event && run.eventReply === null) run = attempt(run, (x) => answer(x, 1));
    if (style.spend) {
      for (const p of [...run.recruits].sort((a, b) => a.cost / a.skill - b.cost / b.skill)) run = attempt(run, (x) => hire(x, p.id));
      if (run.players.length >= capacity(run) - 1) for (const k of run.shelf) run = attempt(run, (x) => buyKit(x, k));
      for (const p of [...run.players].sort((a, b) => trainCost(a) - trainCost(b))) run = attempt(run, (x) => train(x, p.id));
    }
    if (style.formation) run = arrange(run);
    const choices = gigChoices(run.stage);
    run = chooseGig(run, choices[Math.floor(random(r) * choices.length)].id);
  }
  return { run, log };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const N = Number(process.argv[2] ?? 40);
  for (const [name, style] of Object.entries(STYLES).filter(([n]) => !process.argv[3] || n === process.argv[3])) {
    const seasons = Array.from({ length: N }, (_, i) => playSeason(i + 1, style));
    const mean = (f: (s: (typeof seasons)[number]) => number) => seasons.reduce((a, s) => a + f(s), 0) / N;
    console.log(`\n${name.padEnd(7)} stars ${mean((s) => totalStars(s.run)).toFixed(1)}/18`);
    for (let g = 0; g < 6; g++)
      console.log(
        `  gig ${g + 1}  players ${mean((s) => s.log[g].n)
          .toFixed(1)
          .padStart(4)}  power ${mean((s) => s.log[g].power)
          .toFixed(0)
          .padStart(
            4,
          )}  level ${mean((s) => s.log[g].level).toFixed(1)}  share ${mean((s) => s.log[g].share).toFixed(2)}  stars ${mean((s) => s.log[g].stars).toFixed(1)}  cash ${mean((s) => s.log[g].cash).toFixed(0)}`,
      );
  }
}
