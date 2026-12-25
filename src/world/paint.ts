/**
 * The idea the whole game hangs on: the street is grey until the band has passed,
 * and the colour climbs as high as they played well. Every street material shares
 * this shader code and these uniforms.
 */
import { Color, Matrix4, MeshStandardMaterial, type MeshStandardMaterialParameters, type Texture } from "three";

/** Metres of road per phrase, a brisk walk. */
export const STRETCH = 28;
export const MAX_STRETCHES = 10;
export const paint = {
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
  /** What the wet road reflects. */
  uMirror: { value: null as Texture | null },
  uMirrorMatrix: { value: new Matrix4() },
  uMirrorHeight: { value: 0 },
  uMirrorOn: { value: 0 },
};

const COMMON = /* glsl */ `
uniform float uReach[${MAX_STRETCHES}];
uniform float uStretch, uFront, uTime, uBeat, uPulse, uNight, uHush;
uniform vec3 uHot;
float hash3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
}
/** How well the band played on this bit of road. */
float reachAt(float z){
  float s = clamp(z / uStretch - .5, 0., ${MAX_STRETCHES - 1}.);
  int i = int(floor(s)); int j = min(i + 1, ${MAX_STRETCHES - 1});
  return mix(uReach[i], uReach[j], smoothstep(.25, .75, fract(s))) * smoothstep(-26., -4., z);
}
`;
export const PAINT_VERTEX = `${COMMON}\nvarying vec3 vPlace;`;
export const PAINT_FRAGMENT = /* glsl */ `${COMMON}
varying vec3 vPlace;
float paintAt(vec3 p, out float rim){
  float r = reachAt(p.z);
  float n = noise3(p * .42) * 3.4 + noise3(p * 1.9) * .9 - 2.1;
  float up = r * 17.5 - 1.6 + n - max(0., p.y) - max(0., abs(p.x) - 5.2) * .3;
  float along = (uFront - p.z) + n * 1.1;
  float d = min(up, along);
  rim = smoothstep(-.02, .06, d) * (1. - smoothstep(.12, .75, d));
  return smoothstep(-.03, .08, d);
}
vec3 greyOf(vec3 c){
  float l = pow(dot(c, vec3(.32,.55,.13)), .8);
  vec3 day = mix(vec3(.05,.06,.072), vec3(.42,.455,.49), l);
  return mix(day, day * vec3(.45,.52,.7), uNight);
}
`;

interface PaintOptions extends MeshStandardMaterialParameters {
  /** Extra GLSL run in the vertex shader, after \`transformed\` exists. */
  vertex?: string;
  vertexHead?: string;
  /** Extra GLSL that can change the painted colour \`c\` before it is mixed in. */
  color?: string;
  fragmentHead?: string;
  /** Extra GLSL that can add light. */
  light?: string;
}
export function paintMaterial({ vertex = "", vertexHead = "", color = "", fragmentHead = "", light = "", ...rest }: PaintOptions = {}) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, ...rest });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, paint);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${PAINT_VERTEX}\nattribute float glow; varying float vGlow;\n${vertexHead}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvGlow = glow;\n${vertex}`)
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
        vec3 c = diffuseColor.rgb; vec3 g = greyOf(c);
        ${color}
        diffuseColor.rgb = mix(g, c, painted) * (1. - uHush * .55);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float lit = max(0., vGlow);
        totalEmissiveRadiance += rim * mix(uHot, vec3(1.,.72,.25), noise3(vPlace*.9)) * .9 * (1. - uHush);
        totalEmissiveRadiance += c * lit * painted * (.35 + .4 * uPulse + .5 * uNight) * (1. - uHush * .9);
        totalEmissiveRadiance += c * painted * uNight * .1;
        ${light}`,
      );
  };
  material.customProgramCacheKey = () => vertex + vertexHead + color + fragmentHead + light;
  return material;
}
