/** The band. Posed on the processor so every hand lands on its own part, drawn in a few batches. */
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector2,
  Vector3,
} from "three";
import { ARM_PATTERN, PATTERNS } from "../audio/patterns";
import { SECTION_INFO, type CallId, type Section } from "../game/data";

const UP = new Vector3(0, 1, 0);
const m = new Matrix4();
const q = new Quaternion();
const s = new Vector3();
const v = new Vector3();
const dir = new Vector3();
const tint = new Color();

class Batch {
  readonly mesh: InstancedMesh;
  private n = 0;
  constructor(
    geometry: BufferGeometry,
    material: MeshStandardMaterial,
    private max: number,
  ) {
    this.mesh = new InstancedMesh(geometry, material, max);
    this.mesh.setColorAt(0, tint.set("#fff"));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  start() {
    this.n = 0;
  }
  add(matrix: Matrix4, color: Color) {
    if (this.n >= this.max) return;
    this.mesh.setMatrixAt(this.n, matrix);
    this.mesh.setColorAt(this.n++, color);
  }
  finish() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

const SKIN = ["#e8b08a", "#c98a5e", "#8d5a3b", "#f2c6a4", "#5a3626", "#a86f49"];
const HAIR = ["#17110f", "#3a2116", "#b8562a", "#cfa25a", "#8c8a88", "#17110f"];
const COATS = ["#e0a92b", "#3b5f86", "#77804a", "#b5523c", "#4a4f63", "#5f7f8a"];
const JEANS = ["#26344f", "#1c1f29", "#48576f", "#3b332d"];
const FEATHERS = ["#ff2f68", "#ffb21f", "#ff6a1f", "#1fb2e8", "#a14dff", "#19c48c"];

export interface Look {
  section: Section;
  look: number;
  /** 1 to 6: raincoats at one end, feathers at the other. */
  level: number;
  /** Lost the beat: out of time, and out of colour. */
  lost: boolean;
  resting: boolean;
  spotlit: boolean;
}
export interface Step {
  beat: number;
  /** Moving forwards, or marching on the spot. */
  walking: boolean;
  playing: boolean;
  /** Everyone holds still for the silent bars. */
  hush: boolean;
}

/** How high a stick is between hits: up in the gaps, down on the note. */
function lift(pattern: readonly number[], beat: number, hand: 0 | 1 | 2): number {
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

export class Figures {
  readonly group = new Group();
  private batches: Record<"ball" | "limb" | "torso" | "drum" | "box" | "cone", Batch>;
  private metal: Batch;
  private all: Batch[];
  private root = new Matrix4();

  constructor(lean: boolean, max = 20) {
    const cloth = new MeshStandardMaterial({ roughness: 0.72 });
    const shiny = new MeshStandardMaterial({ roughness: 0.3, metalness: 0.55 });
    const chest = new LatheGeometry(
      [
        [0, -0.09],
        [0.15, -0.085],
        [0.152, -0.02],
        [0.136, 0.12],
        [0.15, 0.27],
        [0.185, 0.42],
        [0.17, 0.5],
        [0.085, 0.555],
        [0, 0.565],
      ].map(([x, y]) => new Vector2(x, y)),
      18,
    );
    this.batches = {
      ball: new Batch(new IcosahedronGeometry(1, lean ? 2 : 3), cloth, max * 40),
      limb: new Batch(new CylinderGeometry(0.84, 1, 1, 10).translate(0, 0.5, 0), cloth, max * 18),
      torso: new Batch(chest, cloth, max),
      drum: new Batch(new CylinderGeometry(1, 1, 1, 28), cloth, max * 8),
      box: new Batch(new BoxGeometry(1, 1, 1), cloth, max * 8),
      cone: new Batch(new ConeGeometry(1, 1, 16), cloth, max * 4),
    };
    this.metal = new Batch(new CylinderGeometry(1, 1, 1, 28), shiny, max * 10);
    this.all = [...Object.values(this.batches), this.metal];
    this.group.add(...this.all.map((b) => b.mesh));
  }
  start() {
    for (const b of this.all) b.start();
  }
  finish() {
    for (const b of this.all) b.finish();
  }

  private part(batch: Batch, at: Vector3, size: [number, number, number], color: Color, turn?: Quaternion) {
    m.compose(at, turn ?? q.identity(), s.set(...size)).premultiply(this.root);
    batch.add(m, color);
  }
  /** A tapered limb between two points. */
  private bone(a: Vector3, b: Vector3, r: number, color: Color, batch = this.batches.limb) {
    dir.subVectors(b, a);
    const length = dir.length();
    if (length < 1e-4) return;
    m.compose(a, q.setFromUnitVectors(UP, dir.divideScalar(length)), s.set(r, length, r)).premultiply(this.root);
    batch.add(m, color);
  }
  /** Two-bone arm or leg that bends towards \`bend\`. */
  private limb(a: Vector3, target: Vector3, l1: number, l2: number, bend: Vector3, r: number, upper: Color, lower: Color) {
    const line = new Vector3().subVectors(target, a);
    const d = Math.min(line.length(), (l1 + l2) * 0.998);
    line.normalize();
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const side = bend.clone().addScaledVector(line, -bend.dot(line)).normalize();
    const joint = a.clone().addScaledVector(line, along).addScaledVector(side, out);
    const end = a.clone().addScaledVector(line, d);
    this.bone(a, joint, r, upper);
    this.part(this.batches.ball, joint, [r * 0.88, r * 0.88, r * 0.88], upper);
    this.bone(joint, end, r * 0.82, lower);
    return end;
  }

  private body(
    place: Matrix4,
    step: Step,
    colors: { skin: Color; hair: Color; top: Color; sleeve: Color; legs: Color; shoe: Color },
    look: number,
    back = false,
  ) {
    this.root.copy(place);
    const { beat } = step;
    const still = step.hush ? 0 : 1;
    const sway = Math.sin(Math.PI * beat) * still;
    const dip = Math.abs(Math.sin(Math.PI * beat)) * still;
    const hip = new Vector3(sway * 0.035, 0.89 - dip * 0.025, 0);
    // Legs first: one foot planted while the other swings through.
    for (const side of [-1, 1]) {
      const t = (((beat / 2 + (side > 0 ? 0.5 : 0)) % 1) + 1) % 1;
      let z: number;
      let y = 0.06;
      if (step.walking && still) {
        z = t < 0.5 ? 0.34 - t * 1.36 : -0.34 + (t - 0.5) * 1.36;
        if (t >= 0.5) y += Math.sin((t - 0.5) * 2 * Math.PI) * 0.13;
        if (back) z = -z;
      } else {
        z = 0;
        if (t >= 0.5) y += Math.sin((t - 0.5) * 2 * Math.PI) * 0.055 * still;
      }
      const foot = new Vector3(side * 0.105 + sway * 0.01, y, z);
      const joint = new Vector3(hip.x + side * 0.085, hip.y, hip.z);
      const ankle = this.limb(joint, foot, 0.43, 0.42, new Vector3(side * 0.1, 0, 1), 0.075, colors.legs, colors.legs)!;
      this.part(this.batches.ball, ankle.add(v.set(0, -0.015, 0.05)), [0.05, 0.045, 0.12], colors.shoe);
    }
    this.part(this.batches.ball, hip, [0.145, 0.11, 0.115], colors.legs);
    const lean = new Quaternion().setFromAxisAngle(v.set(0, 0, 1), -sway * 0.045);
    const waist = hip.clone().add(v.set(0, 0.03, 0));
    m.compose(waist, lean, s.set(1.05, 0.98, 0.74)).premultiply(this.root);
    this.batches.torso.add(m, colors.top);
    const neck = waist.clone().add(new Vector3(0, 0.55, 0).applyQuaternion(lean));
    const head = neck.clone().add(v.set(-sway * 0.012, 0.155 - dip * 0.012, 0.012));
    this.bone(neck.clone().add(v.set(0, -0.04, 0)), head, 0.05, colors.skin);
    this.part(this.batches.ball, head, [0.098, 0.128, 0.11], colors.skin);
    for (const side of [-1, 1]) {
      this.part(this.batches.ball, head.clone().add(v.set(side * 0.037, 0.012, 0.1)), [0.0115, 0.015, 0.008], tint.set("#17110f"));
    }
    this.part(this.batches.ball, head.clone().add(v.set(0, -0.018, 0.108)), [0.014, 0.02, 0.016], colors.skin);
    // Hair: short, bobbed, tied up or big.
    const style = look % 5;
    const cap = head.clone().add(v.set(0, 0.035, -0.02));
    this.part(this.batches.ball, cap, style === 3 ? [0.18, 0.17, 0.17] : [0.108, 0.115, 0.112], colors.hair);
    if (style === 1) this.part(this.batches.ball, head.clone().add(v.set(0, -0.06, -0.055)), [0.115, 0.15, 0.075], colors.hair);
    if (style === 2) this.part(this.batches.ball, head.clone().add(v.set(0, 0.16, -0.05)), [0.058, 0.058, 0.058], colors.hair);
    const shoulder = (side: number) => waist.clone().add(new Vector3(side * 0.178, 0.45, 0).applyQuaternion(lean));
    for (const side of [-1, 1]) this.part(this.batches.ball, shoulder(side), [0.065, 0.062, 0.062], colors.sleeve);
    return { head, waist, shoulder, colors, sway };
  }
  private arm(from: Vector3, to: Vector3, side: number, sleeve: Color, skin: Color) {
    const hand = this.limb(from, to, 0.29, 0.27, new Vector3(side * 0.75, -0.8, -0.35), 0.046, sleeve, skin)!;
    this.part(this.batches.ball, hand, [0.043, 0.046, 0.043], skin);
    return hand;
  }

  musician(place: Matrix4, step: Step, who: Look) {
    const { level, section, look } = who;
    const ink = new Color(SECTION_INFO[section].color);
    const shade = (c: Color | string) => {
      const out = new Color(c);
      if (who.lost) {
        const l = out.r * 0.3 + out.g * 0.55 + out.b * 0.15;
        out.setRGB(0.05 + l * 0.32, 0.055 + l * 0.34, 0.065 + l * 0.37);
      }
      return out;
    };
    const skin = shade(SKIN[look % SKIN.length]);
    const coat = shade(COATS[look % COATS.length]);
    const shirt = shade(ink.clone().lerp(new Color("#ffffff"), 0.06));
    const white = shade("#f4f0e8");
    const gold = shade("#ffb81f");
    const top = level === 1 ? coat : shirt;
    const now = who.lost ? { ...step, beat: step.beat * 0.93 + 0.37 + look } : step;
    const b = this.body(
      place,
      now,
      {
        skin,
        hair: shade(HAIR[Math.floor(look / 7) % HAIR.length]),
        top,
        sleeve: top,
        legs: level >= 4 ? white : shade(JEANS[look % JEANS.length]),
        shoe: level >= 4 ? white : shade("#1c1a1e"),
      },
      look,
    );
    const forearm = level === 1 ? coat : skin;

    // What they've got on their heads says how far the band has come.
    const crown = b.head.clone().add(v.set(0, 0.095, -0.01));
    if (level === 1 && look % 3 !== 0) this.part(this.batches.ball, crown, [0.116, 0.085, 0.118], shade(ink));
    if (level === 3 || level === 4 || level === 5) {
      this.part(this.batches.drum, crown.clone().add(v.set(0, -0.005, 0)), [0.2, 0.012, 0.2], white);
      this.part(this.batches.drum, crown.clone().add(v.set(0, 0.045, 0)), [0.107, 0.09, 0.107], white);
      this.part(this.batches.drum, crown.clone().add(v.set(0, 0.02, 0)), [0.11, 0.032, 0.11], shade(ink));
    }
    if (level >= 5) {
      // Sash.
      this.part(
        this.batches.box,
        b.waist.clone().add(v.set(0.02, 0.29, 0.128)),
        [0.05, 0.47, 0.012],
        gold,
        new Quaternion().setFromAxisAngle(v.set(0, 0, 1), 0.62),
      );
    }
    if (level === 6) {
      this.part(this.batches.drum, crown.clone().add(v.set(0, -0.02, 0)), [0.116, 0.06, 0.12], gold);
      const plumes = 9;
      for (let i = 0; i < plumes; i++) {
        const a = (i / (plumes - 1) - 0.5) * 2.5;
        const wave = Math.sin(step.beat * Math.PI + i * 0.6) * 0.05;
        const turn = new Quaternion().setFromAxisAngle(v.set(0, 0, 1), -a + wave);
        const long = 0.27 - Math.abs(a) * 0.05;
        const at = crown.clone().add(new Vector3(0, long + 0.05, -0.05).applyQuaternion(turn));
        this.part(this.batches.ball, at, [0.055, long, 0.02], shade(FEATHERS[(i + look) % 2 ? look % 6 : (look + 1) % 6]), turn);
      }
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) {
          const turn = new Quaternion().setFromAxisAngle(v.set(0, 0, 1), -side * (0.7 + i * 0.42));
          this.part(
            this.batches.ball,
            b.shoulder(side).add(new Vector3(0, 0.15, -0.02).applyQuaternion(turn)),
            [0.042, 0.15, 0.022],
            i % 2 ? gold : shade(ink),
            turn,
          );
        }
    }

    const beat = now.beat;
    const quiet = now.hush || !now.playing || who.resting;
    const up = (hand: 0 | 1 | 2) => (quiet ? 0.35 : lift(ARM_PATTERN[section], beat, hand));
    const shell = shade(ink);
    const tilt = (x: number, z = 0) =>
      new Quaternion().setFromAxisAngle(v.set(1, 0, 0), x).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), z));
    const drum = (at: Vector3, r: number, h: number, turn: Quaternion) => {
      this.part(this.batches.drum, at, [r, h, r], shell, turn);
      const cap = (d: number) => at.clone().add(new Vector3(0, d, 0).applyQuaternion(turn));
      for (const e of [-1, 1]) this.part(this.metal, cap(e * (h / 2 - 0.012)), [r * 1.045, 0.034, r * 1.045], shade("#d9dde3"), turn);
      this.part(this.batches.drum, cap(h / 2 + 0.008), [r * 0.97, 0.012, r * 0.97], white, turn);
    };
    const stick = (from: Vector3, to: Vector3, mallet = false) => {
      this.bone(from, to, 0.011, shade("#e8c79a"));
      if (mallet) this.part(this.batches.ball, to, [0.055, 0.055, 0.055], white);
    };
    const R = b.shoulder(1);
    const L = b.shoulder(-1);
    if (section === "surdo") {
      const turn = tilt(0.5);
      const at = new Vector3(0.02 + b.waist.x, 0.86, 0.37);
      drum(at, 0.285, 0.5, turn);
      const k = up(2);
      const hand = this.arm(R, new Vector3(0.22, 1.22 + k * 0.42, 0.42 + k * 0.02), 1, forearm, skin);
      stick(hand, new Vector3(0.07 + k * 0.1, 1.12 + k * 0.72, 0.52 + k * 0.05), true);
      this.arm(L, new Vector3(-0.16, 1.15 + (quiet ? 0 : 0.05 * Math.abs(Math.sin(Math.PI * beat))), 0.4), -1, forearm, skin);
    } else if (section === "caixa" || section === "repinique") {
      const snare = section === "caixa";
      const turn = tilt(0.35, 0.12);
      drum(new Vector3(b.waist.x, snare ? 0.99 : 0.9, 0.33), snare ? 0.2 : 0.155, snare ? 0.15 : 0.36, turn);
      const topY = snare ? 1.09 : 1.1;
      for (const [side, from, n] of [
        [1, R, 0],
        [-1, L, 1],
      ] as const) {
        const k = up(snare ? n : 2) * (snare ? 1 : n ? 0.4 : 1);
        const hand = this.arm(from, new Vector3(side * 0.2, topY + 0.1 + k * 0.17, 0.24), side, forearm, skin);
        if (snare || !n) stick(hand, new Vector3(side * 0.05, topY + 0.03 + k * 0.32, 0.42));
      }
    } else if (section === "tamborim") {
      const k = up(2);
      const hold = this.arm(L, new Vector3(-0.17, 1.42, 0.36), -1, forearm, skin);
      drum(hold.clone().add(v.set(0.1, 0.05, 0.03)), 0.105, 0.05, tilt(0.5, -0.3));
      const hand = this.arm(R, new Vector3(0.17, 1.5 + k * 0.12, 0.34), 1, forearm, skin);
      stick(hand, new Vector3(-0.04 + k * 0.07, 1.52 + k * 0.24, 0.42));
    } else if (section === "agogo") {
      const k = up(2);
      const hold = this.arm(L, new Vector3(-0.15, 1.3, 0.38), -1, forearm, skin);
      for (const [dy, r] of [
        [0.02, 0.06],
        [0.15, 0.046],
      ]) {
        const at = hold.clone().add(v.set(0.1, dy, 0.05));
        this.part(this.batches.cone, at, [r, 0.2, r], shade("#ffc53d"), new Quaternion().setFromAxisAngle(v.set(0, 0, 1), 1.75));
        this.bone(hold, at.clone().add(v.set(0.03, 0, 0)), 0.012, shade("#d9dde3"));
      }
      const hand = this.arm(R, new Vector3(0.2, 1.33 + k * 0.14, 0.34), 1, forearm, skin);
      stick(hand, new Vector3(0.02 + k * 0.05, 1.36 + k * 0.22, 0.45));
    } else {
      const shake = quiet ? 0 : Math.sin(beat * Math.PI * 4) * 0.085;
      const at = new Vector3(0, 1.38, 0.38 + shake);
      for (const [side, from] of [
        [1, R],
        [-1, L],
      ] as const)
        this.arm(from, at.clone().add(v.set(side * 0.2, 0, -0.01)), side, forearm, skin);
      for (const dy of [-0.055, 0.055]) {
        this.part(this.batches.box, at.clone().add(v.set(0, dy, 0)), [0.4, 0.018, 0.03], shell);
        for (let i = -3; i <= 3; i++) {
          this.part(this.metal, at.clone().add(v.set(i * 0.052, dy + 0.026, shake * 0.12)), [0.027, 0.02, 0.027], shade("#eef1f5"));
        }
      }
    }
    if (section !== "tamborim" && section !== "agogo" && section !== "chocalho") {
      // Strap.
      this.bone(L.clone().add(v.set(0.05, 0.05, 0.05)), new Vector3(0.17, 1.02, 0.17), 0.016, white);
    }
  }

  /** You: white suit, straw hat, back to the road. */
  mestre(place: Matrix4, step: Step, call: CallId | null, hush: boolean, landing: number) {
    const suit = new Color("#f7f3ea");
    const skin = new Color("#a86f49");
    const b = this.body(
      place,
      step,
      { skin, hair: new Color("#17110f"), top: suit, sleeve: suit, legs: suit, shoe: new Color("#1c1a1e") },
      0,
      true,
    );
    const crown = b.head.clone().add(v.set(0, 0.095, -0.01));
    this.part(this.batches.drum, crown.clone().add(v.set(0, -0.005, 0)), [0.2, 0.012, 0.2], suit);
    this.part(this.batches.drum, crown.clone().add(v.set(0, 0.05, 0)), [0.108, 0.1, 0.108], suit);
    this.part(this.batches.drum, crown.clone().add(v.set(0, 0.02, 0)), [0.112, 0.036, 0.112], new Color("#e0264f"));
    this.part(this.batches.box, b.waist.clone().add(v.set(0, 0.34, 0.125)), [0.035, 0.3, 0.012], new Color("#e0264f"));
    const pump = Math.abs(Math.sin(Math.PI * step.beat));
    const R = b.shoulder(1);
    const L = b.shoulder(-1);
    const arm = (from: Vector3, x: number, y: number, z: number, side: number) => this.arm(from, new Vector3(x, y, z), side, suit, skin);
    if (hush) {
      arm(R, 0.24, 1.95, 0.08, 1);
      arm(L, -0.24, 1.95, 0.08, -1);
    } else if (landing > 0) {
      arm(R, 0.3, 1.15 + landing * 0.7, 0.35, 1);
      arm(L, -0.3, 1.15 + landing * 0.7, 0.35, -1);
    } else if (call === "push") {
      arm(R, 0.32, 1.55 + pump * 0.3, 0.22, 1);
      arm(L, -0.32, 1.55 + pump * 0.3, 0.22, -1);
    } else if (call === "feature") {
      arm(R, 0.12, 1.5, 0.5, 1);
      arm(L, -0.28, 1.0 + pump * 0.06, 0.2, -1);
    } else {
      arm(R, 0.34, 1.25 + pump * 0.14, 0.34, 1);
      arm(L, -0.34, 1.25 + pump * 0.14, 0.34, -1);
    }
  }
}
