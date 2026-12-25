/**
 * What the air does to light: haze that thickens with distance and glows towards the sun,
 * and pools of light under the street lamps. Everything outdoors shares it.
 */
import { ShaderChunk } from "three";

/** Metres between lamp posts, and where they stand. */
export const LAMP_GAP = 14;
export const LAMP_X = 5.45;
export const LAMP_Y = 5.3;

export const AIR_UNIFORMS = /* glsl */ `
uniform vec3 uSunWay, uSunInk;
uniform vec4 uHills;
uniform float uLamp;
`;
export const RISE_GLSL = /* glsl */ `
/** Height of the road, the same sum as street.ts does. */
float riseAt(float z){
  vec2 t = (vec2(z) - uHills.xy) / 42. + .5; vec2 s = sin(3.14159265 * clamp(t, 0., 1.));
  return dot(s * s, uHills.zw);
}`;
export const LAMPS_GLSL = /* glsl */ `
/** Light from the two nearest pairs of lamps, without a real light for each. All four sums are done at once, as every pixel pays for this. */
vec3 lampsAt(vec3 p, vec3 n){
  if (uLamp < .4) return vec3(0.);
  float near = (floor(p.z / ${LAMP_GAP}. + .5) * ${LAMP_GAP}.) - p.z;
  float next = near > 0. ? near - ${LAMP_GAP}. : near + ${LAMP_GAP}.;
  vec4 dx = vec4(${LAMP_X}, -${LAMP_X}, ${LAMP_X}, -${LAMP_X}) - p.x;
  vec4 dz = vec4(near, near, next, next);
  float dy = ${LAMP_Y} + riseAt(p.z) - p.y;
  vec4 d2 = dx * dx + dz * dz + dy * dy;
  // Each pair has faded out by the time the next one takes over.
  vec4 reach = max(vec4(0.), 1. - dz * dz / ${LAMP_GAP * LAMP_GAP}.);
  vec4 facing = max(vec4(0.), (n.x * dx + n.y * dy + n.z * dz) * inversesqrt(d2) * .8 + .2);
  return vec3(1., .66, .34) * dot(facing * reach, 1. / (1.5 + d2)) * uLamp * 1.15;
}`;

let done = false;
/** Swap three's flat fog for one that knows where the sun is. */
export function hangHaze() {
  if (done) return;
  done = true;
  ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth; varying vec3 vFogWay;
#endif`;
  ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = -mvPosition.z;
  vFogWay = transpose(mat3(viewMatrix)) * mvPosition.xyz;
#endif`;
  ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogWay;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear, fogFar;
  #endif
  #ifdef SUNLIT
    ${"uniform vec3 uFogSun; uniform vec3 uFogWay;"}
  #endif
#endif`;
  ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  vec3 fogWay = normalize(vFogWay); float fogFar_ = length(vFogWay);
  #ifdef FOG_EXP2
    // Thicker near the ground.
    float high = max(0., cameraPosition.y + vFogWay.y * .5);
    float fogFactor = 1. - exp(-fogDensity * fogFar_ * (.35 + .65 * exp(-high * .05)));
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  vec3 haze = fogColor;
  #ifdef SUNLIT
    float towards = max(0., dot(fogWay, uFogWay));
    haze += uFogSun * (pow(towards, 6.) * .1 + pow(towards, 60.) * .22);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, haze, fogFactor);
#endif`;
}
