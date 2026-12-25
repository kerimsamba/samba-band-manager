import assert from "node:assert/strict";
import { test } from "node:test";
import { Pace } from "../src/world/pace";

/** A minute on a machine whose frames take `ms(sharpness)`. Gives back every sharpness it tried. */
const run = (ms: (sharpness: number) => number) => {
  const pace = new Pace();
  const tried = [1];
  for (let t = 0; t < 60;) {
    const dt = ms(pace.sharpness) / 1000;
    t += dt;
    if (pace.tick(dt)) tried.push(+pace.sharpness.toFixed(3));
  }
  return tried;
};
/** Time on each frame for the pixels, plus some that has nothing to do with them. */
const machine = (pixels: number, rest: number) => (sharpness: number) => pixels * sharpness ** 2 + rest;

test("a smooth game is left alone, and so is a brief hitch", () => {
  assert.deepEqual(run(machine(10, 6)), [1]);
  let frames = 0;
  assert.deepEqual(
    run(() => (++frames > 300 && frames <= 312 ? 60 : 16)),
    [1],
  );
});

test("a slow machine gets a softer picture until it's smooth, and no softer", () => {
  assert.deepEqual(run(machine(20, 4)), [1, 0.8]);
  assert.deepEqual(run(machine(30, 6)), [1, 0.8, 0.64]);
  // Never worse than about half, however slow.
  assert.deepEqual(run(machine(200, 5)), [1, 0.8, 0.64, 0.512]);
});

test("pausing doesn't make a slow machine look fast", () => {
  const pace = new Pace();
  let changed = false;
  for (let i = 0; i < 600; i++) {
    changed ||= pace.tick(1 / 25);
    for (let paused = 0; paused < 5; paused++) pace.tick(0);
  }
  assert.ok(changed);
});

test("when fewer pixels don't help, the sharp picture comes back for good", () => {
  assert.deepEqual(
    run(() => 1000 / 30),
    [1, 0.8, 0.64, 1],
  );
});
