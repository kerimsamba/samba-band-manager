/** Turns what the camera sees into something that looks shot on film: focus, glow, shafts of light, grade and grain. */
import {
  CustomToneMapping,
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  NoToneMapping,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  ShaderChunk,
  ShaderMaterial,
  Color,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

const VERTEX = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const DEPTH = /* glsl */ `
uniform sampler2D uDepth; uniform vec2 uClip;
float metresAt(vec2 uv){ float z = texture2D(uDepth, uv).r * 2. - 1.; return 2. * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x)); }`;

export interface Look {
  /** How far away is sharp, and how quickly it goes soft either side. 0 keeps everything sharp. */
  focus: number;
  shallow: number;
  /** Where the sun is on screen, 0 to 1, and how much it shines through. */
  sun: Vector3;
  shafts: number;
  sunInk: Color;
  bloom: number;
  /** 0 is a wet Tuesday, 1 is carnival. */
  mood: number;
  night: number;
  hush: number;
  time: number;
  grain: number;
}

export class Film {
  private scene: WebGLRenderTarget;
  private lens: WebGLRenderTarget;
  private halfA: WebGLRenderTarget;
  private halfB: WebGLRenderTarget;
  private rays: WebGLRenderTarget;
  private bloom = new UnrealBloomPass(new Vector2(1, 1), 0.3, 0.75, 0.95);
  private quad = new FullScreenQuad();
  private gather: ShaderMaterial;
  private blur: ShaderMaterial;
  private join: ShaderMaterial;
  private shaft: ShaderMaterial;
  private print: ShaderMaterial;

  constructor() {
    const target = (samples = 0, depth = false) => {
      const t = new WebGLRenderTarget(1, 1, {
        type: HalfFloatType,
        samples,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: depth,
      });
      if (depth) t.depthTexture = new DepthTexture(1, 1);
      return t;
    };
    this.scene = target(4, true);
    this.lens = target();
    this.halfA = target();
    this.halfB = target();
    this.rays = target();
    const make = (uniforms: Record<string, unknown>, fragmentShader: string) =>
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
      });
    const depth = { uDepth: this.scene.depthTexture, uClip: new Vector2(0.3, 400) };
    this.gather = make(
      { ...depth, uPicture: this.scene.texture, uFocus: 10, uShallow: 0, uStep: new Vector2() },
      /* glsl */ `varying vec2 vUv; uniform sampler2D uPicture; uniform float uFocus, uShallow; uniform vec2 uStep; ${DEPTH}
      void main(){
        float d = metresAt(vUv); float soft = clamp((d - uFocus) / d * uShallow, -1., 1.);
        vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += min(texture2D(uPicture, vUv + uStep * (vec2(i & 1, i >> 1) - .5)).rgb, 12.);
        gl_FragColor = vec4(c * .25, soft);
      }`,
    );
    this.blur = make(
      { uPicture: this.halfA.texture, uStep: new Vector2(), uSize: 9 },
      /* glsl */ `varying vec2 vUv; uniform sampler2D uPicture; uniform vec2 uStep; uniform float uSize;
      void main(){
        vec4 here = texture2D(uPicture, vUv); vec4 sum = vec4(here.rgb, 1.); float reach = 0.;
        for (int i = 1; i < 34; i++) {
          float r = sqrt(float(i) / 33.), a = float(i) * 2.39996;
          vec4 s = texture2D(uPicture, vUv + vec2(cos(a), sin(a)) * r * uStep * uSize);
          // Things behind can't smear over what's sharp in front of them.
          float far = abs(s.a); if (s.a > here.a) far = min(far, abs(here.a) * 1.2);
          float w = smoothstep(r - .15, r + .1, far); sum += vec4(s.rgb, 1.) * w; reach += w;
        }
        gl_FragColor = vec4(sum.rgb / sum.a, max(abs(here.a), reach / 33. * step(here.a, 1.) * .9));
      }`,
    );
    this.join = make(
      { uPicture: this.scene.texture, uSoft: this.halfB.texture, uShallow: 0 },
      /* glsl */ `varying vec2 vUv; uniform sampler2D uPicture, uSoft; uniform float uShallow;
      void main(){ vec3 c = texture2D(uPicture, vUv).rgb; if (uShallow > 0.) { vec4 s = texture2D(uSoft, vUv); c = mix(c, s.rgb, smoothstep(.09, .34, s.a)); } gl_FragColor = vec4(c, 1.); }`,
    );
    this.shaft = make(
      { ...depth, uSun: new Vector3(), uPicture: this.lens.texture, uAspect: 1 },
      /* glsl */ `varying vec2 vUv; uniform sampler2D uPicture; uniform vec3 uSun; uniform float uAspect; ${DEPTH}
      void main(){
        // Walk from here towards the sun, adding up how much open sky there is on the way.
        vec2 step_ = (uSun.xy - vUv) * .82 / 40.; float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 p = vUv + step_ * jitter; float sum = 0., w = 1.;
        for (int i = 0; i < 40; i++) {
          if (p.x > 0. && p.x < 1. && p.y > 0. && p.y < 1.) sum += step(.99995, texture2D(uDepth, p).r) * w * exp(-length((p - uSun.xy) * vec2(uAspect, 1.)) * 3.4);
          p += step_; w *= .968;
        }
        gl_FragColor = vec4(vec3(sum / 22.), 1.);
      }`,
    );
    this.print = make(
      {
        uPicture: this.lens.texture,
        uRays: this.rays.texture,
        uInk: new Color(),
        uShafts: 0,
        uMood: 0,
        uNight: 0,
        uHush: 0,
        uTime: 0,
        uGrain: 1,
        uAspect: 1,
        toneMappingExposure: 1,
      },
      /* glsl */ `varying vec2 vUv; uniform sampler2D uPicture, uRays; uniform vec3 uInk; uniform float uShafts, uMood, uNight, uHush, uTime, uGrain, uAspect;
      #define saturate(a) clamp(a, 0., 1.)
      #include <tonemapping_pars_fragment>
      float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 7.13) * 43758.5453); }
      void main(){
        vec2 off = vUv - .5; float r = length(off * vec2(uAspect, 1.) / max(uAspect, 1.)) * 1.3;
        // A breath of colour fringing in the corners.
        vec2 fringe = off * r * r * .0035;
        vec3 c = vec3(texture2D(uPicture, vUv + fringe).r, texture2D(uPicture, vUv).g, texture2D(uPicture, vUv - fringe).b);
        c += uInk * texture2D(uRays, vUv).r * uShafts;
        c *= 1. - smoothstep(.35, 1.05, r) * mix(.5, .38, uMood);
        c = AgXToneMapping(c);
        float l = dot(c, vec3(.2126, .7152, .0722));
        // Cold and flat on a wet Tuesday; rich once the street comes alive. But the first splash of paint is the
        // whole point, so whatever has colour in it already keeps it.
        float colour = smoothstep(.05, .22, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)));
        vec3 cold = mix(vec3(l), c, mix(.82, 1.6, colour)) * mix(vec3(.955, .995, 1.06), vec3(1.), colour);
        vec3 rich = mix(vec3(l), c, 1.5);
        c = mix(cold, rich, uMood);
        vec3 s = smoothstep(vec3(0.), vec3(1.), c); c = mix(c, s, mix(mix(.5, .8, colour), .85, uMood));
        l = saturate(dot(c, vec3(.2126, .7152, .0722)));
        c += (mix(vec3(-.004,.006,.016), vec3(.022,.008,-.02), smoothstep(.1, .8, l))) * mix(.8, 1.15, uMood);
        c = mix(c, vec3(l) * vec3(.9,.97,1.1), uHush * .35);
        gl_FragColor = vec4(saturate(c), 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (rnd(gl_FragCoord.xy) - .5) * .035 * uGrain * (1. - l * .6);
      }`,
    );
  }
  resize(width: number, height: number) {
    const [w, h] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
    this.scene.setSize(w, h);
    this.lens.setSize(w, h);
    this.halfA.setSize(w >> 1, h >> 1);
    this.halfB.setSize(w >> 1, h >> 1);
    this.rays.setSize(w >> 2, h >> 2);
    this.bloom.setSize(w, h);
    this.gather.uniforms.uStep.value.set(1 / w, 1 / h);
    this.blur.uniforms.uStep.value.set(2 / w, 2 / h);
    // The same softness whatever the resolution.
    this.blur.uniforms.uSize.value = h / 105;
    this.shaft.uniforms.uAspect.value = this.print.uniforms.uAspect.value = w / h;
  }
  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, look: Look) {
    const draw = (material: ShaderMaterial, to: WebGLRenderTarget | null) => {
      this.quad.material = material;
      renderer.setRenderTarget(to);
      this.quad.render(renderer);
    };
    const tone = renderer.toneMapping;
    renderer.toneMapping = NoToneMapping;
    renderer.setRenderTarget(this.scene);
    renderer.clear();
    renderer.render(scene, camera);
    for (const m of [this.gather, this.shaft]) m.uniforms.uClip.value.set(camera.near, camera.far);
    if (look.shallow > 0.02) {
      this.gather.uniforms.uFocus.value = look.focus;
      this.gather.uniforms.uShallow.value = look.shallow;
      draw(this.gather, this.halfA);
      draw(this.blur, this.halfB);
    }
    this.join.uniforms.uShallow.value = look.shallow > 0.02 ? 1 : 0;
    draw(this.join, this.lens);
    this.bloom.strength = look.bloom;
    this.bloom.render(renderer, this.lens, this.lens, 0, false);
    const u = this.print.uniforms;
    // Off to one side, the shafts fade out before the sun leaves the picture.
    const edge = Math.max(Math.abs(look.sun.x - 0.5), Math.abs(look.sun.y - 0.5));
    const shafts = look.sun.z > 0 ? look.shafts * Math.max(0, Math.min(1, (1.1 - edge) / 0.5)) : 0;
    if (shafts > 0.01) {
      this.shaft.uniforms.uSun.value.copy(look.sun);
      draw(this.shaft, this.rays);
    }
    u.uShafts.value = shafts;
    u.uInk.value.copy(look.sunInk);
    u.uMood.value = look.mood;
    u.uNight.value = look.night;
    u.uHush.value = look.hush;
    u.uTime.value = look.time % 61;
    u.uGrain.value = look.grain;
    u.toneMappingExposure.value = renderer.toneMappingExposure;
    draw(this.print, null);
    renderer.toneMapping = tone;
  }
  dispose() {
    for (const t of [this.scene, this.lens, this.halfA, this.halfB, this.rays]) t.dispose();
    for (const m of [this.gather, this.blur, this.join, this.shaft, this.print]) m.dispose();
    this.bloom.dispose();
    this.quad.dispose();
  }
}
/**
 * Phones don't get the film pass, so the same look is folded into how each surface is drawn.
 * Must run before anything is drawn.
 */
export function gradeInPlace() {
  ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
    "vec3 CustomToneMapping( vec3 color ) { return color; }",
    `vec3 CustomToneMapping( vec3 color ) {
      vec3 c = AgXToneMapping( color );
      c = max( mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, 1.42 ), 0. );
      c = mix( c, smoothstep( vec3( 0. ), vec3( 1. ), c ), .72 );
      return clamp( c * vec3( 1.015, 1., .985 ), 0., 1. );
    }`,
  );
  return CustomToneMapping;
}
