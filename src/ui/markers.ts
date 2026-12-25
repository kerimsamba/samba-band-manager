/** Keeps the markers over lost players far enough apart to tap. Kept apart from the page so it can be tested. */
export interface Mark {
  id: number;
  x: number;
  y: number;
}
/** How much room a marker and its name need. */
export const WIDE = 92;
export const TALL = 96;
/** How close a marker's middle can be to the side of the screen. */
export const EDGE = 40;

/** How finely to look for a free spot further down. */
const STEP = 12;

export class Markers {
  /** How far each marker was moved last time. */
  private moved = new Map<number, number>();

  /**
   * Marks in the order people got lost. The first stays over its player, and later ones step aside for it.
   * If there's no room left above `floor` they share a spot, and the one behind shows when the front one is tapped.
   */
  place(marks: Mark[], width: number, floor: number): Mark[] {
    const done: Mark[] = [];
    for (const m of marks) {
      const x = Math.max(EDGE, Math.min(width - EDGE, m.x));
      const before = this.moved.get(m.id) ?? 0;
      // Whichever free spot is closest, but don't hop from side to side as the camera sways.
      const cost = (at: number) => Math.abs(at - x) - (Math.sign(at - x) === Math.sign(before) ? WIDE / 2 : 0);
      const spotAt = (y: number) => {
        const near = done.filter((d) => Math.abs(d.y - y) < TALL - 0.01);
        const free = (at: number) => at >= EDGE && at <= width - EDGE && near.every((d) => Math.abs(d.x - at) >= WIDE - 0.01);
        if (free(x)) return { ...m, x, y };
        const [at] = near
          .flatMap((d) => [d.x - WIDE, d.x + WIDE])
          .filter(free)
          .sort((a, b) => cost(a) - cost(b));
        return at === undefined ? null : { ...m, x: at, y };
      };
      // A phone has room for about three across, so look further down too, but never over the buttons.
      let spot = spotAt(m.y);
      for (let y = m.y + STEP; !spot && y <= floor; y += STEP) spot = spotAt(y);
      done.push(spot ?? { ...m, x });
    }
    this.moved = new Map(done.map((d, i) => [d.id, d.x - marks[i].x]));
    return done;
  }
}
