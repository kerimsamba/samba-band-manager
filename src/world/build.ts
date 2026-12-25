import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three";

export type Tint = Color | string;
const box = new BoxGeometry(1, 1, 1).toNonIndexed();
const cylinder = new CylinderGeometry(1, 1, 1, 10).toNonIndexed();
const octagon = new CylinderGeometry(1, 1, 1, 8, 1, false, Math.PI / 8).toNonIndexed();
const cone = new ConeGeometry(1, 1, 10).toNonIndexed();
const roof = (() => {
  // A ridge running along z, one unit in every direction.
  const g = new BufferGeometry();
  const v = [
    -0.5, 0, 0.5, 0.5, 0, 0.5, 0, 1, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5, 0, 1, -0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, 0, 1, -0.5, 0.5, 0, 0.5, 0, 1,
    -0.5, 0, 1, 0.5, -0.5, 0, -0.5, -0.5, 0, 0.5, 0, 1, 0.5, -0.5, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5,
  ];
  g.setAttribute("position", new Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
})();
const ball = new IcosahedronGeometry(1, 2);
const plane = new PlaneGeometry(1, 1).toNonIndexed();
const SHAPES = { box, cylinder, octagon, cone, roof, ball, plane };
export type Shape = keyof typeof SHAPES;

const m = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const p = new Vector3();
const s = new Vector3();
const n = new Vector3();
const tint = new Color();

/** Collects simple shapes into one mesh, so a whole street is a handful of draw calls. */
export class Builder {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private glow: number[] = [];
  /** Applied to everything added, for putting a building on its plot. */
  base = new Matrix4();

  add(
    shape: Shape,
    at: [number, number, number],
    size: [number, number, number],
    color: Tint,
    glow = 0,
    turn: [number, number, number] = [0, 0, 0],
  ) {
    const g = SHAPES[shape];
    m.compose(p.set(...at), q.setFromEuler(e.set(...turn)), s.set(...size)).premultiply(this.base);
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    tint.set(color);
    const flip = m.determinant() < 0;
    const inverse = m.clone().invert().transpose();
    for (let i = 0; i < pos.count; i++) {
      // Mirrored plots need their triangles wound the other way.
      const j = flip ? i - (i % 3) + (2 - (i % 3)) : i;
      p.fromBufferAttribute(pos, j).applyMatrix4(m);
      n.fromBufferAttribute(nor, j).transformDirection(inverse);
      this.position.push(p.x, p.y, p.z);
      this.normal.push(n.x, n.y, n.z);
      this.color.push(tint.r, tint.g, tint.b);
      this.glow.push(glow);
    }
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: Tint, glow = 0) {
    this.add("box", [x, y, z], [w, h, d], color, glow);
  }
  /** A triangle hanging from two points on a string. Its tip is the loose end. */
  flag(a: [number, number, number], c: [number, number, number], drop: number, color: Tint) {
    tint.set(color);
    const tip = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - drop, (a[2] + c[2]) / 2];
    n.set(c[2] - a[2], 0, a[0] - c[0]).normalize();
    if (n.z < 0) n.negate();
    for (const v of [a, tip, c]) {
      this.position.push(v[0], v[1], v[2]);
      this.normal.push(n.x, n.y, n.z);
      this.color.push(tint.r, tint.g, tint.b);
      this.glow.push(0.2);
    }
  }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.normal, 3));
    g.setAttribute("color", new Float32BufferAttribute(this.color, 3));
    g.setAttribute("glow", new Float32BufferAttribute(this.glow, 1));
    return g;
  }
}
