import assert from "node:assert/strict";
import test from "node:test";
import {
  bandLevel,
  bandPower,
  COLS,
  driftChance,
  LEVEL_AT,
  neighbours,
  playerAt,
  powerOf,
  slotOf,
  type Band,
  type Player,
} from "../src/game/band";
import { CALL_IDS, GIGS, gigById, KIT, MAX_LEVEL, STAGES, TERRAIN, type KitId, type Section } from "../src/game/data";
import { EVENTS, type EventId } from "../src/game/events";
import {
  beginPhrase,
  breakWindow,
  crowdShare,
  cue,
  drifting,
  judge,
  landBreak,
  musicLevel,
  planCall,
  startLive,
  starsFor,
  tick,
  TICKS,
  type Live,
} from "../src/game/live";
import {
  answer,
  buyKit,
  capacity,
  chooseGig,
  ending,
  finishGig,
  freeSlot,
  gigChoices,
  hire,
  letGo,
  newRun,
  swap,
  totalStars,
  train,
  type Run,
} from "../src/game/run";
import { parseRun } from "../src/game/save";

const person = (id: number, section: Section, skill = 1, trait: Player["trait"] = null): Player => ({
  id,
  name: `P${id}`,
  section,
  skill,
  trait,
  look: id,
});
const band = (layout: (Player | null)[], kit: KitId[] = []): Band => ({
  players: layout.filter((p) => p !== null),
  slots: Array.from({ length: 16 }, (_, i) => layout[i]?.id ?? null),
  kit,
});
/** Play the rest of a gig with nobody helping, landing every break the same way. */
function playOut(l: Live, landing: "perfect" | "good" | "miss" = "good") {
  while (beginPhrase(l)) {
    for (let i = 0; i < TICKS; i++) tick(l);
    if (l.pending) landBreak(l, landing);
  }
  return l;
}
const gigDone = (r: Run) => finishGig(r, playOut(startLive(gigById(r.gig), structuredClone(r), { ...r.rng }, r.bonus)));
const frozen = <T>(value: T): T => {
  if (value && typeof value === "object") {
    Object.freeze(value);
    Object.values(value).forEach(frozen);
  }
  return value;
};

test("players are worth more in the right place", () => {
  const caixas = band([person(1, "caixa"), person(2, "caixa"), null, person(3, "caixa")]);
  assert.deepEqual(
    caixas.players.map((p) => powerOf(caixas, p)),
    [4, 4, 3],
  );
  const front = band([person(1, "repinique"), null, null, null, person(2, "repinique")]);
  assert.deepEqual(
    front.players.map((p) => powerOf(front, p)),
    [6, 3],
  );
  const row = band([person(1, "tamborim"), person(2, "tamborim"), person(3, "tamborim"), null, person(4, "tamborim")]);
  assert.deepEqual(
    row.players.map((p) => powerOf(row, p)),
    [5, 5, 5, 3],
  );
  const bells = band([person(1, "agogo"), null, person(2, "agogo"), null, person(3, "agogo")]);
  assert.deepEqual(
    bells.players.map((p) => powerOf(bells, p)),
    [3, 3, 6],
  );
  const shaker = band([person(1, "surdo"), person(2, "chocalho")]);
  assert.equal(powerOf(shaker, shaker.players[0]), 4);
});

test("neighbours don't wrap round the edge of the road", () => {
  const b = band([null, null, null, person(1, "caixa"), person(2, "caixa")]);
  assert.deepEqual(neighbours(b, 3), []);
  assert.equal(bandPower(b), 6);
});

test("standing by a surdo halves the wandering, and steady players never wander", () => {
  const b = band([person(1, "caixa", 2), person(2, "surdo", 2), null, person(3, "caixa", 2), person(4, "caixa", 1, "steady")]);
  assert.equal(driftChance(b, b.players[0]), driftChance(b, b.players[2]) / 2);
  assert.equal(driftChance(b, b.players[3]), 0);
});

test("the forecast on a button is what a clean phrase pays", () => {
  for (const gig of GIGS)
    for (const call of CALL_IDS) {
      const b = band([person(1, "surdo", 3, "steady"), person(2, "caixa", 3, "steady"), person(3, "agogo", 2, "steady")]);
      const l = startLive(gig, b, { seed: 9 });
      l.next = call;
      const plan = planCall(l, call, 0, null);
      beginPhrase(l);
      for (let i = 0; i < TICKS; i++) tick(l);
      if (l.pending) landBreak(l, "good");
      assert.ok(Math.abs(l.points[0] - plan.points) < 1e-6, `${gig.id} ${call}: ${l.points[0]} against ${plan.points}`);
    }
});

test("every stretch of road rewards the call its tip names", () => {
  const best = { windows: "feature", bridge: "break", square: "push", rain: "hold" } as const;
  const l = startLive({ ...gigById("byres"), route: Object.keys(TERRAIN) as (keyof typeof TERRAIN)[] }, newRun(1), { seed: 1 });
  l.gig.route.forEach((place, i) => {
    for (const call of CALL_IDS) {
      const expected = place in best && best[place as keyof typeof best] === call;
      assert.equal(planCall(l, call, i, null).bonus, expected, `${call} on ${place}`);
    }
  });
});

test("repeating a call pays less", () => {
  const l = startLive(gigById("byres"), newRun(1), { seed: 1 });
  assert.ok(planCall(l, "push", 0, "push").points < planCall(l, "push", 0, "hold").points * 0.71);
});

test("a lost player drags the groove down until someone catches them", () => {
  const make = () => {
    const l = startLive(gigById("byres"), newRun(3), { seed: 3 });
    l.next = "push";
    beginPhrase(l);
    l.drifts = [{ player: l.band.players[2].id, at: 3, until: 17, cued: false }];
    return l;
  };
  const helped = make();
  const ignored = make();
  for (let i = 0; i < TICKS; i++) {
    tick(helped);
    tick(ignored);
    if (i === 4) {
      const id = drifting(helped)[0].player;
      assert.equal(cue(helped, id), true);
      assert.equal(cue(helped, id), false, "only counts once");
      assert.equal(cue(helped, -1), false);
    }
  }
  assert.ok(helped.groove > ignored.groove + 8);
  assert.ok(helped.points[0] > ignored.points[0]);
  assert.equal(helped.caught, 1);
});

test("breaks are judged by how close the whistle is to the one", () => {
  const l = startLive(gigById("byres"), newRun(3), { seed: 3 });
  const w = breakWindow(l);
  assert.equal(judge(l, 0), "perfect");
  assert.equal(judge(l, w * 0.39), "perfect");
  assert.equal(judge(l, -w * 0.9), "good");
  assert.equal(judge(l, w * 1.01), "miss");
  assert.equal(judge(l, null), "miss");
  l.groove = 100;
  assert.ok(breakWindow(l) > w, "a tight band gets longer");
  l.next = "break";
  beginPhrase(l);
  assert.ok(landBreak(l, "perfect") > 0);
  assert.equal(landBreak(l, "perfect"), 0, "only pays once");
});

test("the arrangement follows the band", () => {
  const points = (n: number) => band(Array.from({ length: Math.ceil(n / 5) }, (_, i) => person(i + 1, "surdo", Math.min(5, n - i * 5))));
  LEVEL_AT.forEach((at, i) => {
    if (!at) return;
    assert.equal(bandLevel(points(at - 2)), i + 1);
    assert.equal(bandLevel(points(at - 3)), i);
  });
  const l = startLive(gigById("clyde"), newRun(1), { seed: 1 });
  l.phrase = 3;
  l.groove = 20;
  assert.equal(musicLevel(l, 3, MAX_LEVEL), 2);
  assert.equal(musicLevel(l, 1, MAX_LEVEL), 1);
  l.groove = 90;
  l.points = l.points.map(() => l.gig.par);
  assert.equal(musicLevel(l, 3, MAX_LEVEL), 4);
  assert.equal(musicLevel(l, 6, MAX_LEVEL), 6);
});

test("stars", () => {
  assert.deepEqual([0, 0.49, 0.5, 0.75, 0.999, 1, 1.4].map(starsFor), [0, 0, 1, 2, 2, 3, 3]);
});

test("actions leave the old season untouched and can't be done twice", () => {
  let r = frozen(gigDone(newRun(12)));
  assert.equal(r.phase, "hall");
  assert.throws(() => finishGig(r, startLive(gigById("byres"), r, { seed: 1 })), /already in the book/);
  r = frozen({ ...structuredClone(r), cash: 500 });
  const first = r.recruits[0];
  const hired = frozen(hire(r, first.id));
  assert.equal(hired.players.length, r.players.length + 1);
  assert.equal(hired.cash, 500 - first.cost);
  assert.throws(() => hire(hired, first.id), /gone home/);
  const lesson = frozen(train(hired, first.id));
  assert.equal(lesson.players.at(-1)!.skill, first.skill + 1);
  assert.throws(() => train(lesson, first.id), /had a lesson/);
  const kit = r.shelf[0];
  assert.deepEqual(buyKit(r, kit).kit, [kit]);
  assert.throws(() => buyKit(buyKit(r, kit), kit), /not for sale/);
  assert.throws(() => buyKit({ ...r, cash: KIT[kit].cost - 1 }, kit), /£1 more/);
  assert.deepEqual(swap(swap(r, 0, 3), 0, 3).slots, r.slots);
  assert.throws(() => swap(r, 0, capacity(r)), /edge of the road/);
  assert.throws(() => chooseGig(r, "clyde"), /isn't on/);
  const gone = letGo(r, r.players[0].id);
  assert.equal(slotOf(gone, r.players[0].id), -1);
  assert.equal(gone.players.length, 4);
  assert.throws(() => letGo(gone, gone.players[0].id), /Four is the least/);
});

test("both answers to every event leave a season that still adds up", () => {
  for (const id of Object.keys(EVENTS) as EventId[])
    for (const option of [0, 1] as const) {
      const r = gigDone(newRun(7));
      r.stage = 2;
      r.outcomes.push(r.outcomes[0]);
      r.cash = 200;
      r.event = id;
      r.eventReply = null;
      while (r.players.length < 6) Object.assign(r, hire({ ...r, cash: 200 }, r.recruits[0].id));
      if (!EVENTS[id].when(r)) continue;
      const after = answer(r, option);
      assert.ok(after.eventReply, `${id} says what happened`);
      assert.ok(parseRun(JSON.stringify(after)), `${id} option ${option} still loads`);
      assert.throws(() => answer(after, option), /already settled/);
    }
});

test("a season always reaches an ending, whatever you do", () => {
  for (let seed = 1; seed <= 60; seed++) {
    let r = newRun(seed);
    let n = seed;
    const roll = (max: number) => (n = (n * 48271) % 2147483647) % max;
    while (r.phase !== "over") {
      const l = startLive(gigById(r.gig), structuredClone(r), { ...r.rng }, r.bonus);
      do {
        l.next = CALL_IDS[roll(4)];
        for (let i = 0; i < TICKS; i++) tick(l);
        if (l.pending) landBreak(l, (["perfect", "good", "miss"] as const)[roll(3)]);
        assert.ok(l.groove >= 0 && l.groove <= 100 && l.puff >= 0 && l.points.every((p) => p >= 0 && Number.isFinite(p)));
      } while (beginPhrase(l));
      r = finishGig(r, l);
      assert.ok(crowdShare(l) >= 0);
      if (r.phase === "over") break;
      // Try all sorts of things at the hall; some are refused, none may corrupt the season.
      for (let i = 0; i < 14; i++) {
        const tries = [
          () => hire(r, r.recruits[roll(4)]?.id),
          () => train(r, r.players[roll(r.players.length)].id),
          () => buyKit(r, r.shelf[roll(2)]),
          () => swap(r, roll(capacity(r)), roll(capacity(r))),
          () => answer(r, roll(2) as 0 | 1),
          () => letGo(r, r.players[roll(r.players.length)].id),
        ];
        try {
          r = tries[roll(tries.length)]();
        } catch (e) {
          assert.ok(e instanceof Error && !(e instanceof TypeError), String(e));
        }
        assert.ok(r.cash >= 0);
        assert.deepEqual(parseRun(JSON.stringify(r)), r, "what is saved is what comes back");
      }
      const choices = gigChoices(r.stage);
      r = chooseGig(r, choices[roll(choices.length)].id);
      assert.deepEqual(parseRun(JSON.stringify(r)), r);
    }
    assert.equal(r.outcomes.length, STAGES);
    assert.ok(ending(r).title && totalStars(r) <= 18);
  }
});

test("the same seed and the same calls give the same season", () => {
  assert.deepEqual(gigDone(newRun(99)), gigDone(newRun(99)));
  assert.notDeepEqual(gigDone(newRun(99)).recruits, gigDone(newRun(100)).recruits);
});

test("damaged saves are refused, not repaired", () => {
  const good = gigDone(newRun(5));
  assert.ok(parseRun(JSON.stringify(good)));
  const broken: ((r: Run) => void)[] = [
    (r) => (r.cash = -1),
    (r) => (r.stage = 9),
    (r) => (r.players[0].skill = 6),
    (r) => (r.slots[0] = 999),
    (r) => (r.slots[freeSlot(r)!] = r.players[0].id),
    (r) => (r.outcomes = []),
    (r) => ((r.players[0].section as string) = "kazoo"),
    (r) => ((r.kit as string[]) = ["jetpack"]),
    (r) => ((r as { version: number }).version = 2),
    (r) => ((r.phase as string) = "over"),
  ];
  for (const harm of broken) {
    const r = structuredClone(good);
    harm(r);
    assert.equal(parseRun(JSON.stringify(r)), null, harm.toString());
  }
  for (const text of [null, "", "{", "null", "[]", "{}", '{"version":3}']) assert.equal(parseRun(text), null);
});

test("the opening band stands where it should", () => {
  const r = newRun(1);
  assert.equal(r.players.length, 5);
  assert.equal(playerAt(r, 1)?.section, "caixa");
  assert.equal(capacity(r), 2 * COLS);
  assert.equal(new Set(r.players.map((p) => p.name)).size, 5);
});
