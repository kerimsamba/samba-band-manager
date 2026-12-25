import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  LineSegments,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from "three";

/** Rain falls around the camera and thins out as the street wakes up. */
export class Rain {
  readonly mesh: LineSegments;
  private uniforms = { uTime: { value: 0 }, uAmount: { value: 1 }, uAt: { value: new Vector3() }, uColor: { value: new Color("#c9d6e4") } };
  constructor(count: number) {
    const p = new Float32Array(count * 6);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const [x, y, z, k] = [Math.random(), Math.random(), Math.random(), Math.random()];
      p.set([x, y, z, x, y, z], i * 6);
      seed.set([0, k, 1, k], i * 4);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(p, 3));
    g.setAttribute("aEnd", new BufferAttribute(seed, 2));
    this.mesh = new LineSegments(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader: `attribute vec2 aEnd; uniform float uTime, uAmount; uniform vec3 uAt; varying float vA;
          void main(){
            vec3 box = vec3(34., 17., 38.); vec3 p = position * box;
            p.y = mod(p.y - uTime * (15. + aEnd.y * 6.), box.y);
            p.x = mod(p.x - uAt.x + p.y * .06, box.x) + uAt.x - box.x * .5;
            p.z = mod(p.z - uAt.z, box.z) + uAt.z - box.z * .8;
            p.y += aEnd.x * .55 + uAt.y - 4.; p.x += aEnd.x * .035;
            vA = step(aEnd.y, uAmount) * (.28 + .3 * aEnd.x);
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
          }`,
        fragmentShader: "uniform vec3 uColor; varying float vA; void main(){ if (vA < .01) discard; gl_FragColor = vec4(uColor, vA); }",
      }),
    );
    this.mesh.frustumCulled = false;
  }
  update(time: number, amount: number, at: Vector3) {
    this.uniforms.uTime.value = time;
    this.uniforms.uAmount.value = amount;
    this.uniforms.uAt.value.copy(at);
    this.mesh.visible = amount > 0.01;
  }
}

const INKS = ["#ff2f68", "#ff8a1f", "#ffd21f", "#19c48c", "#1fb2e8", "#a14dff", "#ffffff"].map((c) => new Color(c));
/** Paper confetti with a bit of flutter. */
export class Confetti {
  readonly mesh: InstancedMesh;
  private state: Float32Array;
  private at = 0;
  private live = 0;
  constructor(private max: number) {
    this.mesh = new InstancedMesh(new PlaneGeometry(0.085, 0.13), new MeshStandardMaterial({ side: DoubleSide, roughness: 0.6 }), max);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.state = new Float32Array(max * 8);
    const zero = new Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.mesh.setColorAt(i, INKS[i % INKS.length]);
    }
  }
  burst(count: number, x: number, y: number, z: number, power: number, spread = 1) {
    for (let n = 0; n < count; n++) {
      const i = (this.at++ % this.max) * 8;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * spread;
      this.state.set(
        [
          x + Math.cos(a) * r,
          y,
          z + Math.sin(a) * r,
          Math.cos(a) * power * Math.random() * 0.6,
          power * (0.55 + Math.random() * 0.6),
          Math.sin(a) * power * Math.random() * 0.6,
          Math.random() * 9 + 0.001,
          5 + Math.random() * 3,
        ],
        i,
      );
    }
    this.live = 9;
  }
  update(dt: number) {
    if (this.live <= 0) return;
    this.live -= dt;
    const { state } = this;
    const m = new Matrix4();
    const p = new Vector3();
    const q = new Quaternion();
    const e = new Euler();
    const s = new Vector3();
    for (let i = 0; i < this.max; i++) {
      const o = i * 8;
      if (state[o + 7] <= 0) continue;
      state[o + 7] -= dt;
      const drag = Math.exp(-dt * 1.9);
      state[o + 3] *= drag;
      state[o + 5] *= drag;
      state[o + 4] = Math.max(-1.25, state[o + 4] * drag - 5.2 * dt);
      const spin = state[o + 6] + state[o + 7] * 5;
      state[o] += (state[o + 3] + Math.sin(spin) * 0.5) * dt;
      state[o + 1] += state[o + 4] * dt;
      state[o + 2] += state[o + 5] * dt;
      m.compose(
        p.set(state[o], state[o + 1], state[o + 2]),
        q.setFromEuler(e.set(spin, spin * 0.7, spin * 0.4)),
        s.setScalar(Math.min(1, Math.max(0, state[o + 7]))),
      );
      this.mesh.setMatrixAt(i, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Fireworks {
  readonly mesh: Points;
  private max = 1400;
  private p = new Float32Array(this.max * 3);
  private vel = new Float32Array(this.max * 3);
  private life = new Float32Array(this.max);
  private c = new Float32Array(this.max * 3);
  private at = 0;
  constructor() {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(this.p, 3));
    g.setAttribute("color", new BufferAttribute(this.c, 3));
    g.setAttribute("life", new BufferAttribute(this.life, 1));
    this.mesh = new Points(
      g,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader:
          "attribute vec3 color; attribute float life; varying vec4 vC; void main(){ vC = vec4(color * 1.6, clamp(life, 0., 1.)); vec4 p = modelViewMatrix * vec4(position, 1.); gl_PointSize = life > 0. ? 260. / -p.z : 0.; gl_Position = projectionMatrix * p; }",
        fragmentShader:
          "varying vec4 vC; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vC.rgb, vC.a * (1. - smoothstep(.1, .5, d))); }",
      }),
    );
    this.mesh.frustumCulled = false;
  }
  launch(x: number, y: number, z: number) {
    const ink = INKS[Math.floor(Math.random() * 6)];
    for (let n = 0; n < 130; n++) {
      const i = this.at++ % this.max;
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u) * (8 + Math.random() * 2);
      this.p.set([x, y, z], i * 3);
      this.vel.set([Math.cos(a) * r, u * 9, Math.sin(a) * r], i * 3);
      this.c.set([ink.r, ink.g, ink.b], i * 3);
      this.life[i] = 1.5 + Math.random() * 0.7;
    }
  }
  update(dt: number) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      const drag = Math.exp(-dt * 1.5);
      for (let k = 0; k < 3; k++) {
        this.vel[i * 3 + k] = this.vel[i * 3 + k] * drag - (k === 1 ? 2.4 * dt : 0);
        this.p[i * 3 + k] += this.vel[i * 3 + k] * dt;
      }
    }
    this.mesh.visible = any;
    if (any) for (const n of ["position", "color", "life"]) this.mesh.geometry.getAttribute(n).needsUpdate = true;
  }
}
