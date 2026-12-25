/**
 * Everyone who isn't in the band. A handful of dances are worked out once, on the band's own
 * skeleton, and stored in a texture; after that the graphics card does all the dancing.
 */
import {
  BufferGeometry,
  Color,
  DataTexture,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  NearestFilter,
  Object3D,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  Vector3,
} from "three";
import { random, type Rng } from "../game/rng";
import type { Assets } from "./assets";
import { lighten, sharpen } from "./kit";
import { dance, type Step } from "./figures";
import { carriedBy, type Skeleton } from "./models";
import { FRONT, KERB, paint, paintMaterial, PAINT_VERTEX, STRETCH } from "./paint";
import { SKIN, HAIR_COLORS } from "./people";
import { BONE_COUNT, Rig, STICK_R } from "./rig";

const CLOTHES = [
  "#e8285a",
  "#f07a1c",
  "#f2c21a",
  "#1fa978",
  "#1b93c8",
  "#8450e0",
  "#e85aa8",
  "#9fd048",
  "#efe9da",
  "#2a4cc0",
  "#1b1d24",
  "#7c2038",
];
const COATS = ["#1c2230", "#3a4032", "#5a3a28", "#22303f", "#4a1f2a", "#7a6a50", "#2c2c30"];

const FRAMES = 64;
const LOOP = 4;
/** In the order they sit in the texture. */
const CLIPS = ["cold", "brolly", "clap", "wave", "jump", "film", "twirl", "lean", "follow"] as const;
type Clip = (typeof CLIPS)[number];
const clip = (name: Clip) => CLIPS.indexOf(name);

let baked: { data: DataTexture; from: Skeleton } | null = null;
function bake(skeleton: Skeleton): DataTexture {
  if (baked?.from === skeleton) return baked.data;
  const row = BONE_COUNT * 3 * 4;
  const out = new Float32Array(row * FRAMES * CLIPS.length);
  const rig = new Rig(skeleton);
  const here = new Matrix4();
  const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const rest = rig.joint("chest").clone();
  const up = V(0, 1, 0);
  const front = V(0, 0, 1);
  const chest = (x: number, y: number, z: number) => V(x - rest.x, y - rest.y, z - rest.z).applyMatrix4(rig.at.chest);
  CLIPS.forEach((name, c) => {
    for (let f = 0; f < FRAMES; f++) {
      const beat = (f / FRAMES) * LOOP;
      const bounce = Math.abs(Math.sin(Math.PI * beat));
      const sway = Math.sin((Math.PI * beat) / 2);
      const step: Step = { beat, walking: name === "follow", playing: true, hush: false, drive: 1, hit: 0 };
      const size = { cold: 0, brolly: 0, clap: 0.9, wave: 1.25, jump: 1.6, film: 0.4, twirl: 1.1, lean: 0.5, follow: 1.1 }[name];
      if (size === 0) step.hush = true;
      // Leaning out over the sill bends you at the waist.
      dance(rig, step, size, name === "lean" ? 0.62 : name === "cold" ? 0.1 : -0.03, {
        yaw: size === 0 ? Math.sin((Math.PI * beat) / 2) * 0.12 : 0,
        pitch: name === "wave" || name === "jump" ? -0.14 : 0.03,
      });
      const outward = (s: number) => V(s * 0.8, -0.5, -0.35);
      const arm = (s: 1 | -1, at: Vector3, axis: Vector3, elbow = outward(s)) => rig.arm(s > 0 ? "L" : "R", at, axis.normalize(), elbow);
      const pocket = (s: 1 | -1) => arm(s, chest(s * 0.2, 0.96, 0.1), V(-s * 0.3, -0.2, 0.9), V(s, -0.2, -0.5));
      const carry = (at: Vector3, lean = 0) => {
        const axis = V(lean, 1, 0.06).normalize();
        arm(-1, at, V(axis.x, axis.y, axis.z));
        rig.hold(STICK_R, at, axis, front);
      };
      rig.hold(STICK_R, V(0, -5, 0), up, front);
      if (name === "cold") {
        pocket(1);
        pocket(-1);
      } else if (name === "brolly") {
        carry(chest(-0.17, 1.22, 0.27));
        pocket(1);
      } else if (name === "clap") {
        const open = 0.045 + 0.17 * Math.abs(Math.cos(Math.PI * beat));
        for (const s of [1, -1] as const) arm(s, chest(s * open, 1.42 + bounce * 0.05, 0.36), V(0, 0.9, 0.35));
      } else if (name === "wave" || name === "follow") {
        const high = name === "wave" ? 0 : -0.16;
        for (const s of [1, -1] as const)
          arm(s, chest(s * 0.33 + sway * 0.16, 1.92 + high - bounce * 0.06, 0.12), V(-s * 0.2, 0.3, 1), V(s, 0, -0.1));
      } else if (name === "jump") {
        arm(-1, chest(-0.24, 1.72 + bounce * 0.26, 0.2), V(0.2, 0.2, 1), V(-1, 0, 0));
        arm(1, chest(0.32, 1.45 + bounce * 0.3, 0.26), V(-0.2, 0.2, 1), V(1, -0.2, 0));
      } else if (name === "film") {
        carry(chest(-0.07 + sway * 0.02, 1.68, 0.4));
        arm(1, chest(0.06 + sway * 0.02, 1.62, 0.38), V(-0.6, 0.7, 0.2));
      } else if (name === "twirl") {
        carry(chest(-0.27, 1.62 + bounce * 0.12, 0.2), sway * 0.22);
        arm(1, chest(0.4, 1.7 + bounce * 0.12, 0.15), V(-0.3, 0.2, 1), V(1, 0, 0));
      } else {
        arm(1, chest(0.2, 1.08, 0.36), V(-0.9, 0.1, 0.4));
        arm(-1, chest(-0.3 + sway * 0.18, 1.86, 0.3), V(0.1, 0.4, 1), V(-1, 0, 0));
      }
      // Jumpers really leave the ground.
      here.makeTranslation(0, name === "jump" ? bounce * 0.24 : 0, 0);
      rig.write(here, out, (c * FRAMES + f) * row);
    }
  });
  const data = new DataTexture(out, BONE_COUNT * 3, FRAMES * CLIPS.length, RGBAFormat, FloatType);
  data.minFilter = data.magFilter = NearestFilter;
  data.needsUpdate = true;
  baked = { data, from: skeleton };
  return data;
}

/**
 * aSeed: phase, how well the band must play before they turn up, and the dance before and after.
 * aSlide is how far off they start: they come out of the shops rather than out of thin air.
 */
const HEAD = /* glsl */ `
  attribute vec4 aSeed, aBones, aWeights, aColor, aMat; attribute float aSlide; attribute vec3 aSkin, aTop, aHair;
  uniform highp sampler2D uClips; uniform float uHeld;
  varying vec4 vOwn, vMade; varying vec3 vDye;
  mat4 poseAt(float which, float beat){
    int row = int(which + .5) * ${FRAMES} + int(mod(beat, ${LOOP}.) * ${FRAMES / LOOP}.); vec4 x = vec4(0.), y = vec4(0.), z = vec4(0.);
    for (int i = 0; i < 4; i++) {
      float w = aWeights[i]; if (w <= 0.) break; int b = int(aBones[i] + .5) * 3;
      x += w * texelFetch(uClips, ivec2(b, row), 0); y += w * texelFetch(uClips, ivec2(b + 1, row), 0); z += w * texelFetch(uClips, ivec2(b + 2, row), 0);
    }
    return transpose(mat4(x, y, z, vec4(0., 0., 0., 1.)));
  }
  mat4 pose; float shown, joy;
  void turnUp(){
    vec3 spot = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
    float there = smoothstep(-2., 3., uFront - spot.z);
    float mood = aSeed.y < -1.5 ? 1. : reachAt(spot.z) * there;
    shown = aSeed.y < 0. ? 1. : smoothstep(aSeed.y, aSeed.y + .12, mood);
    joy = smoothstep(.14, .5, mood);
    float beat = uHeld + (fract(aSeed.x) - .5) * .22 + floor(aSeed.x) * 1.;
    pose = poseAt(aSeed.z, uTime * .35 + aSeed.x * 3.);
    if (joy > 0.) pose = pose * (1. - joy) + poseAt(aSeed.w, beat) * joy;
  }`;
const MOVE = /* glsl */ `
  transformed = (pose * vec4(position, 1.)).xyz;
  if (aSlide < 0.) transformed.y += aSlide * (1. - shown);
  else {
    vec3 from = vec3(sign(instanceMatrix[3].x) * aSlide * (1. - shown), 0., 0.);
    transformed += transpose(mat3(instanceMatrix)) * from / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
  }
  if (shown < .004) transformed = vec3(0.);`;
const NORMAL = /* glsl */ `turnUp(); vec3 objectNormal = normalize(mat3(pose) * normal);`;

export const held = { value: 0 };
const material = (clips: DataTexture, prop: boolean) =>
  paintMaterial({
    kit: true,
    uniforms: { uClips: { value: clips }, uHeld: held },
    normal: NORMAL,
    vertexHead: HEAD,
    vertex: /* glsl */ `${MOVE}
      int slot = int(aMat.x + .5); vOwn = aColor; vMade = aMat / 255.; vMade.x = aMat.x;
      float k = fract(aSeed.x * 5.31);
      vDye = pow(aColor.rgb, vec3(slot == 0 ? 2.2 : 1.5)) * (slot == 1 ? aSkin : slot == 2 || slot == 10 ? aTop : slot == 4 ? aHair : slot == 3 ? mix(vec3(.012,.02,.055), vec3(.09,.07,.05), step(.6, k)) * (.7 + k) : slot == 7 ? vec3(k < .5 ? .8 : .03) : vec3(1.));
      ${prop ? "if (aSeed.w == " + clip("film") + ". && joy < .3) transformed = vec3(0.);" : ""}`,
    fragmentHead: "varying vec4 vOwn, vMade; varying vec3 vDye;",
    color: /* glsl */ `
      c = vDye; g = mix(greyOf(c) * .8, c * .5, .3); kitAo = vOwn.a; kitRough = vMade.y; kitMetal = vMade.z;`,
    light: /* glsl */ `
      vec3 way = normalize(vPlace - cameraPosition); float rimmed = pow(max(0., 1. - abs(dot(way, nOut))), 3.);
      totalEmissiveRadiance += c * uSunInk * rimmed * pow(max(0., dot(way, uSunWay)), 2.) * .8 * kitAo;
      if (vMade.x > 9.5 && vMade.x < 10.5) totalEmissiveRadiance += c * painted * uSunInk * pow(max(0., dot(way, uSunWay)), 2.) * .35;
      if (vMade.x > 10.5 && vMade.x < 11.5) totalEmissiveRadiance += vec3(.5,.7,1.) * .7;
      if (vMade.x > 11.5) totalEmissiveRadiance += vec3(1.,.95,.85) * 5.;`,
    side: prop ? 2 : 0,
  });

/** Soft shade under everyone's feet, pulled out long by a low sun. */
const shade = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: paint,
    vertexShader: `${PAINT_VERTEX}
      attribute vec4 aSeed; attribute float aSlide; varying vec2 vAt; varying float vDark;
      void main(){
        vec3 spot = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        float mood = aSeed.y < -1.5 ? 1. : reachAt(spot.z) * smoothstep(-2., 3., uFront - spot.z);
        float shown = aSeed.y < 0. ? 1. : smoothstep(aSeed.y, aSeed.y + .12, mood);
        vAt = position.xz; float sunny = dot(uSunInk, vec3(.33));
        vec3 p = spot + vec3(position.x * .75 + sign(spot.x) * aSlide * (1. - shown), .02, position.z * .62 + (position.z + .5) * 2.4 * min(1., sunny));
        p.y += riseAt(p.z) - riseAt(spot.z); vDark = aSlide < 0. ? 0. : shown * smoothstep(.2, .8, length(instanceMatrix[0].xyz));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader:
      "varying vec2 vAt; varying float vDark; void main(){ float d = length(vAt) * 2.; gl_FragColor = vec4(0., 0., 0., vDark * .55 * (1. - smoothstep(.05, 1., d))); }",
  });

export interface Spot {
  x: number;
  y: number;
  z: number;
  turn: number;
  /** -1: always there. -2: always there and always dancing. Otherwise the reach needed before they come out. */
  needs: number;
  umbrella?: boolean;
  /** Leaning out of a window. */
  window?: boolean;
  /** Walking along behind the band. */
  follow?: boolean;
}
const dummy = new Object3D();
const BATCHES = ["person", "umbrella", "phone", "shade"] as const;

export class Crowd {
  readonly group = new Group();
  private meshes: InstancedMesh[] = [];
  /** Which copy of which mesh each spot became. */
  private where: { mesh: InstancedMesh; i: number }[][] = [];
  constructor(spots: Spot[], rng: Rng, assets: Assets, chunk = STRETCH) {
    const clips = bake(assets.skeleton);
    const people = material(clips, false);
    const things = material(clips, true);
    const names = [...assets.crowd.keys()];
    const held = { umbrella: carriedBy(assets.city.get("umbrella")!, STICK_R), phone: carriedBy(assets.city.get("phone")!, STICK_R) };
    interface Copy {
      n: number;
      matrix: Matrix4;
      seed: number[];
      slide: number;
      skin: Color;
      top: Color;
      hair: Color;
    }
    const batches = new Map<string, Copy[]>();
    spots.forEach((s, n) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.turn, 0);
      dummy.scale.setScalar(0.92 + random(rng) * 0.16);
      dummy.updateMatrix();
      const film = !s.umbrella && !s.window && !s.follow && random(rng) < 0.13;
      const party: Clip = s.umbrella
        ? "twirl"
        : s.window
          ? "lean"
          : film
            ? "film"
            : s.follow && random(rng) < 0.55
              ? "follow"
              : (["clap", "wave", "jump", "wave", "clap", "jump"] as const)[Math.floor(random(rng) * 6)];
      const who = names[Math.floor(random(rng) * names.length)];
      const coated = assets.crowd.get(who)!.userData.coat;
      const inside = Math.abs(s.x) < KERB ? 0 : Math.max(0.5, FRONT + 1 - Math.abs(s.x));
      const copy: Copy = {
        n,
        matrix: dummy.matrix.clone(),
        seed: [random(rng) + Math.floor(random(rng) * 4), s.needs, clip(s.umbrella ? "brolly" : "cold"), clip(party)],
        slide: s.window ? -1.3 : s.follow ? 0 : Math.abs(s.x) > FRONT ? 7 : inside,
        skin: SKIN[Math.floor(random(rng) ** 1.3 * SKIN.length)],
        top: new Color((coated && random(rng) < 0.4 ? COATS : CLOTHES)[Math.floor(random(rng) * (coated ? COATS.length : CLOTHES.length))]),
        hair: HAIR_COLORS[Math.floor(random(rng) * HAIR_COLORS.length)],
      };
      const length = Math.floor(s.z / chunk);
      const add = (key: string, c: Copy) => {
        const k = `${key}|${length}`;
        batches.set(k, [...(batches.get(k) ?? []), c]);
      };
      add(`person.${who}`, copy);
      if (!s.window) add("shade", copy);
      if (s.umbrella) add("umbrella", { ...copy, top: new Color(CLOTHES[Math.floor(random(rng) * 8)]) });
      if (film) add("phone", copy);
    });
    const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const dark = shade();
    for (const [key, copies] of batches) {
      const [kind, who] = key.split("|")[0].split(".") as [(typeof BATCHES)[number], string];
      const shape = kind === "person" ? assets.crowd.get(who)! : kind === "shade" ? flat : held[kind];
      const g = new BufferGeometry();
      for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
      g.setIndex(shape.index);
      const mesh = new InstancedMesh(g, kind === "person" ? people : kind === "shade" ? dark : things, copies.length);
      const put = (name: string, size: number, get: (c: Copy) => number[]) => {
        const a = new Float32Array(copies.length * size);
        copies.forEach((c, i) => a.set(get(c), i * size));
        g.setAttribute(name, new InstancedBufferAttribute(a, size));
      };
      put("aSeed", 4, (c) => c.seed);
      put("aSlide", 1, (c) => [c.slide]);
      if (kind !== "shade") {
        put("aSkin", 3, (c) => c.skin.toArray());
        put("aTop", 3, (c) => c.top.toArray());
        put("aHair", 3, (c) => c.hair.toArray());
      }
      copies.forEach((c, i) => {
        mesh.setMatrixAt(i, c.matrix);
        (this.where[c.n] ??= []).push({ mesh, i });
      });
      const light = kind === "person" ? assets.crowdFar?.get(who) : undefined;
      if (light) lighten(mesh, light, ["aSeed", "aSlide", "aSkin", "aTop", "aHair"]);
      mesh.computeBoundingSphere();
      mesh.boundingSphere!.radius += 4;
      mesh.receiveShadow = kind !== "shade";
      mesh.renderOrder = kind === "shade" ? 1 : 0;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
  }
  /** Finer shapes near the eye, lighter ones past `far` metres. */
  look(eye: Vector3, far?: number) {
    sharpen(this.group, eye, far);
  }
  owns(o: Mesh) {
    return this.meshes.includes(o as InstancedMesh);
  }
  /** Move somebody, for people who don't stay put. */
  place(n: number, matrix: Matrix4) {
    for (const { mesh, i } of this.where[n]) {
      mesh.setMatrixAt(i, matrix);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
    }
  }
  dispose() {
    for (const m of this.meshes) {
      for (const g of m.userData.shapes ?? [m.geometry]) g.dispose();
      (m.material as { dispose(): void }).dispose();
      m.dispose();
    }
  }
}
