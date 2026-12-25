/** Owns the long-lived parts: one audio clock, one stage, one animation loop. */
import { Music } from "./audio/music";
import type { GigSession } from "./session";
import type { Assets } from "./world/assets";
import { Stage } from "./world/stage";

const params = new URLSearchParams(location.search);
/** ?speed=8 runs gigs fast and silent. Development only, for tests. */
const speed = import.meta.env.DEV || import.meta.env.MODE === "test" ? Number(params.get("speed")) || undefined : undefined;

export class Engine {
  readonly music = new Music(speed);
  stage: Stage | null = null;
  session: GigSession | null = null;
  paused = false;
  /** Counts pauses, so a slow resume can tell that it is out of date. */
  private pauses = 0;
  private onFrame = new Set<() => void>();
  private last = 0;
  private handle = 0;

  start(canvas: HTMLCanvasElement, assets: Assets) {
    this.stage = new Stage(canvas, this.music, assets);
    const loop = (t: number) => {
      this.handle = requestAnimationFrame(loop);
      const dt = this.last ? (t - this.last) / 1000 : 0;
      this.last = t;
      if (!this.paused) {
        if (this.session) this.session.update();
        else this.music.update();
      }
      this.stage?.frame(this.paused ? 0 : dt);
      for (const fn of this.onFrame) fn();
    };
    this.handle = requestAnimationFrame(loop);
    const resize = () => this.stage?.resize();
    addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(this.handle);
      removeEventListener("resize", resize);
      this.stage?.dispose();
      this.stage = null;
    };
  }
  /** Run something after every drawn frame, such as keeping a label over a head. */
  everyFrame(fn: () => void) {
    this.onFrame.add(fn);
    return () => void this.onFrame.delete(fn);
  }
  pause() {
    this.pauses++;
    this.paused = true;
    this.music.hold();
  }
  async resume() {
    if (!this.paused) return;
    const at = this.pauses;
    await this.music.release();
    if (at === this.pauses) this.paused = false;
  }
}
export const engine = new Engine();
if (import.meta.env.DEV) Object.assign(window, { engine });
