/** The band. Works out everybody's pose from the beat, then hands it to the wardrobe to draw. */
import { Color, Matrix4, Quaternion, Vector3 } from "three";
import { ARM_PATTERN, PATTERNS } from "../audio/patterns";
import { SECTION_INFO, type CallId, type Section } from "../game/data";
import { carriedBy, type Pack, type Skeleton } from "./models";
import { MESTRE, UNDER_HAT, type Person } from "./people";
import { DRUM, Rig, STICK_L, STICK_R } from "./rig";
import { ROW, Wardrobe } from "./skin";

const COATS = ["#d29a1c", "#2f4f78", "#5f6b36", "#a8452f", "#35394b", "#3f6873", "#7a2f3d", "#20242c"].map((c) => new Color(c));
const JEANS = ["#1d2b47", "#14161d", "#3a4a64", "#2f2a26"].map((c) => new Color(c));
const PLUMES = ["#ff1f5c", "#ff9d0a", "#ff5410", "#08a0e0", "#8a2bff", "#04b877"].map((c) => new Color(c));
const WHITE = new Color("#f1ede4");
const GOLD = new Color("#f2b233");
const DARK = new Color("#17151a");
const RED = new Color("#d3163f");
const FULL = new Color("#ffffff");

export interface Look {
  section: Section;
  person: Person;
  look: number;
  /** 1 to 6: raincoats at one end, feathers at the other. */
  level: number;
  /** Lost the beat: out of time, and out of colour. */
  lost: boolean;
  resting: boolean;
  /** The section everyone is watching. */
  starring: boolean;
}
export interface Step {
  beat: number;
  /** Moving forwards, or marching on the spot. */
  walking: boolean;
  playing: boolean;
  /** Everyone holds still for the silent bars. */
  hush: boolean;
  /** How big everyone is dancing: about 1, more when they're pushing. */
  drive: number;
  /** 1 as a break lands, falling to 0. */
  hit: number;
}

/** How high a stick is between hits: up in the gaps, down on the note. */
export function lift(pattern: readonly number[], beat: number, hand: 0 | 1 | 2): number {
  const at = (((beat * 4) % 16) + 16) % 16;
  let next = 16;
  let last = 16;
  for (let i = 0; i < 16; i++) {
    if (Math.abs(pattern[i]) < 5) continue;
    if (hand !== 2 && Math.floor(i / 2) % 2 !== hand && pattern === PATTERNS.caixa) continue;
    next = Math.min(next, (i - at + 16) % 16);
    last = Math.min(last, (at - i + 16) % 16);
  }
  const t = Math.min(1, next / 1.3, last / 0.9 + 0.05);
  return t * t * (3 - 2 * t);
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const turn = (x: number, y: number, z: number) =>
  new Quaternion()
    .setFromAxisAngle(Y, y)
    .multiply(new Quaternion().setFromAxisAngle(X, x))
    .multiply(new Quaternion().setFromAxisAngle(Z, z));
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Dance from the hips: they swing one way, the shoulders answer, and the head stays nearly level. */
export function dance(
  rig: Rig,
  step: Step,
  size: number,
  lean = 0,
  facing: { yaw: number; pitch: number } = { yaw: 0, pitch: 0 },
  back = false,
) {
  const { beat, drive } = step;
  const still = step.hush ? 0 : 1;
  const k = size * drive * still;
  const sway = Math.sin(Math.PI * beat);
  const bounce = Math.abs(Math.sin(Math.PI * beat));
  const hip = V(sway * 0.036 * k, 0.945 - bounce * 0.03 * k - step.hit * 0.07, 0);
  rig.spine(hip, {
    pelvis: turn(0.04 * k * Math.cos(2 * Math.PI * beat), sway * 0.14 * k, -sway * 0.075 * k),
    spine: turn(lean * 0.5, -sway * 0.12 * k, sway * 0.07 * k),
    chest: turn(lean * 0.5 + bounce * 0.045 * k + step.hit * 0.12, -sway * 0.13 * k, sway * 0.055 * k),
    neck: turn(-lean * 0.35, facing.yaw * 0.4 + sway * 0.05 * k, -sway * 0.02 * k),
    head: turn(facing.pitch - lean * 0.4 + (1 - bounce) * 0.09 * k - 0.03, facing.yaw * 0.6 + sway * 0.04 * k, -sway * 0.03 * k),
  });
  for (const side of ["L", "R"] as const) {
    const s = side === "L" ? 1 : -1;
    const t = (((beat / 2 + (s > 0 ? 0.5 : 0)) % 1) + 1) % 1;
    const air = t >= 0.5 ? Math.sin((t - 0.5) * 2 * Math.PI) : 0;
    let z = 0;
    let y = 0.085;
    let pitch = 0;
    if (step.walking && still) {
      z = (t < 0.5 ? 0.3 - t * 1.2 : -0.3 + (t - 0.5) * 1.2) * (back ? -1 : 1);
      y += air * 0.11;
      // Heel first, then roll off the toe.
      pitch = t < 0.12 ? -0.3 * (1 - t / 0.12) : t > 0.36 && t < 0.62 ? 0.55 * Math.sin(((t - 0.36) / 0.26) * Math.PI) : 0;
      y += Math.max(0, pitch) * 0.09;
    } else {
      y += air * 0.05 * k;
      pitch = air * 0.35 * k;
      z = 0.02 * s;
    }
    rig.leg(side, V(s * (0.115 + step.hit * 0.05) + sway * 0.008, y, z - 0.018), back ? -pitch : pitch, 0.06);
  }
}

export class Figures {
  readonly group;
  private wardrobe: Wardrobe;
  private rig: Rig;
  private row = 0;

  constructor(
    pack: Pack,
    skeleton: Skeleton,
    private max = 20,
  ) {
    const shapes: Pack = new Map();
    for (const [key, shape] of pack) {
      const [kind] = key.split(".");
      if (kind === "drum") shapes.set(key, carriedBy(shape, DRUM));
      else if (kind === "beater") {
        shapes.set(`${key}.R`, carriedBy(shape, STICK_R));
        if (key === "beater.stick") shapes.set(`${key}.L`, carriedBy(shape, STICK_L));
      } else shapes.set(key, shape);
    }
    this.wardrobe = new Wardrobe(shapes, max);
    this.rig = new Rig(skeleton);
    this.group = this.wardrobe.group;
  }
  start() {
    this.row = 0;
    this.wardrobe.start();
  }
  finish() {
    this.wardrobe.finish();
  }
  private done(place: Matrix4) {
    this.rig.write(place, this.wardrobe.data, this.row * ROW * 4);
    this.row++;
  }

  musician(place: Matrix4, step: Step, who: Look) {
    if (this.row >= this.max) return;
    const { wardrobe: w, rig, row } = this;
    const { person, level, section, look } = who;
    const ink = new Color(SECTION_INFO[section].color);
    // Clothes.
    const hat =
      level === 1 ? (look % 3 ? "beanie" : null) : level === 2 ? (look % 3 ? null : "bucket") : level === 6 ? "feathers" : "boater";
    const hair = (hat && UNDER_HAT[person.hair]) || person.hair;
    const coat = level === 1;
    const { build } = person;
    w.wear(`head.${person.face}`, row);
    w.wear(`hair.${hair}`, row);
    if (person.beard) w.wear("beard", row);
    w.wear(`${coat ? "jacket" : "tee"}.${build}`, row);
    w.wear(`legs.${build}`, row);
    if (hat) w.wear(`hat.${hat}`, row);
    if (level >= 5) w.wear(`sash.${build}`, row);
    if (level === 6) w.wear("shoulders", row);
    w.wear(`drum.${section}`, row);
    if (section === "surdo" || section === "caixa" || section === "repinique")
      if (level < 5) w.wear(`${coat ? "strapcoat" : "strap"}.${build}`, row);
    if (section === "surdo") w.wear("beater.mallet.R", row);
    if (section === "caixa" || section === "repinique" || section === "agogo") w.wear("beater.stick.R", row);
    if (section === "caixa") w.wear("beater.stick.L", row);
    if (section === "tamborim") w.wear("beater.rods.R", row);

    const smart = level >= 4;
    w.tint(row, "own", FULL, who.lost ? 1 : 0);
    w.tint(row, "skin", person.skin);
    w.tint(row, "hair", person.hairColor);
    w.tint(row, "top", coat ? COATS[look % COATS.length] : ink.clone().multiplyScalar(0.86), level === 6 ? 1 : 0);
    w.tint(row, "legs", smart ? WHITE : JEANS[look % JEANS.length]);
    w.tint(row, "ink", ink);
    w.tint(row, "gold", GOLD);
    w.tint(row, "shoe", smart ? WHITE : look % 2 ? DARK : WHITE);
    w.tint(row, "plumeA", PLUMES[look % 6]);
    w.tint(row, "plumeB", PLUMES[(look + 1 + (look % 2)) % 6]);

    // Everyone's a little early, a little late, and moves a little more or less than the next person.
    const mine = ((look * 37) % 100) / 100;
    const now: Step = who.lost ? { ...step, beat: step.beat * 0.93 + 0.37 + look } : { ...step, beat: step.beat - 0.035 * mine };
    const quiet = now.hush || !now.playing || who.resting;
    const heavy = section === "surdo";
    const size = (heavy ? 0.8 : 1.05) * (0.8 + 0.45 * mine) * (who.resting ? 0.75 : who.starring ? 1.35 : 1);
    const glance = Math.sin(step.beat * 0.21 + look * 1.3);
    const facing = {
      yaw: who.lost ? Math.sin(step.beat * 0.9) * 0.75 : now.hush ? -0.25 : glance * glance * glance * 0.5,
      pitch: who.lost ? 0.12 : now.hush ? -0.08 : section === "caixa" ? 0.1 : 0.02,
    };
    dance(rig, now, size, heavy ? -0.1 : 0.02, facing);
    this.play(section, now, quiet, who);
    this.done(place);
  }

  private play(section: Section, step: Step, quiet: boolean, who: Look) {
    const { rig } = this;
    const { beat, hush } = step;
    const up = (hand: 0 | 1 | 2) => (quiet ? 0.42 : lift(ARM_PATTERN[section], beat, hand) * (who.starring ? 1.2 : 1));
    // Drums hang from the shoulders, so they follow the hips and lag the chest.
    const hips = rig.at.pelvis.clone().premultiply(new Matrix4().makeTranslation(0, 0, 0));
    const rest = rig.joint("pelvis");
    const fromHips = (x: number, y: number, z: number) => V(x - rest.x, y - rest.y, z - rest.z).applyMatrix4(hips);
    const chestRest = rig.joint("chest");
    const fromChest = (x: number, y: number, z: number) => V(x - chestRest.x, y - chestRest.y, z - chestRest.z).applyMatrix4(rig.at.chest);
    const q = new Quaternion().setFromRotationMatrix(rig.at.pelvis);
    const outR = V(-0.8, -0.55, -0.35);
    const outL = V(0.8, -0.55, -0.35);
    /** Bring a beater down on a point, swinging from the wrist. Its hand trails underneath. */
    const strike = (
      side: "L" | "R",
      point: Vector3,
      face: Vector3,
      k: number,
      long: number,
      from: Vector3,
      travel: number,
      cock: number,
    ) => {
      const tip = point.clone().addScaledVector(face, travel * k);
      const flat = from.clone().sub(point).addScaledVector(face, -from.clone().sub(point).dot(face)).normalize();
      const lean = flat
        .clone()
        .addScaledVector(face, 0.16 - cock * k)
        .normalize();
      const grip = tip.clone().addScaledVector(lean, long);
      const axis = lean.clone().negate();
      rig.arm(side, grip, axis, side === "R" ? outR : outL);
      rig.hold(side === "R" ? STICK_R : STICK_L, grip, axis, face);
    };
    /** Sticks in the air for the silence. */
    const freeze = (side: "L" | "R") => {
      const s = side === "L" ? 1 : -1;
      const grip = fromChest(s * 0.27, 1.86, 0.1);
      const axis = V(-s * 0.42, 0.88, -0.1).normalize();
      rig.arm(side, grip, axis, V(s, -0.1, -0.2));
      rig.hold(side === "R" ? STICK_R : STICK_L, grip, axis, Z);
    };

    if (section === "surdo" || section === "caixa" || section === "repinique") {
      const spec = {
        surdo: { at: [-0.015, 0.8, 0.375], tilt: 0.42, roll: 0, half: 0.258, r: 0.265 },
        caixa: { at: [0, 0.97, 0.3], tilt: 0.24, roll: 0.14, half: 0.066, r: 0.178 },
        repinique: { at: [0.02, 0.88, 0.29], tilt: 0.3, roll: 0.16, half: 0.163, r: 0.15 },
      }[section];
      const at = fromHips(spec.at[0], spec.at[1], spec.at[2]);
      const face = Y.clone()
        .applyQuaternion(turn(spec.tilt, 0, spec.roll))
        .applyQuaternion(q)
        .normalize();
      rig.hold(DRUM, at, face, Z);
      const head = at.clone().addScaledVector(face, spec.half);
      if (section === "surdo") {
        if (hush) freeze("R");
        else strike("R", head.clone().add(V(-0.02, 0, 0.01)), face, up(2), 0.29, head.clone().add(V(-0.3, 0.05, -0.16)), 0.36, 1.15);
        // The other hand damps the skin, lifting to let the big notes ring.
        const damp = head
          .clone()
          .add(V(0.15, 0, -0.09))
          .addScaledVector(face, 0.05 + (quiet ? 0 : 0.07 * Math.abs(Math.sin(Math.PI * beat))));
        rig.arm("L", damp, V(-0.5, 0.1, 0.8).normalize(), outL);
      } else if (section === "caixa") {
        if (hush) {
          freeze("R");
          freeze("L");
        } else {
          strike("R", head.clone().add(V(-0.03, 0, 0.02)), face, up(0), 0.29, head.clone().add(V(-0.26, 0, -0.17)), 0.17, 0.75);
          strike("L", head.clone().add(V(0.03, 0, 0.02)), face, up(1), 0.29, head.clone().add(V(0.26, 0, -0.17)), 0.17, 0.75);
        }
      } else {
        if (hush) freeze("R");
        else strike("R", head.clone().add(V(-0.02, 0, 0)), face, up(2), 0.29, head.clone().add(V(-0.27, 0, -0.15)), 0.24, 0.95);
        const slap = quiet ? 0.2 : 0.35 + 0.65 * lift(PATTERNS.carreteiro, beat + 0.5, 2);
        const palm = head
          .clone()
          .add(V(0.09, 0, -0.04))
          .addScaledVector(face, 0.045 + slap * 0.13);
        rig.arm("L", palm, V(-0.55, 0.15, 0.8).normalize(), outL);
      }
      return;
    }
    if (section === "tamborim") {
      const k = up(2);
      const turnOver = quiet ? 0 : 0.35 * Math.sin(beat * Math.PI * 2);
      const at = hush ? fromChest(0.18, 1.86, 0.16) : fromChest(0.07, 1.37, 0.36);
      const face = V(-0.45, 0.72, 0.35 + turnOver * 0.4).normalize();
      rig.hold(DRUM, at, face, X);
      rig.arm("L", at.clone().add(V(0.075, -0.045, -0.02)), V(-0.4, 0.55, 0.6).normalize(), outL);
      if (hush) return freeze("R");
      strike("R", at.clone().addScaledVector(face, 0.03), face, k, 0.2, at.clone().add(V(-0.25, -0.02, -0.02)), 0.15, 1.0);
    } else if (section === "agogo") {
      const k = up(2);
      const low = ARM_PATTERN.agogo[Math.floor((((beat * 4) % 16) + 16) % 16)] < 0;
      const at = hush ? fromChest(0.24, 1.84, 0.14) : fromChest(0.17, 1.28, 0.36);
      const axis = V(-0.12, 0.98, 0.12).normalize();
      rig.hold(DRUM, at, axis, V(0.3, 0, 1).normalize());
      rig.arm("L", at, axis, outL);
      if (hush) return freeze("R");
      const bell = at.clone().add(V(-0.02, low ? 0.07 : 0.185, 0.05));
      strike("R", bell, V(-0.35, 0.8, 0.5).normalize(), k, 0.27, bell.clone().add(V(-0.3, 0.0, 0.0)), 0.11, 0.8);
    } else {
      // Sixteenths, pushed away and pulled back, higher when they're the ones being heard.
      const shake = quiet ? 0 : Math.sin(beat * Math.PI * 4);
      const high = hush ? 0.5 : who.starring ? 0.34 : quiet ? -0.12 : 0.05;
      const at = fromChest(0, 1.36 + high, 0.36 - high * 0.25 + shake * 0.055);
      const face = V(0, 0.985, 0.17 + shake * 0.12).normalize();
      rig.hold(DRUM, at, face, Z);
      for (const side of ["L", "R"] as const)
        rig.arm(side, at.clone().add(V(side === "L" ? 0.205 : -0.205, 0, 0)), face, side === "L" ? outL : outR);
    }
  }

  /** You: white suit, straw hat, back to the road. */
  mestre(place: Matrix4, step: Step, call: CallId | null, landing: number) {
    if (this.row >= this.max) return;
    const { wardrobe: w, rig, row } = this;
    for (const key of ["head.d", "hair.crop", "beard", "shirt.slim", "legs.slim", "hat.boater", "sash.shirt"]) w.wear(key, row);
    w.tint(row, "own", FULL);
    w.tint(row, "skin", MESTRE.skin);
    w.tint(row, "hair", MESTRE.hairColor);
    w.tint(row, "top", WHITE);
    w.tint(row, "legs", WHITE);
    w.tint(row, "ink", RED);
    w.tint(row, "shoe", WHITE);
    dance(rig, step, 1.15, 0.03, { yaw: 0, pitch: 0 }, true);
    const pump = Math.abs(Math.sin(Math.PI * step.beat));
    const rest = rig.joint("chest");
    const from = (x: number, y: number, z: number) => V(x - rest.x, y - rest.y, z - rest.z).applyMatrix4(rig.at.chest);
    const arm = (side: "L" | "R", x: number, y: number, z: number) => {
      const s = side === "L" ? 1 : -1;
      rig.arm(side, from(s * x, y, z), V(-s * 0.3, 0.9, 0.3).normalize(), V(s * 0.9, -0.4, -0.3));
    };
    if (step.hush) {
      arm("R", 0.2, 1.93, 0.1);
      arm("L", 0.42, 1.55, 0.24);
    } else if (landing > 0) {
      const y = 1.05 + landing * 0.75;
      arm("R", 0.3, y, 0.36);
      arm("L", 0.3, y, 0.36);
    } else if (call === "push") {
      arm("R", 0.32, 1.52 + pump * 0.28, 0.24);
      arm("L", 0.32, 1.52 + pump * 0.28, 0.24);
    } else if (call === "feature") {
      arm("R", 0.08, 1.46, 0.52);
      arm("L", 0.3, 1.02 + pump * 0.06, 0.26);
    } else {
      arm("R", 0.3, 1.24 + pump * 0.14, 0.38);
      arm("L", 0.36, 1.2 + (1 - pump) * 0.14, 0.36);
    }
    this.done(place);
  }
}
