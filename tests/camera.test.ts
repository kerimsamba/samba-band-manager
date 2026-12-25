import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { CALL_IDS, type CallId } from "../src/game/data";
import { Director, isWide, OPENING, type Cue, type ShotId } from "../src/world/director";
import { axes, distanceToFit, outline, SHOTS, type Point } from "../src/world/framing";

const cue = (more: Partial<Cue> = {}): Cue => ({
  stage: "playing",
  beat: 0,
  progress: 0,
  call: "push",
  lost: false,
  hushed: false,
  landed: false,
  calm: false,
  since: 60,
  ...more,
});
/** Four calls of eight bars at 60 frames a second, with somebody losing the beat now and then. */
function* gig(calm = false, lostAt = (_beat: number) => false) {
  const director = new Director();
  director.start(calm);
  let was: ShotId = director.shot;
  const calls: CallId[] = ["push", "hold", "break", "feature"];
  for (let frame = 0; frame < 4 * 32 * 27; frame++) {
    const beat = frame / 27;
    const progress = (beat % 32) / 32;
    const call = calls[Math.floor(beat / 32)];
    const c = cue({ beat, progress, call, calm, lost: lostAt(beat), hushed: call === "break" && progress >= 0.75 });
    const ruling = director.direct(c);
    yield { ...c, ...ruling, was };
    was = ruling.shot;
  }
}

test("the camera only cuts on a downbeat, unless somebody needs tapping", () => {
  let cuts = 0;
  for (const f of gig()) {
    if (!f.cut) continue;
    cuts++;
    assert.ok(f.beat % 4 < 1 / 20, `cut at beat ${f.beat}`);
  }
  assert.ok(cuts >= 8, `only ${cuts} cuts in four calls`);
});

test("when somebody loses the beat, everyone is in shot at once and until they're back", () => {
  let hurried = 0;
  for (const f of gig(false, (beat) => beat % 11 > 6)) {
    if (!f.lost) continue;
    assert.ok(isWide(f.shot) && f.shot !== "aerial" && f.shot !== "crane", `${f.shot} at beat ${f.beat}`);
    if (!isWide(f.was)) {
      hurried++;
      assert.ok(f.cut, "it should jump there, not drift");
    }
  }
  assert.ok(hurried > 0, "nobody was lost during a close-up, so this proved nothing");
});

test("the camera is still while the player counts the band back in", () => {
  let still = 0;
  for (const f of gig()) {
    if (f.still) still++;
    assert.equal(f.still, f.call === "break" && f.progress >= 0.875, `beat ${f.beat}`);
    if (f.hushed && f.progress > 0.76) assert.ok(!f.cut, "no cuts in the silence");
  }
  assert.ok(still > 0);
});

test("less motion means no cuts, no close-ups and no flying in", () => {
  for (const f of gig(true, (beat) => beat % 11 > 6)) assert.ok(!f.cut && isWide(f.shot), f.shot);
  const director = new Director();
  director.start(true);
  assert.equal(director.direct(cue({ stage: "ready", since: 0, call: null, calm: true })).shot, "front");
  // Even when somebody's lost while the camera is up on the crane.
  director.direct(cue({ beat: 4, landed: true, calm: true }));
  assert.deepEqual(director.direct(cue({ beat: 5, lost: true, calm: true })), { shot: "front", cut: false, still: false });
});

test("the opening ends by itself, or as soon as anyone touches anything", () => {
  const director = new Director();
  director.start(false);
  const ready = (since: number) => director.direct(cue({ stage: "ready", call: null, since })).shot;
  assert.equal(ready(0.1), "aerial");
  assert.equal(ready(OPENING + 0.1), "front");
  director.start(false);
  assert.equal(ready(0.1), "aerial");
  director.skip();
  assert.equal(ready(0.2), "front");
  director.start(false);
  assert.equal(director.direct(cue({ stage: "count", since: 0.2 })).shot, "front");
});

test("every call gets its share of close-ups", () => {
  const seen = new Map<CallId, Set<ShotId>>(CALL_IDS.map((c) => [c, new Set()]));
  for (const f of gig()) if (!isWide(f.shot)) seen.get(f.call!)!.add(f.shot);
  for (const [call, shots] of seen) assert.ok(shots.size > 0, `${call} never gets a close-up`);
});

/** Where the 16 places in the band are, as in stage.ts. */
const place = (slot: number): Point => [((slot % 4) - 1.5) * 1.42, 0, -Math.floor(slot / 4) * 1.62];
const LENSES = [
  { half: Math.tan((34 * Math.PI) / 360), aspect: 16 / 9, freeWidth: 1, freeHeight: 0.68 },
  { half: Math.tan((34 * Math.PI) / 360), aspect: 4 / 3, freeWidth: 1, freeHeight: 0.6 },
  { half: Math.tan((50 * Math.PI) / 360), aspect: 390 / 844, freeWidth: 1, freeHeight: 0.5 },
];
test("in every wide shot the whole band is in the clear part of the screen, and sharp", () => {
  const bands = [[0], [3], [0, 3], [12, 3], [5, 6, 9], Array.from({ length: 16 }, (_, i) => i)];
  const wide = (Object.keys(SHOTS) as ShotId[]).filter(isWide);
  assert.deepEqual(wide.sort(), ["crane", "front", "high", "hush", "left", "right"]);
  for (const id of wide) {
    const shot = SHOTS[id]!;
    assert.ok(!shot.shallow, `${id} is out of focus somewhere`);
    assert.ok(shot.room! >= 1, `${id} is too tight`);
    for (const lens of LENSES)
      for (const slots of bands)
        for (const feathers of [false, true]) {
          const points = outline(slots.map(place), feathers);
          const d = shot.room! * distanceToFit(points, shot.look, shot.from!, lens);
          const { back, right, up } = axes(shot.from!);
          for (const p of points) {
            const q = p.map((v, i) => v - shot.look[i]);
            const along = (a: Point) => q[0] * a[0] + q[1] * a[1] + q[2] * a[2];
            const depth = d - along(back);
            assert.ok(depth > 0.3, `${id}: somebody is behind the camera`);
            assert.ok(Math.abs(along(right)) <= depth * lens.half * lens.aspect * lens.freeWidth + 1e-6, `${id}: off the side`);
            assert.ok(Math.abs(along(up)) <= depth * lens.half * lens.freeHeight + 1e-6, `${id}: off the top or bottom`);
          }
        }
  }
});

test("the Blender models are whole: real numbers, facing somewhere, pointing at points that exist", () => {
  const dir = new URL("../src/models/", import.meta.url);
  const packs = readdirSync(dir).filter((f) => f.endsWith(".pack"));
  // Everything comes in two weights.
  assert.equal(packs.length, 18);
  for (const file of packs) {
    const raw = inflateSync(readFileSync(new URL(file, dir)));
    const data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) as ArrayBuffer;
    const length = new DataView(data).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length)));
    for (const [name, p] of Object.entries<Record<string, number> & { lo: number[]; size: number[] }>(head.parts)) {
      const where = `${file} ${name}`;
      assert.ok([...p.lo, ...p.size].every(Number.isFinite), where);
      const index = new Uint16Array(data, 4 + length + p.index, p.t * 3);
      assert.ok(p.t > 0 && index.every((i) => i < p.n), `${where}: a triangle points at nothing`);
      if (p.weights === undefined) continue;
      const weights = new Uint8Array(data, 4 + length + p.weights, p.n * 4);
      for (let i = 0; i < p.n; i++) {
        const sum = weights[i * 4] + weights[i * 4 + 1] + weights[i * 4 + 2] + weights[i * 4 + 3];
        assert.equal(sum, 255, `${where}: point ${i} would drift off its bones`);
      }
    }
  }
});
