/**
 * One draw call per garment, however many people are wearing it. Every person is a row in a
 * texture: their bones first, then their colours. Shapes look up both on the graphics card.
 */
import {
  BufferGeometry,
  DataTexture,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshDepthMaterial,
  MeshStandardMaterial,
  NearestFilter,
  RGBADepthPacking,
  RGBAFormat,
  type Color,
} from "three";
import { AIR_UNIFORMS, LAMPS_GLSL, RISE_GLSL } from "./air";
import { paint, steady } from "./paint";
import { BONE_COUNT } from "./rig";

/** What a point on a model is made of. The numbers match art/people.py and art/props.py. */
export const SLOT = {
  own: 0,
  skin: 1,
  top: 2,
  legs: 3,
  hair: 4,
  ink: 5,
  gold: 6,
  shoe: 7,
  plumeA: 8,
  plumeB: 9,
  cloth: 10,
  screen: 11,
  lamp: 12,
} as const;
export type SlotName = keyof typeof SLOT;
const SLOTS = 13;
export const ROW = BONE_COUNT * 3 + SLOTS;

export const BONES_GLSL = /* glsl */ `
uniform highp sampler2D uCast;
attribute float aRow; attribute vec4 aBones, aWeights;
mat4 boneAt(int b){
  int r = int(aRow + .5);
  vec4 x = texelFetch(uCast, ivec2(b * 3, r), 0), y = texelFetch(uCast, ivec2(b * 3 + 1, r), 0), z = texelFetch(uCast, ivec2(b * 3 + 2, r), 0);
  return transpose(mat4(x, y, z, vec4(0., 0., 0., 1.)));
}
mat4 poseOf(){
  mat4 p = boneAt(int(aBones.x + .5)) * aWeights.x;
  if (aWeights.y > 0.) p += boneAt(int(aBones.y + .5)) * aWeights.y;
  if (aWeights.z > 0.) p += boneAt(int(aBones.z + .5)) * aWeights.z;
  if (aWeights.w > 0.) p += boneAt(int(aBones.w + .5)) * aWeights.w;
  return p;
}
`;
/** Plumes and loose hair trail behind the beat, and never quite in step. */
const FLOP = /* glsl */ `
  float loose = aMat.w / 255.;
  if (loose > 0.) {
    float when = uBeat * 3.14159 + position.x * 5. + aRow * 1.7;
    transformed += (vec3(sin(when) * .5, cos(when * 2.) * .12, sin(when * 1.3 + 1.) * .6 - .25) * .075
      + vec3(sin(uTime * 2.1 + position.x * 9.), 0., cos(uTime * 1.7 + position.y * 7.)) * .012) * loose * (1. - uHush);
  }`;

export const LIGHT_GLSL = /* glsl */ `
  // Shade the light from all around by how tucked away each point is, and direct light only a little.
  reflectedLight.indirectDiffuse *= vAo;
  reflectedLight.indirectSpecular *= vAo * vAo;
  reflectedLight.directDiffuse *= mix(1., vAo, .45);
  reflectedLight.directSpecular *= vAo;
`;

export function castMaterial(data: DataTexture) {
  const material = new MeshStandardMaterial();
  material.defines = { ...material.defines, SUNLIT: "" };
  const cast = { value: data };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, paint, { uCast: cast });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${BONES_GLSL}
        uniform float uBeat, uTime, uHush;
        attribute vec4 aColor, aMat;
        varying vec3 vInk; varying float vAo; varying vec4 vMade; varying vec3 vRest; varying vec3 vPlace;`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `mat4 pose = poseOf();
        vec3 objectNormal = normalize(mat3(pose) * normal);`,
      )
      .replace(
        "#include <begin_vertex>",
        `vec3 transformed = position;
        ${FLOP}
        transformed = (pose * vec4(transformed, 1.)).xyz;
        int slot = int(aMat.x + .5); int row = int(aRow + .5);
        vec4 tint = texelFetch(uCast, ivec2(${BONE_COUNT * 3} + slot, row), 0);
        float lost = texelFetch(uCast, ivec2(${BONE_COUNT * 3}, row), 0).a;
        // Baked colours were picked by eye, so they need straightening out first.
        vInk = pow(aColor.rgb, vec3(slot == 0 ? 2.2 : 1.5)) * tint.rgb;
        float grey = dot(vInk, vec3(.3, .55, .15));
        vInk = mix(vInk, vec3(.035, .04, .05) + grey * vec3(.3, .33, .37), lost);
        vAo = aColor.a; vRest = position; vPlace = transformed;
        vMade = vec4(aMat.x, aMat.y / 255., aMat.z / 255. * (1. - lost), slot == 0 ? 0. : tint.a);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        ${AIR_UNIFORMS} uniform float uHush;
        ${RISE_GLSL}
        ${LAMPS_GLSL}
        varying vec3 vInk; varying float vAo; varying vec4 vMade; varying vec3 vRest; varying vec3 vPlace;
        float grain(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float soft(vec3 p){
          vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(mix(grain(i), grain(i + vec3(1,0,0)), f.x), mix(grain(i + vec3(0,1,0)), grain(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(grain(i + vec3(0,0,1)), grain(i + vec3(1,0,1)), f.x), mix(grain(i + vec3(0,1,1)), grain(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`,
      )
      .replace("#include <color_fragment>", "diffuseColor.rgb = max(vInk, 0.) * (1. - uHush * .3);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(vMade.y, .08, 1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = clamp(vMade.z, 0., 1.);")
      .replace(
        "#include <normal_fragment_maps>",
        `if (vMade.x > 1.5 && vMade.x < 3.5) {
          // Cloth is never quite smooth: loose creases, pulled down by its own weight, and a weave up close.
          vec3 q = vRest * vec3(17., 8., 17.) + vRest.yzx * 5.;
          vec3 crease = vec3(soft(q), soft(q + 11.), soft(q + 23.)) - .5;
          float near = (1. - smoothstep(1., 4., length(vPlace - cameraPosition)));
          vec3 weave = vec3(grain(floor(vRest * 700.)), grain(floor(vRest * 700.) + 5.), .5) - .5;
          normal = normalize(normal + crease * .62 + weave * .16 * near);
        }`,
      )
      .replace("#include <aomap_fragment>", LIGHT_GLSL)
      .replace(
        "#include <emissivemap_fragment>",
        `vec3 away = normalize(vPlace - cameraPosition);
        float through = pow(max(0., dot(away, uSunWay)), 3.);
        float edge = pow(max(0., 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)))), 3.);
        vec3 facing = normalize(transpose(mat3(viewMatrix)) * normal);
        totalEmissiveRadiance += diffuseColor.rgb * lampsAt(vPlace, facing) * vAo;
        // A little sheen, so that features read on every skin tone, whatever the light.
        if (vMade.x > .5 && vMade.x < 1.5) totalEmissiveRadiance += (vInk * .5 + .035) * (.35 + .65 * clamp(dot(facing, vec3(-.35, .45, .82)), 0., 1.)) * .3 * vAo * (1. - uHush * .5);
        // A hard bright edge from the sun behind.
        totalEmissiveRadiance += (vInk * .8 + .06) * uSunInk * edge * through * .7 * vAo;
        // Low sun glows through feathers, ears and fingers.
        if (vMade.x > 7.5 && vMade.x < 9.5) totalEmissiveRadiance += vInk * uSunInk * through * .55;
        if (vMade.x > .5 && vMade.x < 1.5) totalEmissiveRadiance += vInk * vec3(1., .35, .2) * uSunInk * edge * (.1 + .35 * through) * vAo;
        // Sequins: each one tilted its own way, flashing as they turn.
        if (vMade.w > .5) {
          vec3 cell = floor(vRest * 170.);
          vec3 tip = normalize(vec3(grain(cell), grain(cell + 7.), grain(cell + 13.)) - .5);
          float flash = pow(abs(dot(tip, normalize(vNormal * 1.4 + away))), 26.);
          totalEmissiveRadiance += (vInk * .7 + .3) * flash * 1.5;
        }`,
      )
      .replace("#include <opaque_fragment>", steady("2.2"));
  };
  material.customProgramCacheKey = () => "cast";
  return material;
}
/** The same pose again, for shadows. */
export function castDepth(data: DataTexture) {
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  depth.onBeforeCompile = (shader) => {
    shader.uniforms.uCast = { value: data };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${BONES_GLSL}`)
      .replace("#include <begin_vertex>", "vec3 transformed = (poseOf() * vec4(position, 1.)).xyz;");
  };
  depth.customProgramCacheKey = () => "cast-depth";
  return depth;
}

class Batch {
  readonly mesh: Mesh;
  private rows: InstancedBufferAttribute;
  private geometry = new InstancedBufferGeometry();
  private n = 0;
  constructor(shape: BufferGeometry, material: MeshStandardMaterial, depth: MeshDepthMaterial, max: number) {
    for (const [name, a] of Object.entries(shape.attributes)) this.geometry.setAttribute(name, a);
    this.geometry.setIndex(shape.index);
    if (!shape.getAttribute("aBones")) throw new Error("This shape has no bones");
    this.rows = new InstancedBufferAttribute(new Float32Array(max), 1);
    this.geometry.setAttribute("aRow", this.rows);
    this.geometry.instanceCount = 0;
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.customDepthMaterial = depth;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  start() {
    this.n = 0;
  }
  add(row: number) {
    if (this.n < this.rows.count) this.rows.array[this.n++] = row;
  }
  finish() {
    this.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    this.rows.needsUpdate = true;
  }
}

export class Wardrobe {
  readonly group = new Group();
  readonly data: Float32Array;
  private texture: DataTexture;
  private batches = new Map<string, Batch>();
  constructor(shapes: Map<string, BufferGeometry>, max: number) {
    this.data = new Float32Array(ROW * max * 4);
    this.texture = new DataTexture(this.data, ROW, max, RGBAFormat, FloatType);
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
    this.texture.needsUpdate = true;
    const material = castMaterial(this.texture);
    const depth = castDepth(this.texture);
    for (const [key, shape] of shapes) {
      const batch = new Batch(shape, material, depth, max);
      this.batches.set(key, batch);
      this.group.add(batch.mesh);
    }
  }
  start() {
    for (const b of this.batches.values()) b.start();
  }
  finish() {
    for (const b of this.batches.values()) b.finish();
    this.texture.needsUpdate = true;
  }
  wear(key: string, row: number) {
    const batch = this.batches.get(key);
    if (!batch) throw new Error(`Nothing called ${key} in the wardrobe`);
    batch.add(row);
  }
  tint(row: number, slot: SlotName, color: Color, extra = 0) {
    const o = (row * ROW + BONE_COUNT * 3 + SLOT[slot]) * 4;
    this.data[o] = color.r;
    this.data[o + 1] = color.g;
    this.data[o + 2] = color.b;
    this.data[o + 3] = extra;
  }
}
