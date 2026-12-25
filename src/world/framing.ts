/** The shots, and how far back to stand so that everybody fits. Kept apart from the stage so it can be tested. */
import type { ShotId } from "./director";

export type Point = readonly [number, number, number];

export interface Lens {
  /** Tangent of half the vertical field of view. */
  half: number;
  aspect: number;
  /** How much of the screen the panels leave clear, 0 to 1. */
  freeWidth: number;
  freeHeight: number;
}
/** Half a person with a drum, and how tall they are in a hat, or in feathers. */
const HALF_WIDE = 0.46;
const TALL = 2.05;
const FEATHERED = 2.55;

const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Point): Point => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Everything of these people that has to be in the picture. */
export function outline(feet: Point[], feathers: boolean): Point[] {
  return feet.flatMap(([x, y, z]) =>
    [-HALF_WIDE, HALF_WIDE].flatMap((dx): Point[] => [
      [x + dx, y, z + 0.3],
      [x + dx, y + (feathers ? FEATHERED : TALL), z],
    ]),
  );
}
/** Which way is right and up for a camera standing towards `from` and looking back. */
export function axes(from: Point): { back: Point; right: Point; up: Point } {
  const back = unit(from);
  const right = unit([back[2], 0, -back[0]]);
  const up: Point = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ];
  return { back, right, up };
}
/** The shortest distance from `look`, back along `from`, that gets every point into the clear part of the screen. */
export function distanceToFit(points: Point[], look: Point, from: Point, lens: Lens): number {
  const { back, right, up } = axes(from);
  const across = lens.half * lens.aspect * lens.freeWidth;
  const down = lens.half * lens.freeHeight;
  let distance = 0;
  for (const p of points) {
    const q: Point = [p[0] - look[0], p[1] - look[1], p[2] - look[2]];
    distance = Math.max(distance, dot(q, back) + Math.abs(dot(q, right)) / across, dot(q, back) + Math.abs(dot(q, up)) / down);
  }
  return distance;
}

export interface Framing {
  /** Relative to the front of the band. */
  look: [number, number, number];
  /** Which way to stand back. During a gig that's far enough for the whole band, times `room`. */
  from?: [number, number, number];
  room?: number;
  /** Elsewhere, half of what must stay in view, in metres. */
  wide?: number;
  tall?: number;
  /** Or exactly where to stand. */
  eye?: [number, number, number];
  /** Metres a second, for a camera that never quite stops. */
  drift?: [number, number, number];
  fov?: number;
  /** How shallow the focus is. 0 keeps everyone sharp. */
  shallow?: number;
}
/** Close-ups that follow one person are worked out on the day, in stage.ts. */
export const SHOTS: Partial<Record<ShotId, Framing>> = {
  front: { look: [0, 1.62, -2], from: [0.1, 0.035, 1], room: 1.07, drift: [-0.1, 0.015, -0.03] },
  left: { look: [0, 1.62, -2.1], from: [-0.4, 0.05, 1], room: 1.08, drift: [0.12, 0.02, 0] },
  right: { look: [0, 1.5, -2.2], from: [0.4, 0.12, 1], room: 1.08, wide: 3.7, tall: 1.9, drift: [-0.12, 0, 0] },
  high: { look: [0, 1.5, -2.8], from: [0.2, 0.42, 1], room: 1.1, drift: [-0.12, 0.06, 0] },
  hush: { look: [0, 1.45, -1.4], from: [0.04, 0.03, 1], room: 1 },
  crane: { look: [0, 2, -3.6], from: [0.12, 0.5, 1], room: 1.25, drift: [0, 0.5, 0.35] },
  side: { look: [-0.7, 1.32, -2.6], eye: [3.5, 1.5, 1.35], fov: 40, shallow: 0.75, drift: [0, 0, -0.2] },
  shoulder: { look: [0.4, 1.2, -1.6], eye: [-3.62, 1.92, 3.05], fov: 38, shallow: 0.8, drift: [0.07, 0, -0.05] },
};
