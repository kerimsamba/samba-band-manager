import { bpmFromName, fitLoop, levelFromName } from "./fit";
import { stepTime } from "./patterns";
import { BPM, EFFECTS, RATE, renderEffect, renderLoop, type Effect, type Rendered } from "./synth";
import SynthWorker from "./synth.worker?worker&inline";

/** Anything dropped into src/music is picked up here when the game is built. */
const SHARED = import.meta.glob<string>("../music/*.{mp3,wav,ogg,m4a,aac,flac}", {
  query: "?url",
  import: "default",
  eager: true,
});
/** Recordings for this computer only. Git ignores the folder, and vite.config.ts keeps it out of hosted builds. */
const LOCAL = import.meta.glob<string>("../music/local/*.{mp3,wav,ogg,m4a,aac,flac}", {
  query: "?url",
  import: "default",
  eager: true,
});

export interface Loop {
  level: number;
  source: "recording" | "stand-in";
  name: string;
  buffer: AudioBuffer | null;
  start: number;
  duration: number;
  beats: number;
  bpm: number;
}
/** A stretch of scheduled music. Times are on the audio clock. */
export interface Cell {
  start: number;
  end: number;
  loop: Loop;
  gain: GainNode | null;
  sources: AudioBufferSourceNode[];
  /** Silent from here on, for a break. */
  mutedFrom?: number;
}
export interface Pulse {
  beat: number;
  beatLength: number;
  playing: boolean;
  level: number;
}

export const recordingFor = (level: number) =>
  [...Object.entries(LOCAL), ...Object.entries(SHARED)].find(([path]) => levelFromName(path) === level);

const MUTE_KEY = "sambaBandManager_muted";
const LEAD = 0.06;

export class Music {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private room: BiquadFilterNode | null = null;
  private roomGain: GainNode | null = null;
  private effects = new Map<Effect, AudioBuffer>();
  private loops = new Map<number, Promise<Loop>>();
  private ready = new Map<number, Loop>();
  private worker: Worker | null | undefined;
  private waiting = new Map<number, (r: Rendered) => void>();
  private cells: Cell[] = [];
  private jamLevel: number | null = null;
  private smooth: number | null = null;
  /** Used when there is no audio device, or when a test wants to run fast. */
  private virtual: { at: number; since: number; speed: number } | null = null;
  private held = false;
  /** Effects that are playing or lined up, and when each one starts. */
  private queued = new Map<AudioBufferSourceNode, number>();
  private stall = { raw: -1, since: 0 };
  muted = false;
  /** Called when the system takes the audio away, for a phone call say. */
  onInterrupted: () => void = () => {};

  constructor(private fast?: number) {
    if (fast) this.virtual = { at: 1, since: performance.now(), speed: fast };
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      /* Private browsing: start with sound on. */
    }
  }

  /**
   * Must be called from a click or key press, or browsers keep the sound off. If an earlier try was blocked, this one
   * can bring the sound back, which restarts the clock, so don't call it in the middle of a gig.
   */
  async unlock(): Promise<void> {
    if (this.fast) return;
    if (!this.ctx) {
      if (this.virtual) return;
      try {
        const ctx = new AudioContext({ latencyHint: "interactive" });
        const squash = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 4, attack: 0.004, release: 0.16 });
        this.master = new GainNode(ctx, { gain: this.muted ? 0 : 0.9 });
        this.roomGain = new GainNode(ctx, { gain: 0.6 });
        this.room = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 5000, Q: 0.4 });
        this.room.connect(this.roomGain).connect(squash).connect(this.master).connect(ctx.destination);
        ctx.onstatechange = () => {
          if (!this.held && (ctx.state as string) !== "running" && ctx.state !== "closed") this.onInterrupted();
        };
        this.ctx = ctx;
        for (const name of EFFECTS) this.effects.set(name, this.toBuffer([renderEffect(name)]));
      } catch {
        this.useVirtualClock();
        return;
      }
    }
    if (!(await this.wake()) || !this.virtual) return;
    for (const cell of this.cells) for (const s of cell.sources) s.stop();
    this.cells = [];
    this.virtual = null;
    this.smooth = null;
    this.stall = { raw: -1, since: performance.now() / 1000 };
  }
  /** Start the audio device, or carry on in silence if it won't. */
  private async wake(): Promise<boolean> {
    const { ctx } = this;
    if (!ctx) return false;
    await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 900))]);
    if (ctx.state === "running") return true;
    if (!this.held) this.useVirtualClock();
    return false;
  }
  private useVirtualClock() {
    if (this.virtual) return;
    this.virtual = { at: this.ctx?.currentTime ?? 1, since: performance.now(), speed: 1 };
  }

  /** The moment the scheduler should think in. */
  ahead(): number {
    if (this.virtual) {
      const v = this.virtual;
      return this.held ? v.at : v.at + ((performance.now() - v.since) / 1000) * v.speed;
    }
    return this.ctx?.currentTime ?? 0;
  }
  /** The moment being heard right now. Bluetooth speakers can be a fifth of a second behind. */
  now(): number {
    if (this.virtual || !this.ctx) return this.ahead();
    const raw = this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
    const wall = performance.now() / 1000;
    if (this.held || this.ctx.state !== "running") {
      this.smooth = null;
      return raw;
    }
    // A device that never starts would freeze the game, so give up on it after a second.
    if (this.ctx.currentTime !== this.stall.raw) this.stall = { raw: this.ctx.currentTime, since: wall };
    else if (wall - this.stall.since > 1 && !document.hidden) this.useVirtualClock();
    // The audio clock moves in steps; ease towards it so nothing on screen jitters.
    const offset = raw - wall;
    if (this.smooth === null || Math.abs(offset - this.smooth) > 0.06) this.smooth = offset;
    else this.smooth += (offset - this.smooth) * 0.05;
    return wall + this.smooth;
  }
  get speed() {
    return this.virtual?.speed ?? 1;
  }

  hold() {
    if (this.held) return;
    if (this.virtual) this.virtual.at = this.ahead();
    this.held = true;
    void this.ctx?.suspend().catch(() => {});
  }
  async release() {
    if (!this.held) return;
    this.held = false;
    if (this.virtual) this.virtual.since = performance.now();
    this.stall = { raw: -1, since: performance.now() / 1000 };
    if (!this.virtual) await this.wake();
  }
  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
      /* It still applies until the page closes. */
    }
  }
  /** Full sound in the street, a bit muffled through the hall wall. */
  setRoom(room: "street" | "hall") {
    if (!this.ctx || !this.room || !this.roomGain) return;
    const t = this.ctx.currentTime;
    this.room.frequency.setTargetAtTime(room === "street" ? 19000 : 2600, t, 0.25);
    this.roomGain.gain.setTargetAtTime(room === "street" ? 1 : 0.5, t, 0.25);
  }

  // --- Loops -------------------------------------------------------------

  private toBuffer(channels: Float32Array[], rate = RATE): AudioBuffer {
    const buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: rate });
    channels.forEach((c, i) => buffer.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    return buffer;
  }
  private render(level: number): Promise<Rendered> {
    if (this.worker === undefined) {
      try {
        this.worker = new SynthWorker();
        this.worker.onmessage = (e: MessageEvent<{ level: number; loop: Rendered }>) => {
          this.waiting.get(e.data.level)?.(e.data.loop);
          this.waiting.delete(e.data.level);
        };
        this.worker.onerror = () => {
          this.worker = null;
          for (const [l, done] of this.waiting) done(renderLoop(l));
          this.waiting.clear();
        };
      } catch {
        this.worker = null;
      }
    }
    const { worker } = this;
    if (!worker) return Promise.resolve(renderLoop(level));
    return new Promise((done) => {
      this.waiting.set(level, done);
      worker.postMessage(level);
    });
  }
  private async standIn(level: number): Promise<Loop> {
    const bpm = BPM[level - 1];
    const base = { level, source: "stand-in" as const, name: "Stand-in", start: 0, beats: 32, bpm, duration: 1920 / bpm };
    if (!this.ctx) return { ...base, buffer: null };
    const { left, right } = await this.render(level);
    const buffer = this.toBuffer([left, right]);
    return { ...base, buffer, duration: buffer.duration };
  }
  /** Turn an audio file into a loop, finding its length and tempo. */
  async fromFile(level: number, name: string, data: ArrayBuffer): Promise<Loop> {
    if (!this.ctx) throw new Error("This device has no sound to play it through.");
    const buffer = await this.ctx.decodeAudioData(data);
    if (buffer.duration < 3) throw new Error(`${name} is too short to be eight bars.`);
    const heads = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
    let first = 0;
    while (first < buffer.length && heads.every((h) => Math.abs(h[first]) < 0.002)) first++;
    if (first === buffer.length) throw new Error(`${name} is silent.`);
    const fit = fitLoop(buffer.duration, first / buffer.sampleRate, bpmFromName(name));
    return { level, source: "recording", name, buffer, ...fit };
  }
  load(level: number): Promise<Loop> {
    let loop = this.loops.get(level);
    if (!loop) {
      const fetched: Promise<Loop> = this.fetchLoop(level).then((l) => {
        // Somebody may have tried a file in this slot while it was loading.
        const now = this.loops.get(level)!;
        if (now !== fetched) return now;
        this.ready.set(level, l);
        return l;
      });
      this.loops.set(level, fetched);
      loop = fetched;
    }
    return loop;
  }
  private async fetchLoop(level: number): Promise<Loop> {
    const file = this.ctx && recordingFor(level);
    if (file) {
      const name = file[0].split("/").pop()!;
      try {
        const response = await fetch(file[1]);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await this.fromFile(level, name, await response.arrayBuffer());
      } catch (e) {
        console.warn(`Couldn't use ${name}, playing the stand-in instead.`, e);
      }
    }
    return this.standIn(level);
  }
  /** Try a recording in a slot until the page is closed. */
  replace(loop: Loop) {
    this.loops.set(loop.level, Promise.resolve(loop));
    this.ready.set(loop.level, loop);
    if (this.jamLevel === loop.level) this.restartJam();
  }
  /** The loop for a level, or the nearest one that has finished loading. */
  best(level: number): Loop | null {
    void this.load(level);
    for (let l = level; l >= 1; l--) if (this.ready.has(l)) return this.ready.get(l)!;
    return [...this.ready.values()][0] ?? null;
  }

  // --- Scheduling --------------------------------------------------------

  schedule(loop: Loop, at: number, times = 1): Cell {
    const cell: Cell = { start: at, end: at + loop.duration * times, loop, gain: null, sources: [] };
    if (this.ctx && this.room && loop.buffer && !this.virtual) {
      cell.gain = new GainNode(this.ctx, { gain: 1 });
      cell.gain.connect(this.room);
      for (let i = 0; i < times; i++) {
        const source = new AudioBufferSourceNode(this.ctx, { buffer: loop.buffer });
        source.connect(cell.gain);
        const when = at + i * loop.duration;
        const late = Math.max(0, this.ctx.currentTime - when);
        if (late < loop.duration) source.start(when + late, loop.start + late, loop.duration - late);
        cell.sources.push(source);
      }
    }
    this.cells = this.cells.filter((c) => c.end > this.ahead() - 2);
    this.cells.push(cell);
    return cell;
  }
  /** Cut a cell short, cleanly. */
  stop(cell: Cell, at: number) {
    cell.end = Math.min(cell.end, at);
    if (cell.end <= cell.start) this.cells = this.cells.filter((c) => c !== cell);
    if (cell.gain && at < (cell.mutedFrom ?? Infinity)) {
      cell.gain.gain.setValueAtTime(1, Math.max(0, at - 0.012));
      cell.gain.gain.linearRampToValueAtTime(0, at);
    }
    for (const s of cell.sources) s.stop(at + 0.02);
  }
  /** Silence part of a cell, for a break. */
  mute(cell: Cell, from: number) {
    cell.mutedFrom = from;
    cell.gain?.gain.setValueAtTime(1, Math.max(0, from - 0.01));
    cell.gain?.gain.linearRampToValueAtTime(0, from);
  }
  /** A ragged entry: muffled for a moment, then it pulls itself together. */
  stumble(seconds: number) {
    if (!this.ctx || !this.room) return;
    const t = this.ctx.currentTime;
    this.room.frequency.cancelScheduledValues(t);
    this.room.frequency.setValueAtTime(420, t);
    this.room.frequency.exponentialRampToValueAtTime(19000, t + seconds);
  }
  fx(name: Effect, at = 0, gain = 1, rate = 1) {
    const buffer = this.effects.get(name);
    if (!this.ctx || !buffer || !this.master || this.virtual || this.held) return;
    const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate });
    source.connect(new GainNode(this.ctx, { gain })).connect(this.master);
    const when = Math.max(at, this.ctx.currentTime);
    source.start(when);
    this.queued.set(source, when);
    source.onended = () => this.queued.delete(source);
  }
  /** Call off every effect that hasn't sounded yet. */
  dropQueued() {
    for (const [source, when] of this.queued) if (when > (this.ctx?.currentTime ?? 0)) source.stop();
  }
  /** One bar of the repinique asking a question, then one of the crowd counting in. */
  scheduleBreak(from: number, beat: number) {
    for (const step of [0, 3, 6, 8, 10, 12, 13, 14]) this.fx("call", from + stepTime(step, beat), 0.8, step >= 12 ? 1.12 : 1);
  }
  scheduleCount(from: number, beat: number, beats: number) {
    for (let i = 0; i < beats; i++) this.fx("clap", from + i * beat, 0.75);
  }

  /** Loop a level until told otherwise. Changing level lands on the next bar. */
  jam(level: number | null) {
    if (level !== null) void this.load(level);
    if (level === null && this.jamLevel !== null) {
      const at = this.ahead() + 0.02;
      for (const c of [...this.cells]) if (c.end > at) this.stop(c, Math.max(at, c.start));
    }
    this.jamLevel = level;
  }
  private restartJam() {
    const level = this.jamLevel;
    this.jam(null);
    this.jam(level);
  }
  /** Take over from the jam at its next bar line. Returns when that is. */
  endJam(): number {
    const cell = this.cells.at(-1);
    const t = this.ahead() + LEAD;
    this.jamLevel = null;
    if (!cell || cell.end <= t) return t;
    const at = this.nextBar(cell, t);
    for (const c of [...this.cells]) if (c.end > at) this.stop(c, Math.max(at, c.start));
    return at;
  }
  private nextBar(cell: Cell, after: number) {
    const bar = cell.loop.duration / 8;
    return Math.min(cell.end, cell.start + Math.ceil((after - cell.start) / bar) * bar);
  }
  /** Keeps the jam going. Call it every frame. */
  update() {
    if (this.jamLevel === null || this.held) return;
    const loop = this.best(this.jamLevel);
    if (!loop) return;
    const t = this.ahead();
    const last = this.cells.at(-1);
    if (!last || last.end < t) this.schedule(loop, t + LEAD);
    else if (last.loop !== loop) {
      const at = Math.max(last.start, this.nextBar(last, t + LEAD));
      this.stop(last, at);
      this.schedule(loop, at);
    } else if (last.end - t < 0.5) this.schedule(loop, last.end);
  }
  pulse(): Pulse {
    const t = this.now();
    const cell = this.cells.find((c) => c.start <= t && t < c.end);
    if (!cell) return { beat: t * 1.7, beatLength: 0.59, playing: false, level: 0 };
    const beatLength = cell.loop.duration / cell.loop.beats;
    return { beat: (t - cell.start) / beatLength, beatLength, playing: true, level: cell.loop.level };
  }
}
