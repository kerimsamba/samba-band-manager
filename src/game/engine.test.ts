import assert from "node:assert/strict";
import test from "node:test";
import {
  INSTRUMENTS,
  SEASON_WEEKS,
  CHRISTMAS_BUSK_ID,
  advanceWeek as advanceWeeklyEvents,
  answerBand,
  finishPlanning,
  isPlanning,
  assignAttendees,
  bookGig,
  createGame,
  getReadiness,
  loadGame,
  recruit,
  rehearse,
  resolveGig as resolveGigEvent,
  setRehearsal,
  trainMember,
  unbookGig,
  upgrade,
  weeklyCost,
} from "./engine";

import {
  TUNES,
  MIN_SETLIST,
  MAX_SETLIST,
  assessSetlist,
  getUnlockedTunes,
  getDefaultSetlist,
  getSetlistDuration,
  getBandAbility,
  validateSetlist,
} from "./repertoire";

// Existing scenario helpers explicitly finish the planning turn before events.
const resolveGig: typeof resolveGigEvent = (state, id, choices) =>
  resolveGigEvent(finishPlanning(state), id, choices);
const advanceWeek: typeof advanceWeeklyEvents = (state) =>
  advanceWeeklyEvents(finishPlanning(state));

const choices = {
  approach: "steady" as const,
  cue: "tighten" as const,
  finale: "classic" as const,
};

test("starts with a balanced roster and a deterministic booked hero gig", () => {
  const a = createGame(17);
  const b = createGame(17);
  assert.deepEqual(a, b);
  assert.equal(a.bank, 2400);
  assert.equal(a.gigs[0].name, "Kelvingrove Community Social");
  assert.equal(a.gigs[0].booked, true);
  const counts = INSTRUMENTS.map(
    (instrument) => a.members.filter((m) => m.instrument === instrument).length,
  );
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
});

test("enforces day conflicts and due gig order", () => {
  const state = createGame(4);
  const offer = state.gigs.find((g) => !g.booked)!;
  assert.throws(() => unbookGig(state, state.gigs[0].id), /due gig/i);
  const booked = bookGig(state, offer.id);
  const conflict = { ...offer, id: "conflicting-offer", booked: false };
  assert.throws(
    () => bookGig({ ...booked, gigs: [...booked.gigs, conflict] }, conflict.id),
    /already have/i,
  );
  assert.equal(
    unbookGig(booked, offer.id).gigs.find((g) => g.id === offer.id)?.booked,
    false,
  );
  assert.throws(() => advanceWeek(state), /resolve all booked/i);
});

test("rehearsal is an £80 once-per-week action", () => {
  const state = createGame(5);
  const after = rehearse(state);
  assert.equal(after.bank, state.bank - 80);
  assert.throws(() => rehearse(after), /already rehearsed/i);
});

test("resolving a booked due gig records one result and removes it", () => {
  let state = createGame(33);
  const gig = state.gigs[0];
  const readiness = getReadiness(state, gig);
  assert.ok(readiness.coverage > 0.5);
  const resolved = resolveGig(state, gig.id, choices);
  state = resolved.state;
  assert.equal(state.history.length, 1);
  assert.equal(
    state.gigs.some((g) => g.id === gig.id),
    false,
  );
  assert.equal(state.totalGigs, 1);
  assert.equal(
    new Set(resolved.result.attendeeIds).size,
    resolved.result.attendeeIds.length,
  );
  assert.throws(() => resolveGig(state, gig.id, choices), /not found/i);
});

test("advance progresses training, costs weekly upkeep and creates future offers", () => {
  const state = createGame(9);
  const resolved = resolveGig(state, state.gigs[0].id, choices).state;
  const next = advanceWeek(resolved);
  assert.equal(next.week, 2);
  assert.equal(next.bank, resolved.bank - 150);
  assert.ok(next.gigs.some((g) => g.week === 2));
});

test("malformed saves are rejected", () => {
  assert.equal(loadGame(null), null);
  assert.equal(loadGame('{"version":2}'), null);
  assert.ok(loadGame(JSON.stringify(createGame(81))));
  const malformed = createGame(82);
  malformed.gigs[0].requirements = { Primeira: -4 };
  assert.equal(loadGame(JSON.stringify(malformed)), null);
  const malformedMember = createGame(83);
  malformedMember.members[0].status = "training";
  delete malformedMember.members[0].trainingInstrument;
  assert.equal(loadGame(JSON.stringify(malformedMember)), null);
  const malformedEvent = createGame(84);
  malformedEvent.events[0].type = "wat" as never;
  assert.equal(loadGame(JSON.stringify(malformedEvent)), null);
  const malformedHistory = createGame(85);
  malformedHistory.history.push({} as never);
  assert.equal(loadGame(JSON.stringify(malformedHistory)), null);
});

test("training completes into the requested instrument and injuries recover", () => {
  let state = createGame(101);
  const member = state.members[0];
  state = trainMember(state, member.id, "Tamborim");
  assert.equal(state.members[0].status, "training");
  const duration = state.members[0].statusWeeks;
  state = resolveGig(state, state.gigs[0].id, choices).state;
  for (let i = 0; i < duration; i++) state = advanceWeek(state);
  assert.equal(state.members[0].instrument, "Tamborim");
  const injured = {
    ...state,
    members: state.members.map((m, i) =>
      i === 1 ? { ...m, status: "injured" as const, statusWeeks: 2 } : m,
    ),
  };
  const recovered = advanceWeek(injured);
  assert.equal(recovered.members[1].status, "injured");
  assert.equal(advanceWeek(recovered).members[1].status, "active");
});

test("weekly cost is charged once, rest restores energy, and terminal states stop actions", () => {
  let state = createGame(202);
  const beforeEnergy = state.members[0].energy;
  state = setRehearsal(state, "rest");
  state = rehearse(state);
  assert.ok(state.members[0].energy > beforeEnergy);
  state = resolveGig(state, state.gigs[0].id, choices).state;
  const next = advanceWeek(state);
  assert.ok(next.bank <= state.bank - weeklyCost(state) + 250); // a grant can offset part of the weekly charge
  const over = { ...next, gameOver: { won: true, reason: "test" } };
  assert.equal(bookGig(over, over.gigs.find((g) => !g.booked)!.id), over);
  assert.equal(setRehearsal(over, "groove"), over);
});

test("twentieth success is progress, not an early season ending", () => {
  const base = createGame(303);
  const state = {
    ...base,
    successfulGigs: 19,
    reputation: 100,
    members: base.members.map((m) => ({
      ...m,
      skill: 100,
      energy: 100,
      reliability: 100,
    })),
  };
  const resolved = resolveGig(state, state.gigs[0].id, choices);
  assert.equal(resolved.result.success, true);
  assert.equal(resolved.state.successfulGigs, 20);
  assert.equal(resolved.state.gameOver, null);
  assert.equal(advanceWeek(resolved.state).week, 2);
  assert.throws(
    () => resolveGig(resolved.state, resolved.result.gigId, choices),
    /not found/i,
  );
});

test("a deterministic manager plays all 52 weeks and finishes with the Christmas busk", () => {
  let state = createGame(606);
  let planningTurns = 0;
  for (let turn = 0; turn < SEASON_WEEKS && !state.gameOver; turn++) {
    planningTurns++;
    assert.equal(state.week, turn + 1);
    assert.ok(state.gigs.every((gig) => gig.week <= SEASON_WEEKS));
    assert.deepEqual(loadGame(JSON.stringify(state)), state);
    const nextOffer = state.gigs.find(
      (g) => !g.booked && g.week === state.week + 1,
    );
    if (nextOffer) state = bookGig(state, nextOffer.id);
    state = finishPlanning(state);
    for (const gig of state.gigs.filter(
      (g) => g.booked && g.week <= state.week,
    ))
      state = resolveGigEvent(state, gig.id, choices).state;
    if (state.gameOver) break;
    state = advanceWeek(state);
  }
  assert.equal(state.gameOver?.won, true);
  assert.equal(state.week, SEASON_WEEKS);
  assert.equal(planningTurns, SEASON_WEEKS);
  assert.ok(state.successfulGigs > 20);
  assert.equal(state.history.at(-1)?.gigId, CHRISTMAS_BUSK_ID);
  assert.equal(
    state.history.filter((result) => result.gigId === CHRISTMAS_BUSK_ID).length,
    1,
  );
  assert.deepEqual(loadGame(JSON.stringify(state)), state);
  assert.equal(advanceWeek(state), state);
});

test("secondary-instrument matching finds a complete lineup without duplicate players", () => {
  const base = createGame(41);
  const a = {
    ...base.members[0],
    id: "flex",
    instrument: "Caixa" as const,
    secondary: "Repinique" as const,
    skill: 100,
  };
  const b = {
    ...base.members[1],
    id: "single",
    instrument: "Caixa" as const,
    secondary: null,
    skill: 40,
  };
  const gig = { ...base.gigs[0], requirements: { Caixa: 1, Repinique: 1 } };
  for (const members of [
    [a, b],
    [b, a],
  ]) {
    const matching = assignAttendees(members, gig);
    assert.equal(matching.covered, 2);
    assert.equal(new Set(matching.assigned.map((m) => m.id)).size, 2);
    assert.equal(getReadiness({ ...base, members }, gig).coverage, 1);
  }
});

test("forecast is an attendee count and a percentage without changing the season RNG", () => {
  const state = createGame(73);
  const copy = structuredClone(state);
  const preview = getReadiness(state, state.gigs[0]);
  assert.ok(preview.expected > 0 && preview.expected <= state.members.length);
  assert.ok(preview.confidence >= 0 && preview.confidence <= 100);
  assert.deepEqual(getReadiness(state, state.gigs[0]), preview);
  assert.deepEqual(state, copy);
});

test("conducting has real tradeoffs and missing instruments cannot succeed", () => {
  const state = createGame(129);
  const steady = resolveGig(state, state.gigs[0].id, choices);
  const encore = resolveGig(state, state.gigs[0].id, {
    approach: "bold",
    cue: "solo",
    finale: "encore",
  });
  assert.deepEqual(steady.result.attendeeIds, encore.result.attendeeIds);
  const id = steady.result.attendeeIds[0];
  assert.ok(
    steady.state.members.find((m) => m.id === id)!.energy >
      encore.state.members.find((m) => m.id === id)!.energy,
  );
  const allCaixa = {
    ...state,
    members: state.members.map((m) => ({
      ...m,
      instrument: "Caixa" as const,
      secondary: null,
    })),
  };
  assert.equal(
    resolveGig(allCaixa, state.gigs[0].id, choices).result.success,
    false,
  );
  const tired = {
    ...state,
    members: state.members.map((m) => ({ ...m, energy: 0, skill: 20 })),
  };
  assert.ok(
    resolveGig(tired, state.gigs[0].id, {
      approach: "bold",
      cue: "solo",
      finale: "encore",
    }).result.score < steady.result.score,
  );
});

test("kit upgrades improve performance and promotion upgrades improve fan growth", () => {
  const state = createGame(303);
  const baseline = resolveGig(state, state.gigs[0].id, choices);
  const betterKit = resolveGig(
    upgrade(state, "kit"),
    state.gigs[0].id,
    choices,
  );
  const promoted = resolveGig(
    upgrade(state, "promotion"),
    state.gigs[0].id,
    choices,
  );
  assert.ok(betterKit.result.score > baseline.result.score);
  assert.ok(promoted.result.fansDelta > baseline.result.fansDelta);
  assert.equal(upgrade(state, "kit").bank, state.bank - 500);
  assert.throws(() => upgrade({ ...state, bank: 0 }, "kit"), /need/i);
});

test("valid completed games round-trip while invalid nested save data fails closed", () => {
  const state = createGame(88);
  const played = resolveGig(state, state.gigs[0].id, choices).state;
  assert.deepEqual(loadGame(JSON.stringify(played)), played);
  for (const mutate of [
    (s: typeof state) => {
      s.gigs[0].difficulty = NaN;
    },
    (s: typeof state) => {
      s.members[0].statusWeeks = -1;
    },
    (s: typeof state) => {
      s.members[0].color = "url(https://example.com)";
    },
    (s: typeof state) => {
      s.gigs.push(s.gigs[0]);
    },
    (s: typeof state) => {
      s.members[0].trait = null as never;
    },
    (s: typeof state) => {
      s.successfulGigs = 40;
    },
    (s: typeof state) => {
      s.history[0].attendeeIds.push(s.history[0].attendeeIds[0]);
    },
  ]) {
    const bad = structuredClone(played);
    mutate(bad);
    assert.equal(loadGame(JSON.stringify(bad)), null);
  }
});

test("loss conditions trigger and immutable actions preserve their input", () => {
  const state = createGame(18);
  const copy = structuredClone(state);
  resolveGig(state, state.gigs[0].id, choices);
  recruit(state, "open");
  rehearse(state);
  upgrade(state, "kit");
  assert.deepEqual(state, copy);
  const noGigs = { ...state, gigs: [] };
  assert.equal(advanceWeek({ ...noGigs, bank: -1000 }).gameOver?.won, false);
  assert.equal(
    advanceWeek({ ...noGigs, members: state.members.slice(0, 10) }).gameOver
      ?.won,
    false,
  );
});

test("weekly turns lock management until every intermediate gig is resolved", () => {
  let state = createGame(9);
  state = rehearse(state);
  const second = { ...state.gigs[0], id: "second-show", day: "Sunday" };
  state = { ...state, gigs: [...state.gigs, second] };
  assert.throws(
    () => resolveGigEvent(state, state.gigs[0].id, choices),
    /finish.*planning/i,
  );
  assert.throws(() => advanceWeeklyEvents(state), /finish.*planning/i);
  const locked = finishPlanning(state);
  assert.equal(locked.week, 1);
  assert.equal(locked.bank, state.bank);
  assert.equal(isPlanning(locked), false);
  assert.equal(finishPlanning(locked), locked);
  for (const action of [
    () => rehearse(locked),
    () => setRehearsal(locked, "rest"),
    () => recruit(locked, "open"),
    () => upgrade(locked, "kit"),
    () => trainMember(locked, locked.members[0].id, "Caixa"),
    () => bookGig(locked, locked.gigs[1].id),
    () => unbookGig(locked, locked.gigs[0].id),
  ])
    assert.throws(action, /plans are locked/i);
  const firstResult = resolveGigEvent(locked, locked.gigs[0].id, choices).state;
  assert.equal(firstResult.week, 1);
  assert.equal(firstResult.rehearsedWeek, 1);
  assert.equal(firstResult.phase, "gigs");
  assert.throws(() => advanceWeeklyEvents(firstResult), /resolve all booked/i);
  const secondResult = resolveGigEvent(firstResult, second.id, choices).state;
  assert.equal(secondResult.week, 1);
  assert.equal(secondResult.history.length, 2);
  const next = advanceWeeklyEvents(secondResult);
  assert.equal(next.week, 2);
  assert.equal(next.phase, "planning");
  assert.equal(next.rehearsedWeek, null);
  assert.equal(
    next.events.filter((e) => e.title === "Weekly running costs").length,
    1,
  );
  assert.throws(() => advanceWeeklyEvents(next), /finish.*planning/i);
  assert.equal(rehearse(next).rehearsedWeek, 2);
});

test("planning and event saves round-trip and older v2 saves remain playable", () => {
  const state = createGame(78);
  for (const saved of [state, finishPlanning(state)]) {
    assert.deepEqual(loadGame(JSON.stringify(saved)), saved);
  }
  const older = { ...state };
  delete older.phase;
  const restored = loadGame(JSON.stringify(older));
  assert.ok(restored);
  assert.equal(isPlanning(restored), true);
  assert.equal(loadGame(JSON.stringify({ ...state, phase: "unknown" })), null);
});

test("the Christmas busk is a fixed regular Community booking, never released or duplicated", () => {
  const base = createGame(93);
  const busk = base.gigs.find((gig) => gig.id === CHRISTMAS_BUSK_ID)!;
  assert.equal(busk.name, "Christmas busk");
  assert.equal(busk.type, "Community");
  assert.equal(busk.week, 52);
  assert.equal(busk.booked, true);
  assert.match(busk.location, /Glasgow/);
  assert.throws(() => unbookGig(base, busk.id), /fixed/i);
  assert.throws(() => resolveGig(base, busk.id, choices), /future/i);
  const end = { ...base, week: 52, gigs: [busk] };
  assert.throws(() => advanceWeek(end), /resolve all booked/i);
  assert.throws(() => advanceWeek({ ...end, gigs: [] }), /no week 53/i);
  const extra = { ...base.gigs[0], id: "late-random", week: 52, booked: false };
  assert.throws(
    () => bookGig({ ...base, gigs: [...base.gigs, extra] }, extra.id),
    /reserved/i,
  );
  const earlier = { ...extra, week: 51, booked: true };
  assert.throws(
    () => resolveGig({ ...end, gigs: [earlier, busk] }, busk.id, choices),
    /final gig/i,
  );
});

test("late-year turns create no offers for the finale or after the end of the year", () => {
  const base = createGame(45);
  const busk = base.gigs.find((gig) => gig.id === CHRISTMAS_BUSK_ID)!;
  let state = { ...base, week: 47, bank: 10000, gigs: [busk] };
  while (state.week < SEASON_WEEKS) {
    state = advanceWeek(state);
    assert.ok(state.gigs.every((gig) => gig.week <= SEASON_WEEKS));
    assert.deepEqual(
      state.gigs
        .filter((gig) => gig.week === SEASON_WEEKS)
        .map((gig) => gig.id),
      [CHRISTMAS_BUSK_ID],
    );
  }
  const result = resolveGig(state, busk.id, choices);
  assert.equal(result.state.gameOver?.won, true);
  assert.equal(result.state.week, SEASON_WEEKS);
});

test("active legacy saves migrate once and completed legacy games keep their conclusion", () => {
  const legacy = createGame(40);
  delete legacy.seasonWeeks;
  delete legacy.phase;
  legacy.week = 50;
  legacy.gigs = legacy.gigs.filter((gig) => gig.id !== CHRISTMAS_BUSK_ID);
  legacy.gigs.push({
    ...legacy.gigs[0],
    id: "legacy52",
    week: 52,
    booked: true,
  });
  legacy.gigs.push({
    ...legacy.gigs[0],
    id: "legacy53",
    week: 53,
    booked: false,
  });
  const migrated = loadGame(JSON.stringify(legacy))!;
  assert.ok(migrated);
  assert.equal(migrated.seasonWeeks, 52);
  assert.equal(isPlanning(migrated), true);
  assert.equal(
    migrated.gigs.filter((gig) => gig.id === CHRISTMAS_BUSK_ID).length,
    1,
  );
  assert.ok(
    migrated.gigs.every((gig) => gig.week < 52 || gig.id === CHRISTMAS_BUSK_ID),
  );
  assert.deepEqual(loadGame(JSON.stringify(migrated)), migrated);
  assert.deepEqual(
    loadGame(JSON.stringify({ ...migrated, seasonWeeks: undefined })),
    migrated,
  );
  const ended = {
    ...legacy,
    gameOver: { won: true, reason: "Twenty successful gigs completed." },
  };
  assert.deepEqual(loadGame(JSON.stringify(ended)), ended);
  assert.equal(loadGame(JSON.stringify({ ...legacy, week: 53 })), null);
});

test("new saves reject missing, changed, duplicated or bypassed finale data", () => {
  const base = createGame(51);
  const badCases = [
    { ...base, seasonWeeks: 53 },
    { ...base, week: 53 },
    { ...base, gigs: base.gigs.filter((gig) => gig.id !== CHRISTMAS_BUSK_ID) },
    {
      ...base,
      gigs: base.gigs.map((gig) =>
        gig.id === CHRISTMAS_BUSK_ID ? { ...gig, booked: false } : gig,
      ),
    },
    {
      ...base,
      gigs: base.gigs.map((gig) =>
        gig.id === CHRISTMAS_BUSK_ID ? { ...gig, week: 51 } : gig,
      ),
    },
    {
      ...base,
      gigs: [...base.gigs, { ...base.gigs[0], id: "random52", week: 52 }],
    },
    {
      ...base,
      gigs: [...base.gigs, { ...base.gigs[0], id: "random53", week: 53 }],
    },
    {
      ...base,
      gigs: [
        ...base.gigs,
        base.gigs.find((gig) => gig.id === CHRISTMAS_BUSK_ID)!,
      ],
    },
    { ...base, gameOver: { won: true, reason: "skipped finale" } },
  ];
  for (const bad of badCases) assert.equal(loadGame(JSON.stringify(bad)), null);
});

test("ten placeholder tunes unlock throughout the season and require two or three distinct choices", () => {
  assert.equal(TUNES.length, 10);
  assert.equal(new Set(TUNES.map((tune) => tune.id)).size, 10);
  assert.equal(getUnlockedTunes(1).length, 3);
  assert.equal(getUnlockedTunes(45).length, 9);
  assert.equal(getUnlockedTunes(46).length, 10);
  assert.equal(MIN_SETLIST, 2);
  assert.equal(MAX_SETLIST, 3);
  assert.ok(
    TUNES.every(
      (tune) =>
        tune.audioSrc === null &&
        tune.durationSeconds >= 10 &&
        tune.durationSeconds <= 20,
    ),
  );
  assert.equal(getSetlistDuration(getDefaultSetlist(1)), 26);
  validateSetlist(getDefaultSetlist(1), 1);
  validateSetlist(
    TUNES.slice(0, 3).map((tune) => tune.id),
    1,
  );
  for (const ids of [
    [],
    ["mocidade"],
    ["mocidade", "mocidade"],
    ["missing", "mocidade"],
    ["mocidade", "salgueiro"],
    TUNES.slice(0, 4).map((tune) => tune.id),
    null,
    "mocidade",
  ])
    assert.throws(() => validateSetlist(ids, 1));
  const base = createGame(21);
  assert.throws(
    () =>
      resolveGig(base, base.gigs[0].id, {
        ...choices,
        setlist: ["mocidade", "salgueiro"],
      }),
    /unlocks/i,
  );
  assert.deepEqual(
    resolveGig(base, base.gigs[0].id, choices).result.setlist,
    getDefaultSetlist(1),
  );
});

test("overreaching repertoire lowers score and morale using actual attending players", () => {
  const base = createGame(303);
  const state = {
    ...base,
    week: 46,
    morale: 76,
    members: base.members.map((member) => ({
      ...member,
      skill: 70,
      reliability: 100,
      energy: 100,
      morale: 76,
    })),
  };
  const easy = resolveGig(state, state.gigs[0].id, {
    ...choices,
    setlist: ["mocidade", "mangueira"],
  });
  const hard = resolveGig(state, state.gigs[0].id, {
    ...choices,
    setlist: ["grande-rio", "unidos-de-padre-miguel"],
  });
  assert.deepEqual(easy.result.attendeeIds, hard.result.attendeeIds);
  assert.equal(hard.result.success, true);
  assert.ok(hard.result.score < easy.result.score);
  assert.ok(hard.state.morale < state.morale);
  assert.ok(hard.result.moraleDelta! < 0);
  assert.ok(hard.state.morale < easy.state.morale);
  for (const id of hard.result.attendeeIds) {
    const before = state.members.find((member) => member.id === id)!;
    assert.ok(
      hard.state.members.find((member) => member.id === id)!.morale <
        before.morale,
    );
  }
  assert.equal(
    hard.result.bandAbility,
    getBandAbility(
      state.members.filter((member) =>
        hard.result.attendeeIds.includes(member.id),
      ),
    ),
  );
  assert.equal(hard.result.repertoireDifficulty, 88);
  assert.equal(
    hard.result.repertoirePenalty,
    assessSetlist(hard.result.setlist!, hard.result.bandAbility!).scorePenalty,
  );
  const mixed = resolveGig(state, state.gigs[0].id, {
    ...choices,
    setlist: ["mocidade", "unidos-de-padre-miguel"],
  });
  assert.ok(mixed.result.repertoireDifficulty! < 70);
  assert.ok(mixed.result.repertoirePenalty! > 0);
  assert.ok(mixed.result.score < easy.result.score);
  assert.ok(mixed.result.moraleDelta! < 0);
  const missedExperts = {
    ...state,
    members: state.members.map((member) =>
      hard.result.attendeeIds.includes(member.id)
        ? member
        : { ...member, skill: 100 },
    ),
  };
  const attended = resolveGig(missedExperts, state.gigs[0].id, {
    ...choices,
    setlist: hard.result.setlist,
  });
  assert.deepEqual(attended.result.attendeeIds, hard.result.attendeeIds);
  assert.equal(attended.result.bandAbility, hard.result.bandAbility);
  assert.equal(attended.result.score, hard.result.score);
  const absentExpert = {
    ...state.members[0],
    id: "absent-expert",
    skill: 100,
    status: "injured" as const,
    statusWeeks: 1,
  };
  assert.equal(getBandAbility([...state.members, absentExpert]), 70);
});

test("repertoire result fields round-trip, legacy results load, invalid new fields reject", () => {
  const base = createGame(87);
  const played = resolveGig(base, base.gigs[0].id, choices).state;
  assert.deepEqual(loadGame(JSON.stringify(played)), played);
  const legacy = structuredClone(played);
  for (const key of [
    "setlist",
    "repertoireDifficulty",
    "bandAbility",
    "moraleDelta",
    "repertoirePenalty",
    "crowdReaction",
  ] as const)
    delete legacy.history[0][key];
  assert.deepEqual(loadGame(JSON.stringify(legacy)), legacy);
  for (const override of [
    { setlist: ["mocidade", "mocidade"] },
    { setlist: ["mocidade", "unidos-de-padre-miguel"] },
    { repertoireDifficulty: "hard" },
    { bandAbility: 101 },
    { moraleDelta: -101 },
    { repertoirePenalty: -1 },
    { crowdReaction: "unknown" },
  ]) {
    const bad = { ...played, history: [{ ...played.history[0], ...override }] };
    assert.equal(loadGame(JSON.stringify(bad)), null);
  }
});

test("the finale concludes a surviving year even with a scrappy set, while ordinary losses still apply", () => {
  const base = createGame(303);
  const busk = base.gigs.find((gig) => gig.id === CHRISTMAS_BUSK_ID)!;
  const state = {
    ...base,
    week: 52,
    gigs: [busk],
    members: base.members.map((member) => ({
      ...member,
      skill: 0,
      reliability: 100,
      energy: 100,
    })),
  };
  const ending = resolveGig(state, busk.id, choices);
  assert.equal(ending.result.success, false);
  assert.equal(ending.state.gameOver?.won, true);
  assert.deepEqual(loadGame(JSON.stringify(ending.state)), ending.state);
  assert.throws(
    () => resolveGig(ending.state, busk.id, choices),
    /game is over/i,
  );
  const lost = resolveGig({ ...state, bank: -1000 }, busk.id, choices);
  assert.equal(lost.state.gameOver?.won, false);
  assert.deepEqual(loadGame(JSON.stringify(lost.state)), lost.state);
  const legacy = { ...state, seasonWeeks: undefined, gigs: [] };
  const migrated = loadGame(JSON.stringify(legacy))!;
  assert.equal(migrated.gigs.length, 1);
  assert.equal(
    resolveGig(migrated, CHRISTMAS_BUSK_ID, choices).state.gameOver?.won,
    true,
  );
});

test("repertoire penalties remain visible when conducting would otherwise cap the score", () => {
  const base = createGame(303);
  const state = {
    ...base,
    week: 46,
    morale: 100,
    upgrades: { transport: 3, kit: 3, promotion: 3 },
    members: base.members.map((member) => ({
      ...member,
      skill: 75,
      reliability: 100,
      energy: 100,
      morale: 100,
    })),
  };
  const plan = {
    approach: "bold" as const,
    cue: "solo" as const,
    finale: "encore" as const,
  };
  const easy = resolveGig(state, state.gigs[0].id, {
    ...plan,
    setlist: ["mocidade", "mangueira"],
  });
  const hard = resolveGig(state, state.gigs[0].id, {
    ...plan,
    setlist: ["grande-rio", "unidos-de-padre-miguel"],
  });
  assert.equal(easy.result.score, 100);
  assert.equal(
    hard.result.score,
    easy.result.score - hard.result.repertoirePenalty!,
  );
  assert.ok(hard.result.moraleDelta! < 0);
});

test("a reply spends once, persists, and expires before the next week", () => {
  const game = createGame(17);
  const early = answerBand(game, "a");
  assert.equal(early.fans, 145);
  assert.equal(early.members[0].energy, game.members[0].energy - 12);
  assert.deepEqual(loadGame(JSON.stringify(early)), early);
  assert.throws(() => answerBand(early, "b"), /closed/);
  assert.throws(() => answerBand(finishPlanning(game), "a"), /locked/);
  assert.throws(() => answerBand({ ...game, bank: 89 }, "b"), /fund/);
  const demo = answerBand(game, "b");
  assert.equal(demo.bank, 2310);
  assert.equal(demo.reputation, 45);
  const next = advanceWeek(resolveGig(early, game.gigs[0].id, choices).state);
  assert.equal(next.reply, undefined);
  assert.throws(() => answerBand(next, "a"), /closed/);
  assert.equal(loadGame(JSON.stringify({ ...next, reply: "a" })), null);
  assert.equal(loadGame(JSON.stringify({ ...game, reply: "oops" })), null);
});

test("a successful request needs both the song and the call, door money starts at 200 fans", () => {
  const game = createGame(17);
  const plan = {
    ...choices,
    cue: "crowd" as const,
    setlist: ["mocidade", "portela"],
  };
  const play = (fans: number) =>
    resolveGig({ ...game, fans }, game.gigs[0].id, plan);
  const hit = play(199);
  const miss = resolveGig(game, game.gigs[0].id, {
    ...plan,
    setlist: undefined,
  });
  assert.ok(hit.result.success && miss.result.success);
  assert.equal(hit.result.fansDelta, miss.result.fansDelta + 20);
  const missedCall = resolveGig(game, game.gigs[0].id, {
    ...plan,
    cue: "tighten",
  });
  assert.match(missedCall.result.highlights[0], /missed/);
  assert.match(hit.result.highlights[0], /nailed/);
  assert.equal(play(200).result.pay, hit.result.pay + 33);
  assert.equal(play(1400).result.pay, hit.result.pay + 130);
  assert.deepEqual(loadGame(JSON.stringify(hit.state)), hit.state);
  const weak = {
    ...game,
    fans: 1400,
    members: game.members.map((m) => ({ ...m, skill: 1 })),
  };
  const failed = resolveGig(weak, game.gigs[0].id, plan);
  assert.equal(failed.result.success, false);
  assert.equal(failed.result.fansDelta, -8);
  assert.equal(
    failed.result.pay,
    resolveGig({ ...weak, fans: 100 }, game.gigs[0].id, plan).result.pay,
  );
});
