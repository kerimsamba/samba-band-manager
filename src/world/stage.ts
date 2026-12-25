/** Puts everything on screen: decides where the camera is, how the light falls and who moves. */
import {
  Color,
  DirectionalLight,
  Euler,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  FogExp2,
  PMREMGenerator,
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
import type { Music } from "../audio/music";
import { bandLevel, rowOf, type Band } from "../game/band";
import { GIGS, gigById, type CallId, type Gig } from "../game/data";
import { crowdShare, drifting, isDrifting } from "../game/live";
import type { GigSession, Moment } from "../session";
import { hangHaze } from "./air";
import { Crowd, held, type Spot } from "./crowd";
import { Director, OPENING, type ShotId } from "./director";
import { rich, type Assets } from "./assets";
import { Figures } from "./figures";
import { Film, gradeInPlace } from "./film";
import { distanceToFit, outline, SHOTS, type Framing, type Point } from "./framing";
import { Confetti, Fireworks, Rain } from "./fx";
import { buildHall, standing } from "./hall";
import { Pace } from "./pace";
import { MAX_STRETCHES, paint, STRETCH } from "./paint";
import { personOf } from "./people";
import { Sky, SKIES } from "./sky";
import { buildStreet, type Street } from "./street";

/** How far forward a featured player steps, in metres. */
const STEP_UP = 0.35;

type Mode = "title" | "gig" | "result" | "hall" | "ending";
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
  private film: Film | null = null;
  private director = new Director();
  private mirror: WebGLRenderTarget | null = null;
  private mirrorCamera = new PerspectiveCamera();
  private sun = new DirectionalLight("#ffffff", 2);
  private fill = new HemisphereLight("#ffffff", "#555555", 1);
  /** Bounced light from in front, so nobody's face is lost against the sun. */
  private bounce = new DirectionalLight("#ffffff", 1);
  /** What shiny things reflect, painted from the sky every so often. */
  private reflections: PMREMGenerator;
  private around: { target: WebGLRenderTarget | null; mood: number; at: number; look: string } = {
    target: null,
    mood: -1,
    at: -9,
    look: "",
  };
  private heaven = new Scene();
  private focus = 12;
  private shallow = 0;
  private shotTime = 0;
  private shotNow: ShotId = "front";
  private shotFraming: Framing | null = null;
  private takes = 0;
  private wet = 0;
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
  private gaze = new Vector3(0, 1, 0);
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
  /** Pixels drawn for each one of the screen's own units. */
  private ratio = 1;
  private pace = new Pace();
  private outcome: number[] = [];
  private nextFirework = 0;
  /** Phones and small GPUs skip the reflection and the bloom. */
  private rich = rich;
  calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  usable = 8;

  constructor(
    canvas: HTMLCanvasElement,
    private music: Music,
    private assets: Assets,
  ) {
    hangHaze();
    const coarse = matchMedia("(pointer: coarse)").matches;
    this.renderer = new WebGLRenderer({ canvas, antialias: !this.rich, powerPreference: "high-performance" });
    this.renderer.toneMapping = gradeInPlace();
    this.renderer.toneMappingExposure = 1.0;
    this.reflections = new PMREMGenerator(this.renderer);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.fog = new FogExp2("#889099", 0.01);
    this.rain = new Rain(coarse ? 700 : 1500);
    this.confetti = new Confetti(coarse ? 420 : 900);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -11, right: 11, top: 9.5, bottom: -9.5, near: 2, far: 90 });
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 4;

    const rng = { seed: 4 };
    const spots: Spot[] = [];
    for (let i = 0; i < 90; i++) {
      const x = (Math.random() - 0.5) * 8.6;
      const z = -(Math.random() ** 0.8) * 17;
      this.followerSpots.push({ x, z, turn: (Math.random() - 0.5) * 0.8 });
      spots.push({ x, y: 0, z, turn: 0, needs: -2, follow: true, umbrella: i % 11 === 5 });
    }
    this.followers = new Crowd(spots, rng, assets, 1000);
    this.figures = new Figures(assets.cast, assets.skeleton);
    this.scene.add(
      this.sky.mesh,
      this.sun,
      this.sun.target,
      this.fill,
      this.bounce,
      this.bounce.target,
      this.rain.mesh,
      this.confetti.mesh,
      this.fireworks.mesh,
      this.figures.group,
      this.followers.group,
      this.hall.group,
    );
    if (this.rich) {
      this.film = new Film();
      this.mirror = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
      paint.uMirror.value = this.mirror.texture;
    }
    this.resize();
  }

  resize() {
    const { innerWidth: w, innerHeight: h } = window;
    this.size.set(w, h);
    // A budget for the whole picture, so a big screen costs no more than a small sharp one.
    const budget = Math.sqrt((this.rich ? 1.95e6 : 0.95e6) / Math.max(1, w * h));
    this.ratio = Math.min(devicePixelRatio, this.rich ? 1.75 : 1.6, budget) * this.pace.sharpness;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.film?.resize(w * this.ratio, h * this.ratio);
    this.mirror?.setSize(Math.round(w * this.ratio * 0.4), Math.round(h * this.ratio * 0.4));
    this.camera.aspect = w / h;
    this.snap = true;
  }
  dispose() {
    this.street?.dispose();
    // The band, the followers and everything else that lasts from gig to gig.
    this.scene.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      for (const g of o.userData.shapes ?? [o.geometry]) g.dispose();
      for (const m of [o.material].flat()) m.dispose();
      if (o instanceof InstancedMesh) o.dispose();
    });
    this.sun.dispose();
    this.around.target?.dispose();
    this.film?.dispose();
    this.reflections.dispose();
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
      this.street = buildStreet(gig, { seed }, this.assets, this.rich ? 1 : 0.55);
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
    this.around.mood = -1;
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
    // Leave the words some room of their own.
    this.setInset(this.camera.aspect > 1.2 ? { left: 0.34 } : { top: 0.16, bottom: 0.2 });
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
    this.director.start(this.calm);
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
    // In a break the whole street stops where it is.
    if (!hushed) held.value = pulse.beat;
    this.street?.update(this.time, this.travel, this.camera.position);
    paint.uFront.value = inHall
      ? -999
      : this.mode === "result"
        ? 9999
        : this.travel + (live && live.phrase < 0 ? -60 : 1.2) + this.landing * 5;

    this.hall.group.visible = inHall;
    if (this.street) this.street.group.visible = !inHall;
    this.sky.mesh.visible = this.sun.visible = this.fill.visible = this.bounce.visible = !inHall;
    this.hall.marks.forEach((mark, i) => (mark.visible = i < this.usable));

    this.moveBand(dt, pulse, live?.call ?? null, hushed);
    this.light();
    this.moveCamera(dt, hushed, pulse.beat);

    const f = this.front();
    const raining = !inHall && this.sky.look.night < 0.8 ? Math.max(0, 0.85 - this.mood * 1.1) : inHall ? 0 : Math.max(0, 0.5 - this.mood);
    const downpour = live && live.gig.route[live.phrase] === "rain" ? 1 : 0;
    this.wet += ((this.calm ? 0 : Math.max(raining, downpour)) - this.wet) * ease(1.5, dt);
    this.rain.update(this.time, this.wet, this.camera.position);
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
    const drive = call === "push" ? 1.35 : call === "hold" ? 0.9 : 1;
    const step = { beat: pulse.beat, walking, playing: pulse.playing, hush, drive, hit: Math.max(0, this.landing - 0.55) * 2.2 };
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
        const forward = live?.feature === player.section ? STEP_UP : 0;
        const wz = f.z + at.z + forward;
        const y = this.mode === "hall" ? 0 : (this.street?.rise(wz) ?? 0);
        const person = personOf(player.name, player.look);
        const size = person.tall;
        turn.setFromEuler(new Euler(0, Math.sin(pulse.beat * Math.PI * 0.5 + slot) * 0.07 + (lost ? 0.35 : 0), 0));
        place.compose(new Vector3(at.x, y + at.y * 0.8, wz), turn, new Vector3(size, size * (1 - at.y * 0.4), size));
        figures.musician(place, step, {
          section: player.section,
          person,
          look: player.look,
          level,
          lost,
          resting,
          starring: live?.feature === player.section,
        });
      });
      for (const id of this.stood.keys()) if (!seen.has(id)) this.stood.delete(id);
      if (this.mode !== "hall") {
        const mz = f.z + 1.75;
        turn.setFromEuler(new Euler(0, 2.25, 0));
        place.compose(new Vector3(-3.15, this.street?.rise(mz) ?? 0, mz), turn, new Vector3(1.04, 1.04, 1.04));
        figures.mestre(place, step, call, this.landing);
      }
    }
    figures.finish();

    // People fall in behind once there's something worth following.
    const { followers } = this;
    followers.group.visible = this.mode !== "hall" && this.mode !== "result";
    if (followers.group.visible && band) {
      const rows = Math.max(...band.slots.map((id, i) => (id === null ? 0 : rowOf(i)))) + 1;
      const back = f.z - rows * 1.62 - 1.6;
      const m = new Matrix4();
      const come = Math.round(this.followerSpots.length * Math.min(1, this.mood * 1.1));
      this.followerSpots.forEach((spot, i) => {
        const z = back + spot.z;
        turn.setFromEuler(new Euler(0, spot.turn, 0));
        const scale = i < come ? 0.93 + (i % 9) * 0.02 : 0;
        followers.place(i, m.compose(new Vector3(spot.x, this.street?.rise(z) ?? 0, z), turn, new Vector3(scale, scale, scale)));
      });
    }
  }

  private light() {
    const { look } = this.sky;
    const { mood } = this;
    const hush = 1 - this.hush * 0.6;
    this.sky.update(mood, this.time, this.hush);
    const fog = this.scene.fog as FogExp2;
    fog.color.copy(this.sky.horizon);
    // Looking back from high up, a whole street of haze would hide what they painted.
    fog.density = this.mode === "hall" ? 0.0001 : (0.0115 - mood * 0.0075) * (this.mode === "result" ? 0.3 : 1);
    const f = this.front();
    const { uSunWay, uSunInk, uLamp } = paint;
    this.sun.color.set("#cfd9e6").lerp(new Color(look.sun), mood);
    this.sun.intensity = (0.35 + mood * 3.4) * (1 - look.night * 0.62) * hush;
    uSunInk.value.copy(this.sun.color).multiplyScalar(mood * (1 - look.night * 0.7) * hush);
    uLamp.value = this.mode === "hall" ? 0 : (0.25 + look.night * 6.5) * (0.5 + 0.5 * mood) * (1 - this.hush * 0.4);
    // The sun comes down the street behind the band.
    this.sun.target.position.set(f.x, f.y + 1, f.z + 1.5);
    this.sun.position.copy(uSunWay.value).multiplyScalar(45).add(this.sun.target.position);
    this.fill.color.set("#b9c4d2").lerp(new Color(look.ambient), mood);
    this.fill.groundColor.set("#43484f").lerp(new Color("#a5785a"), mood);
    this.fill.intensity = (0.95 + mood * 0.35 - look.night * 0.45) * hush;
    this.bounce.color.set("#d5dde8").lerp(new Color("#ffe9d2"), mood);
    // Faces need a light of their own at night, or darker skin disappears.
    this.bounce.intensity = (0.85 + mood * 1.15 + look.night * 0.55) * hush;
    this.bounce.target.position.copy(this.sun.target.position);
    this.bounce.position.set(f.x - 9, f.y + 11, f.z + 21);
    this.reflectSky();
    this.scene.environment = this.around.target?.texture ?? null;
    this.scene.environmentIntensity = this.mode === "hall" ? 0.55 : (0.62 + mood * 0.2) * hush;
  }
  /** Shiny things need a sky to reflect. It changes slowly, so it's only redrawn now and then. */
  private reflectSky() {
    const a = this.around;
    const look = this.mode === "hall" ? "hall" : this.sky.look.top;
    const moved = Math.abs(a.mood - this.mood);
    // It takes a phone long enough to feel, so do it less there, and never while they're counting the band back in.
    if (look === a.look && (moved < (this.rich ? 0.03 : 0.3) || this.time - a.at < 0.6 || this.hush > 0.1)) return;
    const { mesh } = this.sky;
    const [parent, hidden, at] = [mesh.parent, mesh.visible, mesh.position.clone()];
    mesh.visible = true;
    mesh.position.set(0, 0, 0);
    this.heaven.add(mesh);
    const next = this.reflections.fromScene(this.heaven, 0.02, 1, 500);
    parent?.add(mesh);
    mesh.visible = hidden;
    mesh.position.copy(at);
    a.target?.dispose();
    this.around = { target: next, mood: this.mood, at: this.time, look };
  }

  /** Any press gets on with it. */
  hurry() {
    this.director.skip();
  }
  private memberOf(shot: ShotId): Vector3 | null {
    const { band, session } = this;
    if (!band) return null;
    const want =
      shot === "surdos"
        ? ["surdo"]
        : session?.live.feature
          ? [session.live.feature]
          : shot === "hands"
            ? ["caixa", "repinique", "tamborim"]
            : [];
    const seen = band.players.filter((p) => this.stood.has(p.id));
    const some = seen.filter((p) => want.includes(p.section));
    const from = some.length ? some : seen;
    // The nearest to the front that fits, and not always the same one.
    from.sort((a, b) => this.stood.get(b.id)!.z - this.stood.get(a.id)!.z);
    const pick = from[Math.min(from.length - 1, this.takes % 2)];
    if (!pick) return null;
    const at = this.stood.get(pick.id)!.clone();
    if (pick.section === session?.live.feature) at.z += STEP_UP;
    return at;
  }
  private framing(shot: ShotId): Framing {
    const fixed = SHOTS[shot];
    if (fixed) return fixed;
    if (shot === "ahead") {
      const rows = this.band ? Math.max(...this.band.slots.map((id, i) => (id === null ? 0 : rowOf(i)))) : 0;
      return { look: [0, 1.75, 5], eye: [0.75, 2.45, -rows * 1.62 - 1.7], fov: 46, shallow: 0.35, drift: [-0.1, 0.05, 0.05] };
    }
    const p = this.memberOf(shot) ?? new Vector3();
    // Stand in the gap between two files, on whichever side has more room.
    const s = p.x > 0 ? -1 : 1;
    if (shot === "surdos")
      return {
        look: [p.x - s * 0.04, 1.02, p.z],
        eye: [p.x + s * 0.78, 0.5, p.z + 1.75],
        fov: 42,
        shallow: 1,
        drift: [-s * 0.03, 0.06, -0.07],
      };
    if (shot === "faces")
      return { look: [p.x, 1.52, p.z], eye: [p.x + s * 0.7, 1.5, p.z + 1.7], fov: 34, shallow: 1.2, drift: [-s * 0.08, 0, 0] };
    return { look: [p.x, 1.08, p.z + 0.26], eye: [p.x + s * 0.72, 1.62, p.z + 1.2], fov: 38, shallow: 1.3, drift: [-s * 0.07, -0.02, 0] };
  }

  /** Where everyone's feet and hats are, from where they're meant to stand, so the camera doesn't chase people shuffling about. */
  private bandOutline(): Point[] {
    const { band } = this;
    if (!band) return [[0, 1, 0]];
    const feet = band.slots.flatMap((id, slot): Point[] => (id === null ? [] : [[standing(slot).x, 0, standing(slot).z]]));
    return outline(feet, bandLevel(band) >= 5);
  }
  private moveCamera(dt: number, hushed: boolean, beat: number) {
    const f = this.front();
    const t = this.modeTime;
    const portrait = this.camera.aspect < 0.8;
    let shot: Framing;
    let still = false;
    if (this.mode === "gig" && this.session) {
      const { session } = this;
      const { live } = session;
      const ruling = this.director.direct({
        stage: session.stage,
        beat,
        progress: session.progress(),
        call: live.call,
        lost: drifting(live).length > 0,
        hushed,
        landed: this.landing > 0.45,
        calm: this.calm,
        since: t,
      });
      if (ruling.shot !== this.shotNow) {
        this.shotTime = 0;
        this.takes++;
        this.shotFraming = null;
      }
      if (ruling.cut) this.snap = true;
      this.shotNow = ruling.shot;
      still = ruling.still;
      // Close-ups stay on the person they started with.
      this.shotFraming ??= this.framing(ruling.shot === "aerial" ? "front" : ruling.shot);
      shot = this.shotFraming;
    } else if (this.mode === "hall") {
      const rows = Math.ceil(this.usable / 4);
      shot = {
        look: [0, 0.95, -(rows - 1) * 0.81],
        from: [-0.08 + Math.sin(t * 0.12) * 0.04, 0.42, 1],
        wide: portrait ? 3.45 : 2.8 + rows * 0.32,
        tall: 1.5 + rows * 0.36,
      };
    } else if (this.mode === "result") {
      shot = SHOTS.right!;
    } else {
      const a = Math.sin(t * 0.09) * 0.24 - 0.2;
      shot = { look: [0, 2.05, -2], from: [a, 0.02 + Math.sin(t * 0.07) * 0.015, 1], wide: 4.2, tall: 2.6 };
    }
    this.shotTime += still ? 0 : dt;

    // Tall screens need a wider lens, or the camera ends up in someone's front room.
    const fov = shot.fov ? shot.fov * (portrait ? 1.35 : 1) : portrait ? 50 : 34;
    const lens = this.snap ? fov : this.camera.fov + (fov - this.camera.fov) * ease(2.4, dt);
    if (Math.abs(this.camera.fov - lens) > 1e-3) {
      this.camera.fov = lens;
      this.camera.updateProjectionMatrix();
    }
    const look = new Vector3(...shot.look);
    const people = this.mode === "gig" && shot.room ? this.bandOutline() : null;
    // Centre on the band, wherever they've been put.
    if (people) look.x = (Math.min(...people.map((p) => p[0])) + Math.max(...people.map((p) => p[0]))) / 2;
    const n = this.insetNow;
    for (const k of ["left", "right", "top", "bottom"] as const) n[k] += (this.inset[k] - n[k]) * (this.snap ? 1 : ease(4, dt));
    const half = Math.tan((fov * Math.PI) / 360);
    const freeH = Math.max(0.25, 1 - n.top - n.bottom);
    const freeW = Math.max(0.25, 1 - n.left - n.right);
    let eye: Vector3;
    if (shot.eye) eye = new Vector3(...shot.eye);
    else {
      const distance =
        people && shot.room
          ? shot.room *
            distanceToFit(people, look.toArray(), shot.from!, { half, aspect: this.camera.aspect, freeWidth: freeW, freeHeight: freeH })
          : Math.max(
              (shot.wide! * (portrait && this.mode !== "hall" ? 0.86 : 1)) / (half * this.camera.aspect * freeW),
              shot.tall! / (half * freeH),
            );
      eye = new Vector3(...shot.from!).normalize().multiplyScalar(distance).add(look);
    }
    if (shot.drift && !this.calm) eye.addScaledVector(new Vector3(...shot.drift), Math.min(this.shotTime, 9));
    if (this.mode === "gig" && this.shotNow === "aerial") {
      // Down from the rooftops to stand in front of the band.
      const k = Math.min(1, t / OPENING);
      const s = k * k * (3 - 2 * k);
      eye = new Vector3(3.2, 30, 52).lerp(eye, s);
      eye.x += Math.sin(s * Math.PI) * -1.6;
      look.lerp(new Vector3(0, 6, -40), (1 - s) ** 1.5);
    }
    if (this.mode === "result" && this.street) {
      // Rise up at the far end and look back along everything they coloured in.
      const k = this.calm ? 1 : 1 - Math.pow(1 - Math.min(1, t / 4.5), 3);
      const end = this.street.length;
      eye.set(1.5 + k * 1.5, 3 + k * 16, end + 13 + k * 10);
      look.set(0, 4.5 - k * 1.5, end - 12 - k * 22);
    }
    if (this.mode !== "hall" && this.mode !== "result" && this.street) {
      // Stay off the pavement, above the road and under the bridges.
      const wz = f.z + eye.z;
      const roof = Math.min(this.street.ceiling(wz), this.street.ceiling(wz - 3), this.street.ceiling(wz + 3)) - f.y;
      if (eye.y < 12) eye.x = Math.max(-3.7, Math.min(3.7, eye.x));
      if (this.shotNow !== "aerial" || this.mode !== "gig") eye.y = Math.min(roof - 0.5, eye.y);
      eye.y = Math.max(eye.y, this.street.rise(wz) - f.y + 0.42);
    }
    if (this.snap) {
      this.eye.copy(eye);
      this.gaze.copy(look);
      this.snap = false;
    } else if (!still) {
      const fast = this.shotNow === "aerial" && this.mode === "gig" ? 6 : this.landing > 0.45 ? 2.2 : hushed ? 1.1 : 1.7;
      const rate = ease(fast, dt);
      this.eye.lerp(eye, this.mode === "result" ? 1 : rate);
      this.gaze.lerp(look, this.mode === "result" ? 1 : Math.min(1, rate * 1.5));
    }
    const base = this.mode === "result" ? new Vector3() : new Vector3(f.x, f.y, f.z);
    this.camera.position.copy(this.eye).add(base);
    this.target.copy(this.gaze).add(base);
    if (!this.calm && !still && this.mode !== "hall") {
      // Someone is holding this camera.
      const w = this.time;
      const loose = shot.shallow ? 0.6 : 1;
      this.camera.position.x += (Math.sin(w * 0.83) + Math.sin(w * 1.37 + 1)) * 0.011 * loose;
      this.camera.position.y += (Math.sin(w * 1.13 + 2) + Math.sin(w * 0.71)) * 0.009 * loose;
      this.target.y += Math.sin(w * 0.93) * 0.012 * loose;
    }
    if (this.shake > 0) this.camera.position.y += Math.sin(this.time * 55) * 0.06 * this.shake;
    this.camera.lookAt(this.target);
    // Focus on whoever the shot is about.
    const want = this.eye.distanceTo(this.gaze);
    this.focus += (want - this.focus) * (dt ? ease(6, dt) : 1);
    if (this.shotTime < dt * 1.5) this.focus = want;
    this.shallow = shot.shallow ?? 0;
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
    street.coarsen(this.camera.position, true);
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
    street.coarsen(this.camera.position, false);
    paint.uMirrorOn.value = 1;
  }
  private render(inHall: boolean) {
    if (this.rich && !inHall) this.reflect();
    else paint.uMirrorOn.value = 0;
    this.rain.mesh.visible = !inHall;
    paint.uRain.value = inHall ? 0 : this.wet;
    if (!this.film) return this.renderer.render(this.scene, this.camera);
    const { look } = this.sky;
    const sun = paint.uSunWay.value.clone().multiplyScalar(200).add(this.camera.position).project(this.camera);
    const ahead = paint.uSunWay.value.dot(this.target.clone().sub(this.camera.position));
    this.film.render(this.renderer, this.scene, this.camera, {
      focus: this.focus,
      shallow: inHall ? 0 : this.shallow,
      sun: new Vector3(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5, ahead),
      sunInk: paint.uSunInk.value,
      shafts: inHall ? 0 : this.mood * 0.11 * (1 - this.hush),
      bloom: inHall ? 0.06 : 0.07 + look.night * 0.2,
      mood: inHall ? 0.8 : this.mood,
      night: inHall ? 0 : look.night,
      hush: this.hush,
      time: this.time,
      grain: this.calm ? 0 : 1,
    });
  }
  /** Drop the resolution rather than the frame rate. */
  private watchSpeed(dt: number) {
    if (document.hidden || !this.pace.tick(dt)) return;
    // Carry on from the same view, only softer.
    const eye = this.eye.clone();
    const look = this.gaze.clone();
    this.resize();
    this.eye.copy(eye);
    this.gaze.copy(look);
    this.snap = false;
  }
}
const crowdShareOf = (reach: number[]) => reach.reduce((a, b) => a + b, 0) / Math.max(1, reach.length);
