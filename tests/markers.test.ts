import assert from "node:assert/strict";
import { test } from "node:test";
import { EDGE, Markers, TALL, WIDE, type Mark } from "../src/ui/markers";

const apart = (marks: Mark[]) =>
  marks.every((a, i) => marks.slice(i + 1).every((b) => Math.abs(a.x - b.x) >= WIDE - 0.1 || Math.abs(a.y - b.y) >= TALL));

test("lost players one behind the other can both be tapped", () => {
  const [first, second] = new Markers().place(
    [
      { id: 7, x: 600, y: 200 },
      { id: 2, x: 606, y: 185 },
    ],
    1280,
  );
  assert.equal(first.x, 600, "whoever was lost first stays put");
  assert.ok(apart([first, second]));
  assert.ok(Math.abs(second.x - 606) <= WIDE, "and the other is only just beside them");
});

test("markers with room to themselves stay over their players", () => {
  const marks = [
    { id: 1, x: 300, y: 200 },
    { id: 2, x: 300 + WIDE, y: 200 },
    { id: 3, x: 300, y: 200 + TALL },
  ];
  assert.deepEqual(new Markers().place(marks, 1280), marks);
});

test("anywhere on a phone, up to six stay apart and on the screen", () => {
  for (let x = 0; x <= 390; x += 13)
    for (let gap = -40; gap <= 40; gap += 8)
      for (const count of [2, 3, 4, 5, 6]) {
        const marks = Array.from({ length: count }, (_, id) => ({ id, x: x + id * gap, y: 200 + id * 6 }));
        const placed = new Markers().place(marks, 390);
        assert.ok(
          placed.every((m) => m.x >= EDGE && m.x <= 390 - EDGE),
          JSON.stringify(placed),
        );
        assert.ok(apart(placed), JSON.stringify({ marks, placed }));
      }
});

test("a marker goes back over its player as soon as there's room", () => {
  const markers = new Markers();
  const first = { id: 1, x: 600, y: 200 };
  assert.notEqual(markers.place([first, { id: 2, x: 610, y: 200 }], 1280)[1].x, 610);
  assert.equal(markers.place([first, { id: 2, x: 500, y: 200 }], 1280)[1].x, 500);
  assert.equal(markers.place([{ id: 2, x: 610, y: 200 }], 1280)[0].x, 610);
});

test("a marker doesn't hop from side to side as the camera sways", () => {
  const markers = new Markers();
  const sides = new Set<number>();
  for (let i = 0; i < 200; i++) {
    const [first, second] = markers.place(
      [
        { id: 1, x: 640, y: 200 },
        { id: 2, x: 640 + Math.sin(i / 9) * 18, y: 190 },
      ],
      1280,
    );
    sides.add(Math.sign(second.x - first.x));
  }
  assert.equal(sides.size, 1);
});
