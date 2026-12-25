/** Puts everything on screen: decides where the camera is, how the light falls and who moves. */
import {
  Color,
  DirectionalLight,
  Euler,
  Fog,
  HemisphereLight,
  Matrix4,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  Quaternion,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
  HalfFloatType,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { Music } from "../audio/music";
import { bandLevel, rowOf, type Band } from "../game/band";
import { GIGS, gigById, type CallId, type Gig } from "../game/data";
import { crowdShare, isDrifting } from "../game/live";
import type { GigSession, Moment } from "../session";
import { Crowd, type Spot } from "./crowd";
import { Figures } from "./figures";
import { Confetti, Fireworks, Rain } from "./fx";
import { buildHall, standing } from "./hall";
import { MAX_STRETCHES, paint, STRETCH } from "./paint";
import { Sky, SKIES } from "./sky";
import { buildStreet, type Street } from "./street";

type Mode = "title" | "gig" | "result" | "hall" | "ending";
interface Shot {
  /** Relative to the front of the band. */
  look: [number, number, number];
  from: [number, number, number];
  /** Half the width and height that must stay in view, in metres. */
  wide: number;
  tall: number;
}
const SHOTS: Record<CallId | "ready" | "hush" | "land", Shot> = {
  ready: { look: [0, 1.5, -1.6], from: [0.3, 0.09, 1], wide: 3.5, tall: 1.75 },
  hold: { look: [0, 1.75, -2.2], from: [0.36, 0.17, 1], wide: 3.9, tall: 2 },
  push: { look: [0, 1.6, -2], from: [-0.24, 0.08, 1], wide: 3.8, tall: 1.9 },
  break: { look: [0, 1.6, -1.6], from: [0.14, 0.13, 1], wide: 3.7, tall: 1.9 },
  feature: { look: [0, 1.5, -1.8], from: [-0.44, 0.24, 1], wide: 3.6, tall: 1.85 },
  hush: { look: [0, 1.4, -0.6], from: [0.05, 0.1, 1], wide: 2.8, tall: 1.5 },
  land: { look: [0, 2.6, -4], from: [0.1, 0.16, 1], wide: 5.2, tall: 3.6 },
};
export interface Inset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class Stage {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(36, 1, 0.3, 420);
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private mirror: WebGLRenderTarget | null = null;
  private mirrorCamera = new PerspectiveCamera();
  private sun = new DirectionalLight("#ffffff", 2);
  private fill = new HemisphereLight("#ffffff", "#555555", 1);
  private sky = new Sky();
  private rain: Rain;
  private confetti: Confetti;
  private fireworks = new Fireworks();
  private figures: Figures;
  private hall = buildHall();
  private street: Street | null = null;
  private streetGig = "";
  private followers: Crowd;
  private followerSpots: { x: number; z: number; turn: number }[] = [];
  private mode: Mode = "title";
  private session: GigSession | null = null;
  private band: Band | null = null;
  private stood = new Map<number, Vector3>();
  private travel = 0;
  private time = 0;
  private modeTime = 0;
  /** Both are measured from the front of the band, so the camera walks with them. */
  private look = new Vector3(0, 1, 0);
  private eye = new Vector3(6, 4, 14);
  private target = new Vector3();
  private snap = true;
  private mood = 0;
  private hush = 0;
  private landing = 0;
  private shake = 0;
  private inset: Inset = { left: 0, right: 0, top: 0, bottom: 0 };
  private insetNow: Inset = { left: 0, right: 0, top: 0, bottom: 0 };
  private size = new Vector2(1, 1);
  private frames = { n: 0, since: 0, slow: 0 };
  private ratio: number;
  private outcome: number[] = [];
  private nextFirework = 0;
  /** Phones and small GPUs skip the reflection and the bloom. */
  private rich: boolean;
  calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  usable = 8;

  constructor(
    canvas: HTMLCanvasElement,
    private music: Music,
    quality?: string,
  ) {
    const coarse = matchMedia("(pointer: coarse)").matches;
    this.rich = quality ? quality === "high" : !coarse;
    this.renderer = new WebGLRenderer({ canvas, antialias: !this.rich, powerPreference: "high-performance" });
    this.ratio = Math.min(devicePixelRatio, this.rich ? 1.75 : 1.6);
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.fog = new Fog("#889099", 46, 170);
    this.rain = new Rain(coarse ? 700 : 1500);
    this.confetti = new Confetti(coarse ? 420 : 900);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -15, right: 15, top: 16, bottom: -16, near: 2, far: 80 });
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.09;
    this.sun.shadow.radius = 4;

    const rng = { seed: 4 };
    const spots: Spot[] = [];
    for (let i = 0; i < 90; i++) {
      const x = (Math.random() - 0.5) * 8.6;
      const z = -(Math.random() ** 0.8) * 17;
      this.followerSpots.push({ x, z, turn: (Math.random() - 0.5) * 0.8 });
      spots.push({ x, y: 0, z, turn: 0, needs: -2, umbrella: false });
    }
    this.followers = new Crowd(spots, rng, !this.rich);
    this.figures = new Figures(!this.rich);
    this.scene.add(
      this.sky.mesh,
      this.sun,
      this.sun.target,
      this.fill,
      this.rain.mesh,
      this.confetti.mesh,
      this.fireworks.mesh,
      this.figures.group,
      this.followers.people,
      this.hall.group,
    );
    if (this.rich) {
      const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.renderer, target);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.3, 0.7, 0.92);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.mirror = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
      paint.uMirror.value = this.mirror.texture;
    }
    this.resize();
  }

  resize() {
    const { innerWidth: w, innerHeight: h } = window;
    this.size.set(w, h);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.ratio);
    this.composer?.setSize(w, h);
    this.mirror?.setSize(Math.round((w * this.ratio) / 2), Math.round((h * this.ratio) / 2));
    this.camera.aspect = w / h;
    this.snap = true;
  }
  dispose() {
    this.street?.dispose();
    this.composer?.dispose();
    this.mirror?.dispose();
    this.renderer.dispose();
  }
  /** Fractions of the screen covered by panels, so the action stays in the clear part. */
  setInset(inset: Partial<Inset>) {
    this.inset = { left: 0, right: 0, top: 0, bottom: 0, ...inset };
    if (this.snap) this.insetNow = { ...this.inset };
  }
  setBand(band: Band) {
    this.band = band;
  }

  private build(gig: Gig, seed: number) {
    const key = `${gig.id}:${seed}`;
    if (this.streetGig !== key) {
      if (this.street) {
        this.scene.remove(this.street.group);
        this.street.dispose();
      }
      this.street = buildStreet(gig, { seed }, this.rich ? 1 : 0.62);
      this.scene.add(this.street.group);
      this.streetGig = key;
    }
    this.sky.set(SKIES[gig.sky]);
    paint.uNight.value = SKIES[gig.sky].night;
    paint.uHot.value.set(gig.inks[2]);
  }
  private enter(mode: Mode) {
    this.mode = mode;
    this.modeTime = 0;
    this.snap = true;
    this.landing = 0;
    this.hush = 0;
    this.confetti.mesh.visible = true;
    this.insetNow = { ...this.inset };
  }
  title(band: Band) {
    this.build(GIGS[0], 11);
    this.sky.set(SKIES.peach);
    this.band = band;
    this.session = null;
    this.travel = STRETCH * 1.6;
    paint.uReach.value.fill(1.12);
    this.mood = 1;
    this.enter("title");
  }
  gig(session: GigSession, band: Band) {
    this.build(session.live.gig, 100 + GIGS.indexOf(session.live.gig));
    this.session = session;
    this.band = band;
    this.travel = 0;
    this.mood = 0;
    paint.uReach.value.fill(0);
    this.stood.clear();
    this.enter("gig");
  }
  result(reach: number[]) {
    this.outcome = reach;
    this.enter("result");
  }
  hallScene(band: Band) {
    this.band = band;
    this.session = null;
    this.stood.clear();
    this.enter("hall");
  }
  ending(band: Band, reach: number[]) {
    this.build(gigById("clyde"), 100 + GIGS.findIndex((g) => g.id === "clyde"));
    this.band = band;
    this.session = null;
    this.outcome = reach;
    paint.uReach.value.fill(1.15);
    this.travel = STRETCH * 1.2;
    this.mood = 1;
    this.enter("ending");
  }

  moment(m: Moment) {
    const { x, y, z } = this.front();
    if (m.kind === "landing") {
      this.landing = m.landing === "miss" ? 0 : 1;
      if (m.landing !== "miss") {
        this.shake = this.calm ? 0 : m.landing === "perfect" ? 1 : 0.5;
        const n = m.landing === "perfect" ? 240 : 120;
        for (const side of [-1, 1]) this.confetti.burst(n, x + side * 4.2, y + 1, z + 1, 11, 0.8);
      }
    }
    if (m.kind === "finish") {
      this.landing = 1;
      for (const side of [-1, 1]) this.confetti.burst(260, x + side * 4, y + 1, z + 1, 12, 1);
    }
  }
  private front() {
    const z = this.mode === "hall" ? 0 : this.travel;
    return { x: 0, y: this.mode === "hall" ? 0 : (this.street?.rise(z) ?? 0), z };
  }

  /** Where a point above a band member lands on screen, in CSS pixels. */
  project(id: number, height: number): { x: number; y: number } | null {
    const at = this.stood.get(id);
    if (!at) return null;
    return this.toScreen(at.x, height, at.z);
  }
  projectSlot(slot: number, height: number) {
    const { x, z } = standing(slot);
    return this.toScreen(x, height, z);
  }
  private toScreen(x: number, height: number, z: number) {
    const f = this.front();
    const wz = f.z + z;
    const y = (this.mode === "hall" ? 0 : (this.street?.rise(wz) ?? 0)) + height;
    const p = new Vector3(x, y, wz).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.size.x, y: ((1 - p.y) / 2) * this.size.y };
  }

  frame(dt: number) {
    // The first frame's timestamp can be earlier than the clock, so never step backwards.
    dt = Math.max(0, Math.min(dt, 0.1));
    this.time += dt;
    this.modeTime += dt;
    const pulse = this.music.pulse();
    const inHall = this.mode === "hall";
    const { session } = this;
    const live = this.mode === "gig" ? session?.live : null;

    // How far they've walked, and how much of the street they've won over.
    if (live && session) {
      if (live.phrase >= 0)
        this.travel = (Math.min(live.phrase, live.gig.route.length - 1) + (live.done ? 1 : session.progress())) * STRETCH;
      const r = paint.uReach.value;
      for (let i = 0; i < MAX_STRETCHES; i++) {
        let want = (live.points[i] ?? 0) / live.gig.par;
        if (i === live.phrase && !live.done) {
          const through = Math.max(0.22, session.progress());
          want = Math.max(want, Math.min(1.2, (want / through) * 0.92));
          want *= Math.min(1, session.progress() * 3.5 + 0.25);
        }
        r[i] += (Math.min(1.22, want) - r[i]) * ease(want > r[i] ? 2.6 : 1.2, dt);
      }
      const played = Math.max(1, live.phrase + 1) / live.gig.route.length;
      this.mood += (Math.min(1, live.phrase < 0 ? 0 : (crowdShare(live) / played) * (0.35 + 0.65 * played)) - this.mood) * ease(0.8, dt);
    } else if (this.mode === "title" || this.mode === "ending") {
      this.travel += dt * 1.15;
      const loop = this.street!.length - STRETCH * 0.4;
      if (this.travel > loop) this.travel = STRETCH * 0.8;
    } else if (this.mode === "result") {
      this.outcome.forEach((v, i) => (paint.uReach.value[i] = Math.min(1.22, v)));
    }

    const hushed = !!session?.hushed && this.mode === "gig";
    this.hush += ((hushed ? 1 : 0) - this.hush) * ease(hushed ? 14 : 22, dt);
    this.landing = Math.max(0, this.landing - dt * 0.75);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    paint.uTime.value = this.time;
    paint.uBeat.value = pulse.beat;
    paint.uPulse.value = pulse.playing ? Math.exp(-(((pulse.beat % 1) + 1) % 1) * 3.2) : 0.25;
    paint.uHush.value = this.hush;
    paint.uFront.value = inHall
      ? -999
      : this.mode === "result"
        ? 9999
        : this.travel + (live && live.phrase < 0 ? -60 : 1.2) + this.landing * 5;

    this.hall.group.visible = inHall;
    if (this.street) this.street.group.visible = !inHall;
    this.sky.mesh.visible = this.sun.visible = this.fill.visible = !inHall;
    this.hall.marks.forEach((mark, i) => (mark.visible = i < this.usable));

    this.moveBand(dt, pulse, live?.call ?? null, hushed);
    this.light();
    this.moveCamera(dt, hushed);

    const f = this.front();
    const raining = !inHall && this.sky.look.night < 0.8 ? Math.max(0, 0.85 - this.mood * 1.1) : inHall ? 0 : Math.max(0, 0.5 - this.mood);
    const downpour = live && live.gig.route[live.phrase] === "rain" ? 1 : 0;
    this.rain.update(this.time, this.calm ? 0 : Math.max(raining, downpour), this.camera.position);
    if (!inHall && this.mood > 0.45 && !this.calm && Math.random() < dt * 14 * this.mood)
      this.confetti.burst(2, (Math.random() - 0.5) * 11, f.y + 8 + Math.random() * 3, f.z - 3 + Math.random() * 9, 1, 1);
    this.confetti.update(dt);
    const show =
      this.mode === "ending" ||
      (this.mode === "result" && crowdShareOf(this.outcome) >= 0.95) ||
      (live?.gig.id === "clyde" && this.mood > 0.6);
    if (show && !this.calm && this.time > this.nextFirework) {
      this.nextFirework = this.time + 0.4 + Math.random() * 0.8;
      this.fireworks.launch((Math.random() - 0.5) * 46, 22 + Math.random() * 14, f.z - 60 - Math.random() * 20);
    }
    this.fireworks.update(dt);
    this.render(inHall);
    this.watchSpeed(dt);
  }

  private moveBand(dt: number, pulse: { beat: number; playing: boolean }, call: CallId | null, hush: boolean) {
    const { band, figures } = this;
    figures.start();
    const f = this.front();
    const walking =
      this.mode === "title" || this.mode === "ending" || (this.mode === "gig" && !!this.session && this.session.stage === "playing");
    const step = { beat: pulse.beat, walking, playing: pulse.playing, hush };
    const place = new Matrix4();
    const turn = new Quaternion();
    if (band && this.mode !== "result") {
      const level = this.mode === "gig" && this.session ? bandLevel(this.session.live.band) : this.mode === "title" ? 6 : bandLevel(band);
      const live = this.mode === "gig" ? this.session?.live : null;
      const seen = new Set<number>();
      band.slots.forEach((id, slot) => {
        const player = band.players.find((p) => p.id === id);
        if (!player) return;
        seen.add(player.id);
        const want = standing(slot);
        let at = this.stood.get(player.id);
        if (!at) {
          at = new Vector3(want.x, this.mode === "hall" && this.modeTime > 0.5 ? 1 : 0, want.z);
          this.stood.set(player.id, at);
        }
        const k = ease(9, dt);
        at.x += (want.x - at.x) * k;
        at.z += (want.z - at.z) * k;
        at.y *= 1 - ease(7, dt);
        const lost = !!live && isDrifting(live, player.id);
        const resting = !!live?.feature && live.feature !== player.section;
        const forward = live?.feature === player.section ? 0.35 : 0;
        const wz = f.z + at.z + forward;
        const y = this.mode === "hall" ? 0 : (this.street?.rise(wz) ?? 0);
        const size = 1.02 + ((player.look % 13) - 6) * 0.008;
        turn.setFromEuler(new Euler(0, Math.sin(pulse.beat * Math.PI * 0.5 + slot) * 0.07 + (lost ? 0.35 : 0), 0));
        place.compose(new Vector3(at.x, y + at.y * 0.8, wz), turn, new Vector3(size, size * (1 - at.y * 0.4), size));
        figures.musician(place, step, { section: player.section, look: player.look, level, lost, resting, spotlit: false });
      });
      for (const id of this.stood.keys()) if (!seen.has(id)) this.stood.delete(id);
      if (this.mode !== "hall") {
        const mz = f.z + 1.75;
        turn.setFromEuler(new Euler(0, 2.25, 0));
        place.compose(new Vector3(-3.15, this.street?.rise(mz) ?? 0, mz), turn, new Vector3(1.04, 1.04, 1.04));
        figures.mestre(place, step, call, hush, this.landing);
      }
    }
    figures.finish();

    // People fall in behind once there's something worth following.
    const people = this.followers.people;
    people.visible = this.mode !== "hall" && this.mode !== "result";
    if (people.visible && band) {
      const rows = Math.max(...band.slots.map((id, i) => (id === null ? 0 : rowOf(i)))) + 1;
      const back = f.z - rows * 1.62 - 1.4;
      const m = new Matrix4();
      people.count = Math.round(this.followerSpots.length * Math.min(1, this.mood * 1.1));
      for (let i = 0; i < people.count; i++) {
        const spot = this.followerSpots[i];
        const z = back + spot.z;
        const scale = 0.92 + (i % 9) * 0.02;
        turn.setFromEuler(new Euler(0, spot.turn, 0));
        this.followers.place(i, m.compose(new Vector3(spot.x, this.street?.rise(z) ?? 0, z), turn, new Vector3(scale, scale, scale)));
      }
      people.instanceMatrix.needsUpdate = true;
    }
  }

  private light() {
    const { look } = this.sky;
    const hush = 1 - this.hush * 0.72;
    this.sky.update(this.mood, this.time, this.hush);
    const fog = this.scene.fog as Fog;
    fog.color.copy(this.sky.horizon);
    fog.near = 40 + this.mood * 34;
    fog.far = 140 + this.mood * 130;
    if (this.mode === "hall") {
      fog.color.set("#e9ebe8");
      fog.near = 60;
    }
    const f = this.front();
    this.sun.color.set("#cfd9e6").lerp(new Color(look.sun), this.mood);
    this.sun.intensity = (1.5 + this.mood * 1.7) * (1 - look.night * 0.22) * hush;
    // Low sun from behind the camera's shoulder, so faces catch it.
    this.sun.position.set(f.x - 13, f.y + 22, f.z + 19);
    this.sun.target.position.set(f.x, f.y, f.z - 3);
    this.fill.color.set("#c3ccd8").lerp(new Color(look.ambient), this.mood);
    this.fill.groundColor.set("#4d5258").lerp(new Color("#8a6f63"), this.mood);
    this.fill.intensity = (1.7 - look.night * 0.3) * hush;
    if (this.bloom) this.bloom.strength = this.mode === "hall" ? 0.05 : 0.1 + look.night * 0.34 * this.mood;
  }

  private moveCamera(dt: number, hushed: boolean) {
    const f = this.front();
    let shot: Shot;
    const t = this.modeTime;
    if (this.mode === "gig" && this.session) {
      const { live } = this.session;
      shot = SHOTS[hushed ? "hush" : this.landing > 0.45 ? "land" : (live.call ?? "ready")];
    } else if (this.mode === "hall") {
      const rows = Math.ceil(this.usable / 4);
      shot = {
        look: [0, 0.95, -(rows - 1) * 0.81],
        from: [-0.08 + Math.sin(t * 0.12) * 0.04, 0.5, 1],
        wide: this.camera.aspect < 0.8 ? 3.45 : 2.8 + rows * 0.32,
        tall: 1.5 + rows * 0.36,
      };
    } else if (this.mode === "result") {
      shot = SHOTS.hold;
    } else {
      const a = Math.sin(t * 0.09) * 0.24 - 0.2;
      shot = { look: [0, 2.25, -2], from: [a, 0.045 + Math.sin(t * 0.07) * 0.02, 1], wide: 4.5, tall: 3 };
    }

    // Tall screens need a wider lens, or the camera ends up in someone's front room.
    const portrait = this.camera.aspect < 0.8;
    const fov = portrait ? 50 : 36;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    const look = new Vector3(...shot.look);
    const n = this.insetNow;
    for (const k of ["left", "right", "top", "bottom"] as const) n[k] += (this.inset[k] - n[k]) * (this.snap ? 1 : ease(4, dt));
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    const freeH = Math.max(0.25, 1 - n.top - n.bottom);
    const freeW = Math.max(0.25, 1 - n.left - n.right);
    const distance = Math.max(
      (shot.wide * (portrait && this.mode !== "hall" ? 0.86 : 1)) / (half * this.camera.aspect * freeW),
      shot.tall / (half * freeH),
    );
    const eye = new Vector3(...shot.from).normalize().multiplyScalar(distance).add(look);
    if (this.mode === "result" && this.street) {
      // Rise up at the far end and look back along everything they coloured in.
      const k = this.calm ? 1 : 1 - Math.pow(1 - Math.min(1, t / 3.6), 3);
      const end = this.street.length;
      eye.set(2.5 + k * 1.5, 5 + k * 15, end + 16 + k * 8);
      look.set(0, 4.5 - k * 1.5, end - 12 - k * 22);
    }
    if (this.mode !== "hall" && this.mode !== "result" && this.street) {
      // Stay between the lamp posts and above the road.
      eye.x = Math.max(-4, Math.min(4, eye.x));
      eye.y = Math.max(eye.y, this.street.rise(f.z + eye.z) - f.y + 0.55);
    }
    if (this.snap) {
      this.eye.copy(eye);
      this.look.copy(look);
      this.snap = false;
    } else {
      const rate = ease(this.landing > 0.45 || hushed ? 3.6 : 1.5, dt);
      this.eye.lerp(eye, this.mode === "result" ? 1 : rate);
      this.look.lerp(look, this.mode === "result" ? 1 : Math.min(1, rate * 1.8));
    }
    const base = this.mode === "result" ? new Vector3() : new Vector3(f.x, f.y, f.z);
    this.camera.position.copy(this.eye).add(base);
    this.target.copy(this.look).add(base);
    if (this.shake > 0) this.camera.position.y += Math.sin(this.time * 55) * 0.07 * this.shake;
    this.camera.lookAt(this.target);
    const { x: w, y: h } = this.size;
    this.camera.setViewOffset(w, h, ((n.right - n.left) / 2) * w, ((n.bottom - n.top) / 2) * h, w, h);
    this.camera.updateMatrixWorld();
    this.sky.mesh.position.copy(this.camera.position);
  }

  /** Draw the street upside down from under the road, for the wet tarmac to show. */
  private reflect() {
    const { mirror, mirrorCamera, camera, street } = this;
    if (!mirror || !street) return;
    const height = this.mode === "result" ? 0 : this.front().y;
    paint.uMirrorHeight.value = height;
    mirrorCamera.copy(camera, false);
    mirrorCamera.clearViewOffset();
    mirrorCamera.position.set(this.camera.position.x, 2 * height - this.camera.position.y, this.camera.position.z);
    mirrorCamera.up.set(0, -1, 0);
    mirrorCamera.lookAt(this.target.x, 2 * height - this.target.y, this.target.z);
    mirrorCamera.fov = camera.fov * 1.35;
    mirrorCamera.aspect = camera.aspect;
    mirrorCamera.updateProjectionMatrix();
    mirrorCamera.updateMatrixWorld();
    paint.uMirrorMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirrorCamera.projectionMatrix)
      .multiply(mirrorCamera.matrixWorldInverse);
    // Tilt the near plane onto the road, so nothing underground is drawn.
    const plane = new Plane(new Vector3(0, 1, 0), -height - 0.02).applyMatrix4(mirrorCamera.matrixWorldInverse);
    const clip = new Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = mirrorCamera.projectionMatrix.elements;
    const corner = new Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(corner));
    [e[2], e[6], e[10], e[14]] = [clip.x, clip.y, clip.z + 1, clip.w];
    mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert();

    const { renderer, scene } = this;
    for (const g of street.ground) g.visible = false;
    this.rain.mesh.visible = false;
    paint.uMirrorOn.value = 0;
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(mirror);
    renderer.clear();
    renderer.render(scene, mirrorCamera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
    for (const g of street.ground) g.visible = true;
    paint.uMirrorOn.value = 1;
  }
  private render(inHall: boolean) {
    if (this.rich && !inHall) this.reflect();
    else paint.uMirrorOn.value = 0;
    this.rain.mesh.visible = !inHall;
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
  /** Drop the resolution rather than the frame rate. */
  private watchSpeed(dt: number) {
    if (document.hidden) return;
    const w = this.frames;
    w.n++;
    w.since += dt;
    if (w.since < 2) return;
    const fps = w.n / w.since;
    w.n = w.since = 0;
    w.slow = fps < 42 ? w.slow + 1 : 0;
    if (w.slow >= 2 && this.ratio > 0.8) {
      this.ratio = Math.max(0.75, this.ratio * 0.8);
      w.slow = 0;
      const { eye, look } = { eye: this.eye.clone(), look: this.look.clone() };
      this.resize();
      this.eye.copy(eye);
      this.look.copy(look);
      this.snap = false;
    }
  }
}
const crowdShareOf = (reach: number[]) => reach.reduce((a, b) => a + b, 0) / Math.max(1, reach.length);
