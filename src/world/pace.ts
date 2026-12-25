/**
 * Keeps the game smooth on slower machines by drawing fewer pixels when frames come late.
 * Kept apart from the stage so it can be tested.
 */

/** Seconds to watch before judging. */
const WINDOW = 2;
/** Slower than this for two windows running and the picture gets softer. */
const SMOOTH = 50;
const STEP = 0.8;
const LEAST = 0.5;

export class Pace {
  /** How much of the usual sharpness to draw at. */
  sharpness = 1;
  private frames = 0;
  private since = 0;
  private slow = 0;
  /** Frames a second before the first step down. */
  private before = 0;
  private settled = false;

  /** Count a frame. True when `sharpness` has just changed. */
  tick(dt: number) {
    // No time passes while the game is paused, so those frames say nothing.
    if (this.settled || dt <= 0) return false;
    this.frames++;
    this.since += dt;
    if (this.since < WINDOW) return false;
    const fps = this.frames / this.since;
    this.frames = this.since = 0;
    this.slow = fps < SMOOTH ? this.slow + 1 : 0;
    if (this.slow < 2) return false;
    this.slow = 0;
    if (this.sharpness === 1) this.before = fps;
    // Two steps down is well under half the pixels. If that didn't help, pixels aren't what's slow:
    // a phone saving its battery runs at 30 whatever we do, so give the sharpness back.
    else if (this.sharpness <= STEP * STEP + 1e-6 && fps < this.before * 1.1) {
      this.sharpness = 1;
      this.settled = true;
      return true;
    }
    if (this.sharpness * STEP < LEAST) {
      this.settled = true;
      return false;
    }
    this.sharpness *= STEP;
    return true;
  }
}
