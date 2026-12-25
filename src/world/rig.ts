/** Skeletons without a scene graph: work out where each joint is, and write one matrix per bone. */
import { Matrix4, Quaternion, Vector3 } from "three";
import type { Skeleton } from "./models";

/** Bones that hold things follow the body's own seventeen. */
export const DRUM = 17;
export const STICK_R = 18;
export const STICK_L = 19;
export const BONE_COUNT = 20;

const UPPER = 0.285;
const FORE = 0.25;
const THIGH = 0.42;
const SHIN = 0.416;
const HEAD_SIZE = 1.11;

const X = new Vector3();
const Z = new Vector3();
const m = new Matrix4();

/** A frame with y along a limb and z as near as it can get to `front`. */
function frame(out: Matrix4, at: Vector3, along: Vector3, front: Vector3) {
  Z.copy(front).addScaledVector(along, -front.dot(along));
  if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1).addScaledVector(along, -along.z);
  Z.normalize();
  X.crossVectors(along, Z);
  return out.makeBasis(X, along, Z).setPosition(at);
}

const NAMES = ["pelvis", "spine", "chest", "neck", "head"] as const;
type Spine = (typeof NAMES)[number];
export type Side = "L" | "R";
const FORWARD = new Vector3(0, 0, 1);
const DOWN = new Vector3(0, -1, 0);

export class Rig {
  readonly matrices: Matrix4[] = Array.from({ length: BONE_COUNT }, () => new Matrix4());
  private rest = new Map<string, Vector3>();
  private unbind: Matrix4[] = [];
  private index = new Map<string, number>();
  /** Where the spine's bones are now. Limbs hang from these. */
  readonly at: Record<Spine, Matrix4> = {
    pelvis: new Matrix4(),
    spine: new Matrix4(),
    chest: new Matrix4(),
    neck: new Matrix4(),
    head: new Matrix4(),
  };

  constructor(skeleton: Skeleton) {
    const { bones, joints, along, grip } = skeleton;
    bones.forEach((b, i) => {
      this.index.set(b, i);
      this.rest.set(b, new Vector3(...joints[i]));
    });
    const down = new Vector3(...along);
    const front = new Vector3(...grip);
    this.unbind = bones.map((b) => {
      const at = this.rest.get(b)!;
      const f = new Matrix4();
      const limb = b.slice(0, -1);
      const mirror = b.endsWith("R") ? -1 : 1;
      if (limb === "arm" || limb === "fore" || limb === "hand") frame(f, at, new Vector3(down.x * mirror, down.y, down.z), front);
      else if (limb === "thigh" || limb === "shin") {
        const to = this.rest.get((limb === "thigh" ? "shin" : "foot") + b.slice(-1))!;
        frame(f, at, new Vector3().subVectors(to, at).normalize(), FORWARD);
      } else if (limb === "foot") frame(f, at, DOWN, FORWARD);
      else f.makeTranslation(at);
      return f.invert();
    });
  }
  joint(name: string) {
    return this.rest.get(name)!;
  }
  private set(name: string, now: Matrix4) {
    const i = this.index.get(name)!;
    this.matrices[i].multiplyMatrices(now, this.unbind[i]);
  }
  /** Stack the spine from the hips up. Turns are local, in the order they are given. */
  spine(hip: Vector3, turns: Record<Spine, Quaternion>) {
    let below: Spine | null = null;
    for (const name of NAMES) {
      const at = this.at[name];
      m.makeRotationFromQuaternion(turns[name]);
      if (!below) at.makeTranslation(hip).multiply(m);
      else {
        const a = this.rest.get(name)!;
        const b = this.rest.get(below)!;
        at.makeTranslation(a.x - b.x, a.y - b.y, a.z - b.z)
          .premultiply(this.at[below])
          .multiply(m);
      }
      if (name === "head") {
        const grown = at.clone().scale(X.setScalar(HEAD_SIZE));
        this.set(name, grown);
      } else this.set(name, at);
      below = name;
    }
  }
  /** Bend an arm so its hand closes round `grip`, holding something that points along `axis`. */
  arm(side: Side, grip: Vector3, axis: Vector3, elbow: Vector3) {
    const s = side === "L" ? 1 : -1;
    const chest = this.rest.get("chest")!;
    const from = this.rest.get("armL")!.clone().sub(chest);
    from.x *= s;
    from.applyMatrix4(this.at.chest);
    const reach = 0.075;
    const joint = new Vector3();
    const end = bend(from, grip, UPPER, FORE + reach, elbow, joint);
    const upper = new Vector3().subVectors(joint, from).normalize();
    const fore = new Vector3().subVectors(end, joint).normalize();
    const wrist = joint.clone().addScaledVector(fore, FORE);
    const f = new Matrix4();
    this.set("arm" + side, frame(f, from, upper, fore.clone()));
    // Half the wrist's twist happens along the forearm.
    const inside = upper.clone().negate();
    inside.addScaledVector(fore, -inside.dot(fore)).normalize();
    this.set("fore" + side, frame(f, joint, fore, inside.add(axis)));
    const along = fore
      .clone()
      .addScaledVector(axis, -fore.dot(axis) * 0.85)
      .normalize();
    this.set("hand" + side, frame(f, wrist, along, axis));
    return end;
  }
  leg(side: Side, ankle: Vector3, pitch: number, out = 0) {
    const s = side === "L" ? 1 : -1;
    const from = this.rest.get("thighL")!.clone().sub(this.rest.get("pelvis")!);
    from.x *= s;
    from.applyMatrix4(this.at.pelvis);
    const joint = new Vector3();
    const front = new Vector3(s * (0.12 + out), 0, 1).normalize();
    const end = bend(from, ankle, THIGH, SHIN, front, joint);
    const f = new Matrix4();
    const upper = new Vector3().subVectors(joint, from).normalize();
    const lower = new Vector3().subVectors(end, joint).normalize();
    this.set("thigh" + side, frame(f, from, upper, front));
    this.set("shin" + side, frame(f, joint, lower, front));
    const toe = new Vector3(s * (0.1 + out), -Math.sin(pitch), Math.cos(pitch)).normalize();
    const down = new Vector3(0, -Math.cos(pitch), -Math.sin(pitch));
    this.set("foot" + side, frame(f, end, down, toe));
  }
  /** Something held or worn: y runs along it, z is its front. */
  hold(bone: number, at: Vector3, along: Vector3, front: Vector3) {
    return frame(this.matrices[bone], at, along, front);
  }
  /** Put the finished pose somewhere in the world, as rows of a 3 by 4 matrix per bone. */
  write(place: Matrix4, out: Float32Array, offset: number) {
    for (let b = 0; b < BONE_COUNT; b++) {
      const e = m.multiplyMatrices(place, this.matrices[b]).elements;
      for (let r = 0; r < 3; r++) {
        const o = offset + (b * 3 + r) * 4;
        out[o] = e[r];
        out[o + 1] = e[4 + r];
        out[o + 2] = e[8 + r];
        out[o + 3] = e[12 + r];
      }
    }
  }
}

/** Two bones that reach for a target. Returns where they got to, and puts the middle joint in `joint`. */
export function bend(from: Vector3, to: Vector3, a: number, b: number, towards: Vector3, joint: Vector3): Vector3 {
  const line = new Vector3().subVectors(to, from);
  const d = Math.max(Math.abs(a - b) + 0.01, Math.min(line.length(), (a + b) * 0.997));
  line.normalize();
  const along = (a * a - b * b + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, a * a - along * along));
  const side = towards.clone().addScaledVector(line, -towards.dot(line));
  if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
  side.normalize();
  joint.copy(from).addScaledVector(line, along).addScaledVector(side, out);
  return from.clone().addScaledVector(line, d);
}
