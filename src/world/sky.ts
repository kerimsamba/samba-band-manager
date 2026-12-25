import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from "three";
import type { SkyId } from "../game/data";

export interface SkyLook {
  top: string;
  middle: string;
  low: string;
  sun: string;
  /** 0 is midday, 1 is properly dark. */
  night: number;
  ambient: string;
}
export const SKIES: Record<SkyId, SkyLook> = {
  drizzle: { top: "#3d86c9", middle: "#9fcbe6", low: "#ffe2b0", sun: "#fff0cf", night: 0, ambient: "#bcd7ee" },
  peach: { top: "#4b92d6", middle: "#f7c3a6", low: "#ffd9a0", sun: "#ffe3b8", night: 0, ambient: "#cfdcf0" },
  gold: { top: "#4a7fc0", middle: "#f5b878", low: "#ffb04f", sun: "#ffce85", night: 0.08, ambient: "#cfcde0" },
  rose: { top: "#463f8f", middle: "#e8709a", low: "#ffa56b", sun: "#ffb48a", night: 0.42, ambient: "#a894cf" },
  violet: { top: "#17143f", middle: "#6a3b9e", low: "#e8608f", sun: "#d38cff", night: 0.72, ambient: "#7a6cc0" },
  night: { top: "#070a22", middle: "#1f2466", low: "#a13f8c", sun: "#a9b6ff", night: 0.9, ambient: "#5a62ab" },
};

export class Sky {
  readonly mesh: Mesh;
  readonly horizon = new Color();
  private uniforms = {
    uTop: { value: new Color() },
    uMiddle: { value: new Color() },
    uLow: { value: new Color() },
    uSun: { value: new Color() },
    uMood: { value: 0 },
    uTime: { value: 0 },
    uNight: { value: 0 },
    uHush: { value: 0 },
  };
  private grey = new Color();
  look: SkyLook = SKIES.drizzle;
  constructor() {
    this.mesh = new Mesh(
      new SphereGeometry(230, 32, 20),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: this.uniforms,
        vertexShader:
          "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          uniform vec3 uTop, uMiddle, uLow, uSun; uniform float uMood, uTime, uNight, uHush;
          float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
          float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
          float fbm(vec2 p){ float a = .5, r = 0.; for (int i = 0; i < 5; i++){ r += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return r; }
          void main(){
            vec3 d = normalize(vDir); float h = max(0., d.y);
            vec2 plane = d.xz / (h + .16);
            float cloud = fbm(plane * .9 + uTime * .012);
            vec3 grey = mix(vec3(.50,.535,.57), vec3(.27,.30,.34), smoothstep(.0,.55,h) * .7 + (cloud - .5) * .9);
            grey *= mix(vec3(1.), vec3(.13,.16,.25), uNight);
            vec3 clear = mix(uLow, uMiddle, smoothstep(0., .2, h)); clear = mix(clear, uTop, smoothstep(.12, .62, h));
            // The sun comes up at the end of the street, behind the band.
            float sun = max(0., dot(d, normalize(vec3(.05, .27, -1.))));
            clear += uSun * (smoothstep(.9992, .9999, sun) * 6. + pow(sun, 1400.) * 2.4 + pow(sun, 160.) * .55 + pow(sun, 24.) * .22 + pow(sun, 5.) * .08) * mix(1., .3, uNight);
            float wisps = smoothstep(.5, .85, cloud) * (1. - smoothstep(.4, .9, h));
            clear = mix(clear, mix(uLow, vec3(1.), .35) * mix(1., .4, uNight), wisps * .5);
            float star = step(.9975, hash(floor(d.xy * 190. + d.z * 70.))) * uNight * smoothstep(.12, .5, h);
            clear += star * .8;
            float part = smoothstep(cloud * .75 - .05, cloud * .75 + .35, uMood * 1.25);
            vec3 c = mix(grey, clear, part) * (1. - uHush * .5);
            gl_FragColor = vec4(c, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }
  set(look: SkyLook) {
    this.look = look;
    const u = this.uniforms;
    u.uTop.value.set(look.top);
    u.uMiddle.value.set(look.middle);
    u.uLow.value.set(look.low);
    u.uSun.value.set(look.sun);
    u.uNight.value = look.night;
  }
  update(mood: number, time: number, hush: number) {
    const u = this.uniforms;
    u.uMood.value = mood;
    u.uTime.value = time;
    u.uHush.value = hush;
    const n = this.look.night;
    this.grey.setRGB(0.5 * (1 - n * 0.87), 0.535 * (1 - n * 0.84), 0.57 * (1 - n * 0.75));
    this.horizon
      .copy(this.grey)
      .lerp(u.uLow.value, Math.min(1, mood))
      .multiplyScalar(1 - hush * 0.5);
  }
}
