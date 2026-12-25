/** The Blender street kit: every sash window and shopfront is one shape, drawn hundreds of times. */
import {
  BufferGeometry,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearMipmapLinearFilter,
  Matrix4,
  NoColorSpace,
  RepeatWrapping,
  TextureLoader,
  Vector3,
  type Texture,
} from "three";
import pavingUrl from "../models/paving.webp";
import slateUrl from "../models/slate.webp";
import stoneUrl from "../models/stone.webp";
import tarmacUrl from "../models/tarmac.webp";
import type { Pack } from "./models";
import { FRONT, paintMaterial } from "./paint";

export interface Surfaces {
  stone: Texture;
  slate: Texture;
  paving: Texture;
  tarmac: Texture;
}
export async function loadSurfaces(): Promise<Surfaces> {
  const loader = new TextureLoader();
  const get = async (url: string) => {
    const t = await loader.loadAsync(url);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.colorSpace = NoColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = 8;
    return t;
  };
  const [stone, slate, paving, tarmac] = await Promise.all([stoneUrl, slateUrl, pavingUrl, tarmacUrl].map(get));
  return { stone, slate, paving, tarmac };
}

/** Lay a repeating surface on whatever way a face points, and tilt its normal to match. */
export const SURFACE_GLSL = /* glsl */ `
vec3 surfaceAt(sampler2D map, vec3 p, vec3 n, float size, float depth, out vec3 bumped){
  vec3 t, b;
  if (abs(n.y) > .75) { t = vec3(1., 0., 0.); b = vec3(0., 0., 1.); }
  else { t = normalize(cross(n, vec3(0., 1., 0.))); b = cross(t, n); }
  vec3 s = texture2D(map, vec2(dot(p, t), dot(p, b)) / size).rgb;
  vec2 k = (s.xy * 2. - 1.) * depth;
  bumped = normalize(t * k.x + b * k.y + n);
  return s;
}`;

/** Give a mesh a lighter shape to wear in the distance. */
export function lighten(mesh: InstancedMesh, shape: BufferGeometry, own: string[]) {
  const g = new BufferGeometry();
  for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
  g.setIndex(shape.index);
  for (const name of own) g.setAttribute(name, mesh.geometry.getAttribute(name));
  mesh.userData.shapes = [mesh.geometry, g];
}
const middle = new Vector3();
/** Swap shapes by how far each length of street is from the camera. */
export function sharpen(group: Group, eye: Vector3, far = 24) {
  for (const o of group.children) {
    const { shapes } = o.userData;
    if (!shapes || !(o instanceof InstancedMesh)) continue;
    const s = o.boundingSphere!;
    middle.copy(s.center).sub(eye);
    middle.y = 0;
    o.geometry = shapes[far === 0 || middle.length() - s.radius * 0.6 > far ? 1 : 0];
  }
}

/** The look of one copy: its stone, its paintwork, and a number that makes it itself. */
interface Copy {
  at: Matrix4;
  wall: Color;
  ink: Color;
  seed: number;
  kind: number;
}
/** Pieces that light up or catch the eye from anywhere are never dropped for distance. */
const SHADOWS = new Set(["awning", "lamp", "car", "taxi", "statue", "bin", "bollard", "girder", "deck"]);

export class Kit {
  private copies = new Map<string, Copy[]>();
  /** `far` has lighter versions, for lengths of street well away from the camera. */
  constructor(
    private shapes: Pack,
    private far?: Pack,
  ) {}
  /** `kind` 1 draws rows of windows on a plain block, for buildings too far away to model. */
  put(piece: string, at: Matrix4, wall: Color, ink = wall, seed = Math.random(), kind = 0) {
    let list = this.copies.get(piece);
    if (!list) this.copies.set(piece, (list = []));
    list.push({ at, wall, ink, seed, kind });
  }
  /** Split into lengths of street, so only what's in view gets drawn. */
  build(surfaces: Surfaces, chunk: number): Group {
    const group = new Group();
    const material = kitMaterial(surfaces);
    const at = new Vector3();
    for (const [piece, all] of this.copies) {
      const shape = this.shapes.get(piece);
      if (!shape) throw new Error(`The street kit has no ${piece}`);
      const lengths = new Map<number, Copy[]>();
      for (const copy of all) {
        const k = Math.floor(at.setFromMatrixPosition(copy.at).z / chunk);
        lengths.set(k, [...(lengths.get(k) ?? []), copy]);
      }
      for (const copies of lengths.values()) {
        const g = new BufferGeometry();
        for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
        g.setIndex(shape.index);
        const mesh = new InstancedMesh(g, material, copies.length);
        const wall = new Float32Array(copies.length * 4);
        const ink = new Float32Array(copies.length * 4);
        copies.forEach((c, i) => {
          mesh.setMatrixAt(i, c.at);
          wall.set([c.wall.r, c.wall.g, c.wall.b, c.seed], i * 4);
          ink.set([c.ink.r, c.ink.g, c.ink.b, c.kind], i * 4);
        });
        g.setAttribute("aWall", new InstancedBufferAttribute(wall, 4));
        g.setAttribute("aInk", new InstancedBufferAttribute(ink, 4));
        const light = this.far?.get(piece);
        if (light) lighten(mesh, light, ["aWall", "aInk"]);
        mesh.computeBoundingSphere();
        mesh.castShadow = SHADOWS.has(piece);
        mesh.receiveShadow = true;
        mesh.name = piece;
        group.add(mesh);
      }
    }
    return group;
  }
}

function kitMaterial(surfaces: Surfaces) {
  return paintMaterial({
    vertexColors: false,
    kit: true,
    uniforms: { uStone: { value: surfaces.stone }, uSlate: { value: surfaces.slate } },
    vertexHead: /* glsl */ `
      attribute vec4 aColor, aMat, aWall, aInk;
      flat varying float vSlot; varying vec4 vOwn, vMade; flat varying vec4 vWall, vInk; varying vec3 vLocal;`,
    vertex: /* glsl */ `
      vSlot = aMat.x; vOwn = aColor; vMade = aMat / 255.; vWall = aWall; vInk = aInk; vLocal = position;`,
    fragmentHead: /* glsl */ `
      flat varying float vSlot; varying vec4 vOwn, vMade; flat varying vec4 vWall, vInk; varying vec3 vLocal;
      uniform sampler2D uStone, uSlate;
      ${SURFACE_GLSL}
      float hash1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      /** How much wall one pixel covers, in metres. Worked out before any branch, as some graphics cards can't do it inside one. */
      float pixel = .01;
      /** An edge one pixel soft. slope is how fast x changes per metre. */
      float over(float edge, float x, float slope){ float w = pixel * slope * .75 + 1e-4; return smoothstep(edge - w, edge + w, x); }
      vec3 inkOf(float n){
        int i = int(mod(n, 6.));
        return i == 0 ? vec3(.86,.06,.13) : i == 1 ? vec3(.98,.42,.03) : i == 2 ? vec3(.01,.36,.24) : i == 3 ? vec3(.02,.13,.55) : i == 4 ? vec3(.93,.84,.62) : vec3(.27,.04,.4);
      }
      /** What gets painted on a gable end. p is metres from the middle of the wall, and up from the road. */
      vec3 muralAt(vec2 p, float k){
        vec2 d = p - vec2(0., 8.4); float r = length(d), turn = atan(d.y, d.x) / 6.28318; vec3 m;
        if (k < .36) {
          // The sun coming up over the hills.
          float ray = abs(fract(turn * 14.) - .5) * 2.; m = mix(inkOf(1.), inkOf(0.), over(.5, ray, 4.5 / max(r, .3)));
          m = mix(inkOf(4.), m, over(2.7, r, 1.)); m = mix(vec3(1.,.62,.04), m, over(2.35, r, 1.));
          m = mix(inkOf(3.), m, over(5.9 + 1.5 * sin(p.x * .75 + 1.), p.y, 1.)); m = mix(inkOf(2.), m, over(4.9 + 1. * sin(p.x * 1.1 + 3.2), p.y, 1.));
        } else if (k < .7) {
          // A drum in a harlequin's coat.
          vec2 q = vec2(p.x + p.y * .6, p.x - p.y * .6) / 1.7; vec2 cell = floor(q);
          m = inkOf(floor(hash1(dot(cell, vec2(3.1, 17.7))) * 6.));
          float teeth = abs(fract(turn * 18.) - .5) * 2.;
          m = mix(inkOf(5.), m, over(3.15, r, 1.)); m = mix(inkOf(1.), m, over(2.55 + .45 * teeth, r, 1.));
          m = mix(inkOf(4.), m, over(2.3, r, 1.)); m = mix(inkOf(0.), m, over(1.25, r, 1.)); m = mix(inkOf(4.), m, over(.95, r, 1.));
        } else {
          // Ribbons in the wind.
          float w = p.y * .52 + .9 * sin(p.x * .62 + p.y * .16) + .25 * sin(p.x * 1.7); float n = floor(w), f = fract(w);
          m = mix(inkOf(4.), inkOf(n + 6.), over(.13, min(f, 1. - f) * 1.6, 1.3));
        }
        // The pavement's black and white waves, along the bottom.
        float wave = abs(fract(p.y * .62 + .3 * sin(p.x * 1.75)) - .5) * 2.;
        return mix(mix(vec3(.02,.02,.03), inkOf(4.), over(.5, wave, 1.6)), m, over(3.1 + .22 * sin(p.x * 1.75), p.y, 1.));
      }
      /** Look through the glass into a furnished box, without modelling one. */
      vec3 roomAt(vec2 at, vec2 size, vec3 dir, vec3 n, float shop, float seed, out float lamp){
        vec3 u = cross(n, vec3(0., 1., 0.)) * -1.;
        vec3 d = vec3(dot(dir, u), dir.y, -dot(dir, n)); d.z = max(d.z, .02);
        vec3 p = vec3((at.x - .5) * size.x, at.y * size.y, 0.);
        float wide = shop > .5 ? 2.6 : size.x * .5 + .75, deep = shop > .5 ? 3.6 : 2.9;
        float low = shop > .5 ? -.7 : -.8, high = size.y + .35;
        float tx = ((d.x > 0. ? wide : -wide) - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
        float ty = ((d.y > 0. ? high : low) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
        float tz = deep / (abs(d.z) < 1e-4 ? 1e-4 : d.z); float t = min(tx, min(ty, tz)); vec3 q = p + d * t;
        float h = hash1(seed + 3.1);
        vec3 paper = h < .25 ? vec3(.62,.26,.16) : h < .5 ? vec3(.2,.38,.36) : h < .75 ? vec3(.72,.55,.3) : vec3(.5,.42,.5);
        vec3 c;
        if (t == ty) c = d.y > 0. ? vec3(.8,.74,.62) : vec3(.3,.18,.1);
        else if (t == tz) {
          c = paper;
          if (shop > .5) {
            // Shelves of things.
            vec2 cell = vec2(floor(q.x * 5.), floor((q.y + .7) * 2.6)); float k = hash1(dot(cell, vec2(3.7, 17.3)) + seed);
            vec3 goods = .5 + .5 * cos(6.283 * (k + vec3(0., .33, .67)));
            vec2 f = vec2(fract(q.x * 5.), fract((q.y + .7) * 2.6));
            c = mix(vec3(.26,.18,.12), goods * .8, step(.12, f.x) * step(.16, f.y) * step(f.y, .4 + .5 * hash1(k)));
          } else {
            vec2 f = abs(q.xy - vec2((hash1(seed) - .5) * .8, .95)); float frame = step(f.x, .36) * step(f.y, .28);
            c = mix(c, mix(vec3(.12,.09,.07), .5 + .4 * cos(6.283 * (h + vec3(0.,.4,.6))), step(f.x, .31) * step(f.y, .23)), frame);
          }
        } else c = paper * .8;
        // A shade hanging from the ceiling, and its glow on everything.
        vec3 bulb = vec3(0., size.y * (shop > .5 ? 1.05 : .88), deep * .5);
        float far = length(cross(bulb - p, normalize(d)));
        lamp = exp(-far * far * 34.);
        float glow = 1.7 / (.9 + dot(q - bulb, q - bulb));
        return c * (.12 + glow);
      }`,
    color: /* glsl */ `
      int slot = int(vSlot + .5); pixel = length(fwidth(vPlace));
      vec3 own = pow(max(vOwn.rgb, 0.), vec3(2.2)); float age = 1.; float seen = 0.; vec3 room = vec3(0.);
      kitRough = vMade.y; kitMetal = vMade.z; kitAo = vOwn.a;
      if (slot == 1 || slot == 2) {
        vec3 s = surfaceAt(uStone, vPlace + vWall.a * 7., nOut, slot == 1 ? 2.4 : 5.1, slot == 1 ? 1. : .45, nBump);
        float soot = noise3(vPlace * vec3(.8, .13, .8) + vWall.a * 20.);
        age = (.45 + s.b * .95) * (.86 + .28 * soot);
        vec3 stone = mix(vec3(.47,.36,.25), vec3(.5,.27,.2), step(.55, vWall.a));
        c = slot == 1 ? vWall.rgb * mix(1., age, .75) : mix(vWall.rgb, vec3(.95,.88,.74), .78) * mix(1., age, .5);
        if (slot == 1 && abs(nOut.z) > .97 && abs(vPlace.x) > ${FRONT.toFixed(1)} + .3) {
          c = muralAt(vec2(abs(vPlace.x) - ${FRONT.toFixed(1)} - 3.6, vPlace.y - riseAt(vPlace.z)), hash1(vWall.a * 57.3)) * mix(1., age, .55);
        }
        g = stone * age * (slot == 1 ? .62 : .8);
        g = mix(g, vec3(dot(g, vec3(.3,.55,.15))) * vec3(.92,1.,1.1), .62);
        if (vInk.a > .5 && abs(nOut.y) < .5) {
          // A far-off wall gets its windows drawn on.
          vec3 along = cross(vec3(0., 1., 0.), nOut); vec2 w = vec2(dot(vPlace, along) / 2.3, vPlace.y / 3.1); vec2 f = fract(w);
          float hole = step(.28, f.x) * step(f.x, .72) * step(.25, f.y) * step(f.y, .84); float k = hash1(dot(floor(w), vec2(5.3, 91.7)) + vWall.a * 40.);
          vec3 pane = mix(vec3(.03,.035,.045), vec3(1.,.62,.26) * 1.3, step(.52, k) * (.15 + .85 * uNight));
          c = mix(c, pane, hole); g = mix(g, vec3(.03,.036,.046), hole); kitRough = mix(kitRough, .2, hole);
        }
        kitRough *= mix(.78, 1., painted);
      } else if (slot == 3) {
        c = vInk.rgb * (.75 + .25 * noise3(vPlace * 2.3)); g = greyOf(c) * .72;
      } else if (slot == 4) {
        float lamp; vec3 way = normalize(vPlace - cameraPosition); float shop = vOwn.b;
        float k = hash1(vWall.a * 91.7 + floor(vPlace.y / 3.1) * 3.3 + (shop > .5 ? 0. : floor(vPlace.z * 1.1)));
        room = roomAt(vOwn.rg, vec2(vMade.y * 6., vMade.z * 4.), way, nOut, shop, k, lamp);
        float on = shop > .5 ? 1. : step(mix(.8, .3, painted), k);
        float curtain = shop > .5 ? 0. : (1. - smoothstep(.16, .2, min(vOwn.r, 1. - vOwn.r) + .02 * sin(vOwn.r * 90.)));
        vec3 cloth = (.5 + .4 * cos(6.283 * (k + vec3(.1,.3,.55)))) * (.6 + .4 * sin(vOwn.r * 140.));
        room = mix(room + vec3(1.,.75,.42) * lamp * 3., cloth * .5, curtain);
        room *= vec3(1.,.7,.42) * on * mix(.16, 1., painted) * (.55 + .75 * uNight) + .03;
        c = g = vec3(.012,.015,.02); kitRough = .06; kitMetal = 0.;
      } else if (slot == 5) {
        vec3 s = surfaceAt(uSlate, vec3(vPlace.x * 1.3, vPlace.y * 1.6, vPlace.z), normalize(vec3(nOut.x, .4, nOut.z)), 2.7, .8, nBump); nBump = normalize(mix(nOut, nBump, .6));
        c = vec3(.16,.14,.21) * (.4 + s.b * 1.3); g = vec3(.13,.145,.165) * (.4 + s.b * 1.3); kitRough = mix(.34, .6, painted);
      } else if (slot == 6) {
        c = own; g = own * .8; seen = 1.;
      } else if (slot == 7) {
        c = mix(vInk.rgb, vec3(.96,.93,.86), step(.5, fract(vLocal.z * 2. + .25))) * own; g = greyOf(c);
      } else { c = own; g = mix(greyOf(own), own * .45, .35); }`,
    light: /* glsl */ `
      if (slot == 4) totalEmissiveRadiance += room * (1. - uHush * .5) * (1. - .6 * pow(max(0., 1. - abs(dot(normalize(vPlace - cameraPosition), nOut))), 3.));
      if (slot == 6) totalEmissiveRadiance += c * (.25 + uLamp * .25) * mix(1., 1.6, painted);
      if (slot == 7) totalEmissiveRadiance += c * painted * uSunInk * pow(max(0., dot(normalize(vPlace - cameraPosition), uSunWay)), 2.) * .3;`,
  });
}
