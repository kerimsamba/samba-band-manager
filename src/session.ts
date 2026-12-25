/** Runs a gig: keeps the rules, the music and the player's calls on the same downbeat. */
import { loopsPerPhrase } from "./audio/fit";
import type { Cell, Music } from "./audio/music";
import { bandLevel } from "./game/band";
import { gigById, MAX_LEVEL, type CallId } from "./game/data";
import {
  beginPhrase,
  breakWindow,
  canCall,
  cue,
  drifting,
  judge,
  landBreak,
  musicLevel,
  startLive,
  tick,
  TICKS,
  type Landing,
  type Live,
} from "./game/live";
import type { Run } from "./game/run";

export type Moment =
  | { kind: "phrase"; call: CallId }
  | { kind: "landing"; landing: Landing }
  | { kind: "cue"; player: number }
  | { kind: "level"; level: number }
  | { kind: "finish" };

let made = 0;
export class GigSession {
  readonly id = ++made;
  live: Live;
  stage: "ready" | "count" | "playing" | "done" = "ready";
  /** The call that starts at the next downbeat can't be changed any more. */
  locked = false;
  level: number;
  autoWhistle = false;
  private home: number;
  private cell: Cell | null = null;
  private following: Cell | null = null;
  private listeners = new Set<() => void>();
  private pressed: number | null = null;
  private finishedAt = 0;
  onMoment: (m: Moment) => void = () => {};
  version = 0;

  constructor(
    run: Run,
    private music: Music,
  ) {
    this.live = startLive(gigById(run.gig), structuredClone(run), { ...run.rng }, run.bonus);
    this.home = this.level = bandLevel(run);
    music.jam(this.level);
    for (const l of [this.level + 1, this.level - 1]) if (l >= 1 && l <= MAX_LEVEL) void music.load(l);
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = () => this.version;
  private changed() {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  choose(call: CallId) {
    const { live } = this;
    if (this.stage === "done" || this.locked || !canCall(live, call)) return;
    if (live.phrase + 1 >= live.gig.route.length) return;
    live.next = call;
    if (this.stage === "ready") {
      const loop = this.music.best(this.level);
      if (!loop) return;
      const at = this.music.endJam();
      const beat = loop.duration / loop.beats;
      const beats = 4;
      this.music.fx("whistle", at, 0.5);
      this.music.scheduleCount(at, beat, beats);
      this.stage = "count";
      this.locked = true;
      this.following = this.scheduleAt(at + beat * beats);
    }
    this.changed();
  }
  private scheduleAt(at: number): Cell | null {
    const loop = this.music.best(this.level);
    if (!loop) return null;
    return this.music.schedule(loop, at, loopsPerPhrase(loop.duration));
  }

  /** 0 to 1 through the current phrase. */
  progress(): number {
    if (!this.cell) return 0;
    const { start, end } = this.cell;
    return Math.max(0, Math.min(1, (this.music.now() - start) / (end - start)));
  }
  /** When the next stretch begins, if it has been decided. */
  get startsAt(): number | null {
    return this.following?.start ?? null;
  }
  /** Seconds until the band has to come back in, or null when no break is waiting. */
  untilTheOne(): number | null {
    return this.live.pending && this.cell ? this.cell.end - this.music.now() : null;
  }
  get beatLength() {
    const loop = (this.cell ?? this.following)?.loop;
    return loop ? loop.duration / loop.beats : 0.55;
  }
  /** True for the two silent bars, when the whistle is live. */
  get hushed(): boolean {
    return this.live.pending && this.progress() >= 0.75;
  }

  cue(id: number): boolean {
    if (!cue(this.live, id)) return false;
    this.music.fx("cue", 0, 0.8);
    this.onMoment({ kind: "cue", player: id });
    this.changed();
    return true;
  }
  /** One button: the whistle in a break, otherwise a look at whoever has been lost longest. */
  press() {
    const left = this.untilTheOne();
    if (this.hushed && left !== null) {
      // Presses long before the one are nerves, not decisions.
      if (left > this.beatLength * 0.9 && left > breakWindow(this.live) * 1.5) return;
      this.pressed = -left;
      this.land(judge(this.live, this.pressed));
      return;
    }
    const lost = drifting(this.live).sort((a, b) => a.at - b.at)[0];
    if (lost) this.cue(lost.player);
  }
  private land(landing: Landing) {
    const { live, music } = this;
    landBreak(live, landing);
    const beat = this.beatLength;
    if (landing === "miss") {
      music.fx("clatter", 0, 0.9);
      music.stumble(beat * 5);
    } else {
      music.fx("crash", 0, landing === "perfect" ? 0.8 : 0.5);
      music.fx("cheer", 0, landing === "perfect" ? 0.85 : 0.5);
      if (landing === "perfect") music.fx("whistle", 0, 0.45);
    }
    this.onMoment({ kind: "landing", landing });
    this.changed();
  }

  /** Call every frame. */
  update() {
    const { live, music } = this;
    music.update();
    if (this.stage === "ready" || this.stage === "done") return;
    const heard = music.now();

    if (this.cell) {
      const { start, end } = this.cell;
      const per = (end - start) / TICKS;
      let ticked = false;
      while (live.tick < TICKS && heard >= start + (live.tick + 1) * per) {
        tick(live);
        ticked = true;
      }
      if (ticked) this.changed();

      // Decide what follows just before it has to be scheduled.
      if (!this.locked && music.ahead() >= end - Math.max(0.35, 0.05 * music.speed)) {
        this.locked = true;
        if (live.phrase + 1 < live.gig.route.length) {
          const level = musicLevel(live, this.home, MAX_LEVEL);
          if (level !== this.level) {
            this.level = level;
            this.onMoment({ kind: "level", level });
          }
          this.following = this.scheduleAt(end);
        } else if (!live.pending) {
          music.fx("boom", end, 0.9);
          music.fx("crash", end, 0.7);
          music.fx("cheer", end, 0.9);
        }
        this.changed();
      }
      if (heard < end) return;
      if (live.pending) {
        if (this.autoWhistle) this.land("good");
        else if (heard > end + breakWindow(live)) this.land("miss");
        else return;
      }
    } else if (this.following && heard < this.following.start) return;

    // A new downbeat.
    if (!beginPhrase(live)) {
      this.cell = null;
      this.stage = "done";
      this.finishedAt = performance.now();
      this.onMoment({ kind: "finish" });
      this.changed();
      return;
    }
    this.stage = "playing";
    this.cell = this.following;
    this.following = null;
    this.locked = false;
    this.pressed = null;
    if (this.cell && live.pending) {
      const { start, end } = this.cell;
      const from = start + (end - start) * 0.75;
      const beat = this.beatLength;
      music.mute(this.cell, from);
      music.scheduleBreak(from, beat);
      const middle = start + (end - start) * 0.875;
      music.scheduleCount(middle, beat, Math.round((end - middle) / beat));
    }
    this.onMoment({ kind: "phrase", call: live.call! });
    this.changed();
  }
  get sinceFinish() {
    return this.stage === "done" ? (performance.now() - this.finishedAt) / 1000 : 0;
  }
  leave() {
    this.music.jam(null);
    this.music.dropQueued();
    const at = this.music.ahead() + 0.05;
    for (const c of [this.cell, this.following]) if (c && c.end > at) this.music.stop(c, Math.max(at, c.start));
  }
}
