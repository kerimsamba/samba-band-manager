/** Everyone who isn't in the band. Dancing happens on the graphics card. */
import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Object3D,
} from "three";
import { random, type Rng } from "../game/rng";
import { paintMaterial } from "./paint";

const CLOTHES = ["#ff3d6e", "#ff8a1f", "#ffd21f", "#23c48e", "#1fb2e8", "#a56bff", "#ff6fc4", "#b7f060", "#f5f1e6", "#2f56d9"];

/** Lean people have a quarter of the triangles, for phones. */
function personGeometry(lean: boolean): BufferGeometry {
  const round = lean ? 1 : 2;
  const parts: [BufferGeometry, number][] = [
    [new CylinderGeometry(0.17, 0.15, 0.56, 9).scale(1.15, 1, 0.72).translate(0, 1.13, 0), 0],
    [new IcosahedronGeometry(0.17, round).scale(1.15, 0.5, 0.72).translate(0, 1.4, 0), 0],
    [new CylinderGeometry(0.085, 0.06, 0.84, 7).translate(-0.09, 0.44, 0), 3],
    [new CylinderGeometry(0.085, 0.06, 0.84, 7).translate(0.09, 0.44, 0), 3],
    [new CylinderGeometry(0.05, 0.055, 0.12, 6).translate(0, 1.48, 0), 1],
    [new IcosahedronGeometry(0.115, round).scale(0.92, 1.18, 1).translate(0, 1.62, 0), 1],
    [new IcosahedronGeometry(0.125, round).scale(1, 0.95, 1.02).translate(0, 1.665, -0.028), 2],
    [new IcosahedronGeometry(0.014, 0).translate(-0.04, 1.628, 0.108), 4],
    [new IcosahedronGeometry(0.014, 0).translate(0.04, 1.628, 0.108), 4],
  ];
  const position: number[] = [];
  const normal: number[] = [];
  const part: number[] = [];
  const down: number[] = [];
  const push = (g: BufferGeometry, kind: number, rest?: BufferGeometry) => {
    const a = g.index ? g.toNonIndexed() : g;
    const b = rest ? (rest.index ? rest.toNonIndexed() : rest) : a;
    const pa = a.getAttribute("position");
    const pb = b.getAttribute("position");
    const na = a.getAttribute("normal");
    for (let i = 0; i < pa.count; i++) {
      position.push(pa.getX(i), pa.getY(i), pa.getZ(i));
      normal.push(na.getX(i), na.getY(i), na.getZ(i));
      down.push(pb.getX(i), pb.getY(i), pb.getZ(i));
      part.push(kind);
    }
  };
  for (const [g, kind] of parts) push(g, kind);
  for (const side of [-1, 1]) {
    const arm = () => new CylinderGeometry(0.042, 0.05, 0.56, 6);
    push(
      arm()
        .rotateZ(-side * 0.38)
        .translate(side * 0.29, 1.63, 0.03),
      0,
      arm()
        .rotateZ(side * 0.13)
        .translate(side * 0.235, 1.13, 0.02),
    );
    const hand = () => new IcosahedronGeometry(0.052, 1);
    push(hand().translate(side * 0.405, 1.93, 0.03), 1, hand().translate(side * 0.275, 0.83, 0.02));
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  g.setAttribute("aDown", new Float32BufferAttribute(down, 3));
  g.setAttribute("aPart", new Float32BufferAttribute(part, 1));
  g.setAttribute("color", new Float32BufferAttribute(new Float32Array(position.length).fill(1), 3));
  g.setAttribute("glow", new Float32BufferAttribute(new Float32Array(position.length / 3), 1));
  return g;
}

/** aSeed: phase, how good the band must be before they turn up, look, liveliness. */
const HEAD = /* glsl */ `attribute vec4 aSeed; varying float vLook;`;
const DANCE = /* glsl */ `
  vec3 spot = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
  float there = aSeed.y < -.5 ? 1. : smoothstep(-1.5, 1.5, uFront - spot.z);
  float mood = reachAt(spot.z) * smoothstep(-2., 3., uFront - spot.z);
  if (aSeed.y < -.5) mood = max(mood, -aSeed.y - 1.);
  float shown = aSeed.y < 0. ? 1. : smoothstep(aSeed.y, aSeed.y + .07, mood) * there;
  shown *= 1. + .35 * sin(shown * 3.1416);
  float hop = abs(sin(3.14159 * (uBeat * (aSeed.w > .75 ? 1. : .5) + aSeed.x * .22)));
  float joy = smoothstep(.2, .85, mood) * (1. - uHush);
`;
const personMaterial = () =>
  paintMaterial({
    vertexHead: `${HEAD} attribute vec3 aDown; attribute float aPart; varying float vPart;`,
    vertex: `${DANCE}
      vPart = aPart; vLook = aSeed.z;
      float up = joy * smoothstep(.3, .5, fract(aSeed.x * 7.3)) * (.6 + .4 * hop);
      if (uHush > .5) up = 1. * step(.4, fract(aSeed.x * 3.7)) * step(.3, mood);
      transformed = mix(aDown, position, up);
      transformed.x += sin(3.14159 * uBeat + aSeed.x * 6.) * .07 * joy * transformed.y;
      transformed.y += hop * .26 * joy;
      if (aSeed.w > 1.5) transformed.y = max(transformed.y, 1.02);
      else transformed *= shown;
      if (aSeed.w > 1.5) transformed.xz *= min(1., shown), transformed.y = mix(1.02, transformed.y, min(1., shown));`,
    fragmentHead: "varying float vPart; varying float vLook;",
    color: `
      vec3 skins[6]; skins[0]=vec3(.92,.66,.5); skins[1]=vec3(.8,.49,.32); skins[2]=vec3(.5,.26,.15); skins[3]=vec3(.96,.74,.6); skins[4]=vec3(.32,.16,.1); skins[5]=vec3(.66,.38,.23);
      vec3 hairs[5]; hairs[0]=vec3(.05,.035,.03); hairs[1]=vec3(.23,.1,.05); hairs[2]=vec3(.75,.26,.07); hairs[3]=vec3(.8,.62,.3); hairs[4]=vec3(.6,.6,.62);
      if (vPart > 3.5) c = vec3(.04,.03,.04);
      else if (vPart > 2.5) c = mix(vec3(.06,.09,.17), vec3(.3,.26,.22), step(.6, fract(vLook * 51.)));
      else if (vPart > 1.5) c = hairs[int(mod(vLook * 37., 5.))];
      else if (vPart > .5) c = skins[int(mod(vLook * 23., 6.))];
      g = greyOf(c);`,
  });

const umbrellaGeometry = () => {
  const g = new ConeGeometry(0.6, 0.24, 8, 1, true).toNonIndexed();
  const pos = g.getAttribute("position");
  const count = pos.count;
  const colors: number[] = [];
  const inks = ["#ff3d6e", "#ffd21f", "#23c48e", "#1fb2e8"].map((c) => new Color(c));
  for (let i = 0; i < count; i += 3) {
    const x = pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2);
    const z = pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2);
    const panel = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8) % 4;
    for (let k = 0; k < 3; k++) colors.push(...inks[panel].toArray());
  }
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setAttribute("glow", new Float32BufferAttribute(new Float32Array(count).fill(0.15), 1));
  return g.translate(0, 2.08, 0);
};
const umbrellaMaterial = () =>
  paintMaterial({
    side: 2,
    vertexHead: HEAD,
    vertex: `${DANCE}
      vLook = aSeed.z;
      float a = uBeat * 1.4 * joy + aSeed.x * 6.; mat2 turn = mat2(cos(a), -sin(a), sin(a), cos(a));
      transformed.xz = turn * transformed.xz;
      transformed.y += hop * .4 * joy;
      transformed.xy += vec2(.16, 0.);
      transformed *= shown;`,
    fragmentHead: "varying float vLook;",
    color: "g *= .32 + .3 * fract(vLook * 9.);",
  });

export interface Spot {
  x: number;
  y: number;
  z: number;
  turn: number;
  /** Negative: always there. Otherwise the reach needed before they come out. */
  needs: number;
  umbrella?: boolean;
  size?: number;
  /** Leaning out of a window, so only the top half shows. */
  window?: boolean;
}
const dummy = new Object3D();
const tint = new Color();

export class Crowd {
  readonly people: InstancedMesh;
  readonly umbrellas: InstancedMesh;
  constructor(spots: Spot[], rng: Rng, lean = false) {
    const capacity = spots.length;
    this.people = new InstancedMesh(personGeometry(lean), personMaterial(), Math.max(1, capacity));
    const covered = spots.filter((s) => s.umbrella);
    this.umbrellas = new InstancedMesh(umbrellaGeometry(), umbrellaMaterial(), Math.max(1, covered.length));
    const seeds = new Float32Array(capacity * 4 || 4);
    const brolly = new Float32Array(covered.length * 4 || 4);
    let u = 0;
    spots.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.turn, 0);
      dummy.scale.setScalar((s.size ?? 1) * (0.9 + random(rng) * 0.25));
      dummy.updateMatrix();
      this.people.setMatrixAt(i, dummy.matrix);
      this.people.setColorAt(i, tint.set(CLOTHES[Math.floor(random(rng) * CLOTHES.length)]));
      const seed = [random(rng) * 9, s.needs, random(rng), s.window ? 2 : random(rng)];
      seeds.set(seed, i * 4);
      if (s.umbrella) {
        this.umbrellas.setMatrixAt(u, dummy.matrix);
        brolly.set(seed, u++ * 4);
      }
    });
    this.people.geometry.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 4));
    this.umbrellas.geometry.setAttribute("aSeed", new InstancedBufferAttribute(brolly, 4));
    this.people.count = spots.length;
    this.umbrellas.count = covered.length;
    this.people.frustumCulled = this.umbrellas.frustumCulled = false;
    this.people.receiveShadow = true;
  }
  place(i: number, matrix: Matrix4) {
    this.people.setMatrixAt(i, matrix);
  }
  dispose() {
    for (const m of [this.people, this.umbrellas]) {
      m.geometry.dispose();
      (m.material as { dispose(): void }).dispose();
      m.dispose();
    }
  }
}
