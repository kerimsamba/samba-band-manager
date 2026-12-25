import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { bpmFromName, fitLoop, levelFromName, loopsPerPhrase } from "../src/audio/fit";
import { BPM, RATE, renderLoop } from "../src/audio/synth";
import type { Cell, Loop, Music } from "../src/audio/music";
import { GIGS, MAX_LEVEL, STAGES } from "../src/game/data";
import { breakWindow } from "../src/game/live";
import { newRun } from "../src/game/run";
import { GigSession, type Moment } from "../src/session";

test("levels and tempos are read from file names", () => {
  assert.equal(levelFromName("../music/3-street-groove-112bpm.mp3"), 3);
  assert.equal(levelFromName("level 6 (carnival).mp3"), 6);
  assert.equal(levelFromName("samba.mp3"), null);
  assert.equal(bpmFromName("3-street-groove-112bpm.mp3"), 112);
  assert.equal(bpmFromName("3-street-groove-98.5 BPM.wav"), 98.5);
  assert.equal(bpmFromName("3-street-groove.mp3"), undefined);
});

test("an MP3's padding is trimmed so eight bars are exactly eight bars", () => {
  for (const bpm of [88, 96, 104, 112, 120, 128]) {
    const exact = 1920 / bpm;
    // Encoders add about 25 ms at the front and up to 50 ms at the back.
    const fit = fitLoop(exact + 0.072, 0.026);
    assert.equal(fit.bpm, bpm);
    assert.equal(fit.beats, 32);
    assert.ok(Math.abs(fit.duration - exact) < 1e-9);
    assert.ok(Math.abs(fit.start - 0.026) < 1e-9);
    assert.ok(fit.start + fit.duration <= exact + 0.072 + 1e-9, "never reads past the end");
  }
});

test("a phrase stays close to a quarter of a minute at any tempo", () => {
  for (let bpm = 80; bpm <= 180; bpm += 4) {
    const loop = 1920 / bpm;
    const phrase = loop * loopsPerPhrase(loop);
    assert.ok(phrase > 10 && phrase < 25, `${bpm} bpm gives ${phrase.toFixed(1)} s`);
  }
});

test("a season takes ten to twenty minutes", () => {
  const phrase = BPM.reduce((sum, bpm) => sum + 1920 / bpm, 0) / BPM.length;
  type Pick = (...n: number[]) => number;
  const route = (stage: number, pick: Pick) => pick(...GIGS.filter((g) => g.stage === stage).map((g) => g.route.length));
  const music = (pick: Pick) => (Array.from({ length: STAGES }, (_, s) => route(s, pick)).reduce((a, b) => a + b) * phrase) / 60;
  // Between gigs: a quick player spends 15 seconds, a slow one a minute and a half.
  const between = (seconds: number) => ((STAGES - 1) * seconds) / 60;
  assert.ok(music(Math.min) + between(15) > 10, `${music(Math.min).toFixed(1)} min of music`);
  assert.ok(music(Math.max) + between(90) < 20, `${music(Math.max).toFixed(1)} min of music`);
});

test("stand-in loops are exactly eight bars, get busier and never clip", () => {
  const onsets: number[] = [];
  for (const level of [1, 3, MAX_LEVEL]) {
    const { left, right } = renderLoop(level);
    assert.ok(Math.abs(left.length / RATE - 1920 / BPM[level - 1]) < 0.001);
    let peak = 0;
    let hits = 0;
    let slow = 0;
    const hop = 441;
    for (let i = 0; i + hop < left.length; i += hop) {
      let energy = 0;
      for (let k = i; k < i + hop; k++) {
        peak = Math.max(peak, Math.abs(left[k]), Math.abs(right[k]));
        energy += Math.abs(left[k]);
      }
      energy /= hop;
      if (energy > slow * 1.35 && energy > 0.012) hits++;
      slow += (energy - slow) * 0.4;
    }
    assert.ok(peak > 0.3 && peak < 1, `peak ${peak}`);
    onsets.push(hits);
  }
  assert.ok(onsets[2] > onsets[0], `onsets ${onsets}`);
});

/** A music engine with a clock the test winds by hand. */
function fakeMusic(level = 1) {
  const loop: Loop = { level, source: "stand-in", name: "", buffer: null, start: 0, duration: 16, beats: 32, bpm: 120 };
  const clock = { t: 10 };
  const played: string[] = [];
  const nothing = () => {};
  const music = {
    speed: 1,
    now: () => clock.t - 0.15, // Heard a little after it's scheduled, like a real speaker.
    ahead: () => clock.t,
    best: () => loop,
    load: async () => loop,
    jam: nothing,
    endJam: () => clock.t + 0.1,
    fx: (name: string) => played.push(name),
    schedule: (l: Loop, at: number, times: number): Cell => ({ start: at, end: at + l.duration * times, loop: l, gain: null, sources: [] }),
    stop: nothing,
    mute: nothing,
    stumble: nothing,
    update: nothing,
    scheduleBreak: nothing,
    scheduleCount: nothing,
  };
  return { music: music as unknown as Music, clock, played };
}
function session(seed = 4) {
  const fake = fakeMusic();
  const s = new GigSession(newRun(seed), fake.music);
  const moments: Moment[] = [];
  s.onMoment = (m) => moments.push(m);
  /** Run at 60 frames a second until something is true. */
  const until = (done: () => boolean, limit = 200) => {
    for (const end = fake.clock.t + limit; !done(); fake.clock.t += 1 / 60) {
      assert.ok(fake.clock.t < end, "took too long");
      s.update();
    }
  };
  return { s, moments, until, ...fake };
}

test("calls land on the downbeat and a gig runs to the end", () => {
  const { s, moments, until } = session();
  assert.equal(s.stage, "ready");
  s.choose("push");
  assert.equal(s.stage, "count");
  until(() => s.live.phrase === 0);
  assert.equal(s.live.call, "push");
  assert.ok(s.progress() < 0.01, "the call starts at the top of the phrase");
  s.choose("feature");
  s.choose("hold");
  assert.equal(s.live.call, "push", "choosing doesn't interrupt");
  until(() => s.live.phrase === 1);
  assert.equal(s.live.call, "hold", "the last choice wins");
  until(() => s.live.phrase === 2);
  assert.equal(s.live.call, "hold", "no choice means hold it");
  until(() => s.stage === "done");
  assert.equal(moments.filter((m) => m.kind === "phrase").length, s.live.gig.route.length);
  assert.equal(moments.at(-1)?.kind, "finish");
  assert.equal(s.live.tick, 32, "every tick was counted");
});

test("the whistle is judged against what the player hears", () => {
  for (const [offset, landing] of [
    [0, "perfect"],
    [-0.12, "good"],
    [0.12, "good"],
    [null, "miss"],
  ] as const) {
    const { s, moments, until, music } = session();
    s.choose("break");
    until(() => s.hushed);
    assert.ok(s.untilTheOne()! > 3.9);
    s.press();
    assert.ok(s.live.pending, "a press two bars early is ignored");
    s.live.groove = 60;
    assert.ok(breakWindow(s.live) > 0.12);
    const one = music.now() + s.untilTheOne()!;
    if (offset !== null) {
      until(() => music.now() >= one + offset);
      s.press();
    } else until(() => !s.live.pending);
    assert.deepEqual(s.live.landings, [landing], `pressed ${offset} s from the one`);
    until(() => s.live.phrase === 1);
    assert.equal(moments.filter((m) => m.kind === "landing").length, 1);
  }
});

test("breaks can land themselves for people who need that", () => {
  const { s, until } = session();
  s.autoWhistle = true;
  s.choose("break");
  until(() => s.live.phrase === 1);
  assert.deepEqual(s.live.landings, ["good"]);
});

test("one key finds whoever has been lost longest", () => {
  const { s, until } = session();
  s.choose("push");
  until(() => s.live.phrase === 0);
  const [a, b] = s.live.band.players;
  s.live.drifts = [
    { player: a.id, at: 6, until: 20, cued: false },
    { player: b.id, at: 4, until: 18, cued: false },
  ];
  s.press();
  assert.equal(s.live.caught, 0, "nobody is lost yet");
  until(() => s.live.tick >= 7);
  s.press();
  assert.deepEqual(
    s.live.drifts.map((d) => d.cued),
    [false, true],
  );
});

test("the page holds no fonts or scripts from other sites", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /https?:\/\//);
});
