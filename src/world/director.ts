/**
 * Decides which shot we're in, and nothing else, so the rules can be tested without a picture.
 *
 * The rules: cut only on a downbeat. Nothing moves while the player is counting the band back in.
 * If anyone loses the beat, go straight back to a shot with everybody in it, and stay there.
 */
import type { CallId } from "../game/data";

export type ShotId =
  /** The way in, over the rooftops. */
  | "aerial"
  /** Everyone in frame and in focus. */
  | "front"
  | "left"
  | "right"
  | "high"
  /** Closer, and only when there's nothing to tap. */
  | "surdos"
  | "hands"
  | "faces"
  | "side"
  | "shoulder"
  | "ahead"
  /** The silence, and what follows it. */
  | "hush"
  | "crane";
const WIDE = new Set<ShotId>(["front", "left", "right", "high", "aerial", "hush", "crane"]);
export const isWide = (shot: ShotId) => WIDE.has(shot);

export interface Cue {
  stage: "ready" | "count" | "playing" | "done";
  /** Beats, counting up. */
  beat: number;
  /** 0 to 1 through the eight bars of a call. */
  progress: number;
  call: CallId | null;
  /** Someone has lost the beat and is waiting to be tapped. */
  lost: boolean;
  /** The silent bars at the end of a break. */
  hushed: boolean;
  /** A break has just landed well. */
  landed: boolean;
  /** The player asked for less motion. */
  calm: boolean;
  /** Seconds since the gig came on screen. */
  since: number;
}
export interface Ruling {
  shot: ShotId;
  /** Jump there, rather than glide. */
  cut: boolean;
  /** Hold the camera dead still. */
  still: boolean;
}

const HOME: Record<CallId, ShotId> = { push: "front", hold: "right", break: "front", feature: "left" };
const AWAY: Record<CallId, ShotId> = { push: "left", hold: "high", break: "right", feature: "front" };
const CLOSE: Record<CallId, ShotId[]> = {
  push: ["surdos", "faces", "side"],
  hold: ["ahead", "hands", "shoulder"],
  break: ["shoulder", "surdos", "faces"],
  feature: ["hands", "faces", "side"],
};
/** Seconds the opening takes, if nobody interrupts it. */
export const OPENING = 6.5;

export class Director {
  shot: ShotId = "front";
  private bar = NaN;
  private closeUps = 0;
  private skipped = false;

  start(calm: boolean) {
    this.shot = calm ? "front" : "aerial";
    this.bar = NaN;
    this.closeUps = 0;
    this.skipped = false;
  }
  /** The player did something, so get on with it. */
  skip() {
    this.skipped = true;
  }
  direct(cue: Cue): Ruling {
    const bar = Math.floor(cue.beat / 4 + 1e-6);
    const downbeat = bar !== this.bar;
    this.bar = bar;
    const from = this.shot;
    const go = (shot: ShotId, cut = false, still = false): Ruling => {
      this.shot = shot;
      return { shot, cut: cut && shot !== from && !cue.calm, still };
    };

    if (cue.stage === "ready") return go(!cue.calm && !this.skipped && cue.since < OPENING ? "aerial" : "front");
    if (cue.stage === "count") return go("front");
    if (cue.stage === "done") return go("crane");
    // Somebody needs tapping, so show everybody at once. This is the one thing that won't wait for the bar.
    if (cue.lost) return go(isWide(from) && from !== "aerial" && from !== "crane" ? from : "front", true);
    if (cue.hushed) return go("hush", !isWide(from) && downbeat, cue.progress >= 0.875);
    if (cue.landed) return go("crane");
    if (cue.calm || !cue.call) return go(cue.call ? HOME[cue.call] : "front");
    if (!downbeat) return go(from);

    // Two bars with everyone, two up close, and again.
    const at = Math.floor(cue.progress * 8 + 0.25) % 8;
    const pair = Math.floor(at / 2);
    if (pair === 0) return go(from === "crane" && at < 2 ? "crane" : HOME[cue.call], from !== "crane");
    if (pair === 2) return go(AWAY[cue.call], true);
    if (at % 2) return go(from);
    const choices = CLOSE[cue.call];
    return go(choices[this.closeUps++ % choices.length], true);
  }
}
