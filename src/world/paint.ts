/**
 * The idea the whole game hangs on: the street is grey until the band has passed,
 * and the colour climbs as high as they played well. Every street material shares
 * this shader code and these uniforms.
 */
import {
  Color,
  Data3DTexture,
  LinearFilter,
  Matrix4,
  MeshStandardMaterial,
  RedFormat,
  RepeatWrapping,
  Vector3,
  Vector4,
  type IUniform,
  type MeshStandardMaterialParameters,
  type Texture,
} from "three";
import { AIR_UNIFORMS, LAMPS_GLSL, RISE_GLSL } from "./air";

/** Metres of road per phrase, a brisk walk. */
export const STRETCH = 28;
export const MAX_STRETCHES = 10;
/** Where the road ends and the pavement starts, and where the buildings stand. */
export const KERB = 6;
export const FRONT = 9.6;
/** How many random numbers along each side of the block that noise is read from. */
const NOISE = 32;
const block = new Uint8Array(NOISE ** 3);
let seed = 1;
for (let i = 0; i < block.length; i++) block[i] = (seed = (seed * 48271) % 2147483647) >> 8;
const noise = new Data3DTexture(block, NOISE, NOISE, NOISE);
noise.format = RedFormat;
noise.minFilter = noise.magFilter = LinearFilter;
noise.wrapS = noise.wrapT = noise.wrapR = RepeatWrapping;
noise.unpackAlignment = 1;
noise.needsUpdate = true;

const sunWay = { value: new Vector3(0.05, 0.27, -1).normalize() };
const sunInk = { value: new Color("#000000") };
export const paint = {
  uNoise: { value: noise },
  uReach: { value: new Float32Array(MAX_STRETCHES) },
  uStretch: { value: STRETCH },
  /** How far along the street the colour may spread. */
  uFront: { value: 0 },
  uTime: { value: 0 },
  /** Beats, counting up, for things that dance. */
  uBeat: { value: 0 },
  /** 1 on the beat, falling away after it. */
  uPulse: { value: 0 },
  uNight: { value: 0 },
  /** 1 while a break is holding its breath. */
  uHush: { value: 0 },
  uHot: { value: new Color("#ff3d6e") },
  /** How hard it's raining. */
  uRain: { value: 0 },
  /** Towards the sun, and its colour now. */
  uSunWay: sunWay,
  uSunInk: sunInk,
  uFogWay: sunWay,
  uFogSun: sunInk,
  /** Where up to two hills are, and how high. */
  uHills: { value: new Vector4(-999, -999, 0, 0) },
  /** How bright the street lamps are. */
  uLamp: { value: 0 },
  /** What the wet road reflects. */
  uMirror: { value: null as Texture | null },
  uMirrorMatrix: { value: new Matrix4() },
  uMirrorHeight: { value: 0 },
  uMirrorOn: { value: 0 },
};

/** A blinding sliver of sun on a ledge sparkles as the camera moves, so cap how bright a surface can get. Only wet road needs more. */
export const steady = (most: string) => `outgoingLight = clamp(outgoingLight, 0., ${most});\n#include <opaque_fragment>`;
const COMMON = /* glsl */ `
uniform float uReach[${MAX_STRETCHES}];
uniform float uStretch, uFront, uTime, uBeat, uPulse, uNight, uHush, uRain;
uniform vec3 uHot;
${AIR_UNIFORMS}
${RISE_GLSL}
float hash3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
uniform highp sampler3D uNoise;
/** Smooth noise from a block of random numbers: one read, where working it out took eight sums. */
float noise3(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return texture(uNoise, (i + f + .5) / ${NOISE}.).r;
}
/** How well the band played on this bit of road. */
float reachAt(float z){
  float s = clamp(z / uStretch - .5, 0., ${MAX_STRETCHES - 1}.);
  int i = int(floor(s)); int j = min(i + 1, ${MAX_STRETCHES - 1});
  return mix(uReach[i], uReach[j], smoothstep(.25, .75, fract(s))) * smoothstep(-26., -4., z);
}
`;
export const PAINT_VERTEX = `${COMMON}\nvarying vec3 vPlace, vOut;`;
export const PAINT_FRAGMENT = /* glsl */ `${COMMON}
varying vec3 vPlace, vOut;
${LAMPS_GLSL}
float paintAt(vec3 p, out float rim){
  float r = reachAt(p.z);
  float high = r * 18.5 - 1.6 - max(0., p.y - riseAt(p.z)) - max(0., abs(p.x) - ${KERB.toFixed(1)}) * .22;
  float ahead = uFront - p.z;
  // The ragged edge only needs working out near the edge. These are as far as the noise below can move it.
  rim = 0.;
  if (high > 3.4 && ahead > 3.7) return 1.;
  if (high < -2.4 || ahead < -2.7) return 0.;
  float n = noise3(p * .42) * 3.4 + noise3(p * 1.9) * .9 + noise3(p * 7.) * .22 - 2.2;
  // It runs down the walls a little where it stops.
  n -= (1. - noise3(vec3(p.x * 6., p.y * .5, p.z * 6.))) * .5;
  float up = high + n;
  float along = ahead + n * 1.1;
  float d = min(up, along);
  rim = smoothstep(-.02, .06, d) * (1. - smoothstep(.1, .6, d));
  return smoothstep(-.03, .08, d);
}
vec3 greyOf(vec3 c){
  float l = pow(max(0., dot(c, vec3(.32,.55,.13))), .8);
  vec3 day = mix(vec3(.035,.04,.05), vec3(.36,.385,.42), l);
  return day * mix(vec3(1.), vec3(.7,.78,.95), uNight);
}
float kitRough, kitMetal, kitAo; vec3 nBump;
`;

interface PaintOptions extends MeshStandardMaterialParameters {
  /** Extra GLSL run in the vertex shader, after \`transformed\` exists. */
  vertex?: string;
  vertexHead?: string;
  /** Extra GLSL that can change the painted colour \`c\`, the grey one \`g\`, and how the surface takes light. */
  color?: string;
  fragmentHead?: string;
  /** Extra GLSL that can add light. */
  light?: string;
  uniforms?: Record<string, IUniform>;
  /** Shapes from the Blender kit carry their own colours, and don't glow. */
  kit?: boolean;
  /** Replaces three's own normal, for things that bend. */
  normal?: string;
}
export function paintMaterial({
  vertex = "",
  vertexHead = "",
  color = "",
  fragmentHead = "",
  light = "",
  normal = "",
  uniforms = {},
  kit = false,
  ...rest
}: PaintOptions = {}) {
  const material = new MeshStandardMaterial({ vertexColors: !kit, roughness: 0.82, metalness: 0, ...rest });
  material.defines = { ...material.defines, SUNLIT: "" };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, paint, uniforms);
    if (normal) shader.vertexShader = shader.vertexShader.replace("#include <beginnormal_vertex>", normal);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${PAINT_VERTEX}\n${kit ? "" : "attribute float glow;"} varying float vGlow;\n${vertexHead}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vGlow = ${kit ? "aMat.x > 5.5 && aMat.x < 6.5 ? 1. : 0." : "glow"};
        {
          vec3 o = objectNormal;
          #ifdef USE_INSTANCING
            mat3 im = mat3(instanceMatrix);
            o = im * (o / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
          #endif
          vOut = normalize(mat3(modelMatrix) * o);
        }
        ${vertex}`,
      )
      .replace(
        "#include <project_vertex>",
        `vec4 place = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          place = instanceMatrix * place;
        #endif
        vPlace = (modelMatrix * place).xyz;
        #include <project_vertex>`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${PAINT_FRAGMENT}\nvarying float vGlow;\n${fragmentHead}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float rim; float painted = paintAt(vPlace, rim);
        // Along an edge, anti-aliasing can ask for a colour from just outside the triangle: a shade below nothing.
        diffuseColor.rgb = max(diffuseColor.rgb, 0.);
        vec3 c = diffuseColor.rgb; vec3 g = greyOf(c);
        vec3 nOut = normalize(vOut);
        #ifdef DOUBLE_SIDED
          nOut *= gl_FrontFacing ? 1. : -1.;
        #endif
        nBump = nOut; kitRough = roughness; kitMetal = metalness; kitAo = 1.;
        ${color}
        c = max(c, 0.); g = max(g, 0.); kitAo = clamp(kitAo, 0., 1.);
        diffuseColor.rgb = mix(g, c, painted) * (1. - uHush * .55);`,
      )
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(kitRough, .05, 1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = clamp(kitMetal, 0., 1.);")
      .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(nBump, 0.)).xyz);")
      .replace(
        "#include <aomap_fragment>",
        `reflectedLight.indirectDiffuse *= kitAo; reflectedLight.indirectSpecular *= kitAo * kitAo;
        reflectedLight.directDiffuse *= mix(1., kitAo, .5);
        // The low sun glints off everything wet. Where they've painted, let the colour win.
        reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(mix(1.2, .22, painted)));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float lit = ${kit ? "0." : "max(0., vGlow)"};
        totalEmissiveRadiance += rim * mix(uHot, vec3(1.,.72,.25), noise3(vPlace*.9)) * .75 * (1. - uHush);
        totalEmissiveRadiance += c * lit * painted * (.35 + .4 * uPulse + .5 * uNight) * (1. - uHush * .9);
        totalEmissiveRadiance += c * painted * uNight * .07;
        totalEmissiveRadiance += diffuseColor.rgb * lampsAt(vPlace, nBump) * kitAo;
        ${light}`,
      )
      .replace("#include <opaque_fragment>", steady(kit ? "(vGlow > .5 ? 5. : 1.3)" : "1.45"));
  };
  // Materials made from the same snippets share one program.
  const key = vertex + vertexHead + color + fragmentHead + light + normal + kit;
  material.customProgramCacheKey = () => key;
  return material;
}
