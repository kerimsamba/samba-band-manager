/** A Glasgow street, built fresh for each gig from its route. */
import { CanvasTexture, Color, Group, Matrix4, Mesh, PlaneGeometry, Float32BufferAttribute, SRGBColorSpace, BufferGeometry } from "three";
import type { Gig, Terrain } from "../game/data";
import { int, pick, random, type Rng } from "../game/rng";
import { Builder } from "./build";
import { Crowd, type Spot } from "./crowd";
import { paintMaterial, STRETCH } from "./paint";

const KERB = 5.2;
const FRONT = 8.6;
const WALLS = ["#f0527c", "#f08a3c", "#f2c033", "#35b58a", "#2fa5d4", "#8f74e0", "#ee7560", "#d64f90", "#77bf52", "#4470e0"];
const TRIMS = ["#fff4d6", "#ffffff", "#ffe8f0", "#e9fff4"];
const DOORS = ["#d81e5b", "#f25c05", "#1a936f", "#114bba", "#6a2bd9", "#b80f3c"];
const SIGNS = [
  "BIG SHUG'S VINYL",
  "CHIPS & CHEESE",
  "THE DAILY ROLL",
  "RAIN OR SHINE",
  "WEE DRAM",
  "SUDS LAUNDERETTE",
  "SENGA'S HAIR",
  "FRUIT & VEG",
  "TAPS AFF TANNING",
  "PIE IN THE SKY",
  "CLYDE CYCLES",
  "THE BOOK NOOK",
  "CURRY IN A HURRY",
  "MR KEYS",
  "TATTIES & CO",
  "BAKED YESTERDAY",
];
const SIGN_ROWS = 16;

let signs: CanvasTexture | null = null;
function signTexture() {
  if (signs) return signs;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const c = canvas.getContext("2d")!;
  SIGNS.forEach((text, i) => {
    const y = i * 64;
    c.fillStyle = ["#16110f", "#d81e5b", "#0d4fb8", "#0b7a5b", "#5b22b5", "#d14900"][i % 6];
    c.fillRect(0, y, 1024, 64);
    c.fillStyle = i % 3 === 1 ? "#ffe14d" : "#fff6e0";
    c.font = "700 42px 'Archivo Variable', Helvetica, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.letterSpacing = "4px";
    c.fillText(text, 512, y + 34);
  });
  signs = new CanvasTexture(canvas);
  signs.colorSpace = SRGBColorSpace;
  signs.anisotropy = 8;
  return signs;
}

/** The road turns into the wave pavement of Copacabana. */
const roadMaterial = () =>
  paintMaterial({
    color: /* glsl */ `
      float wave = vPlace.x + sin(vPlace.z * .62) * 1.05;
      float stripe = smoothstep(.0, .05, abs(fract(wave / 2.3) - .5) - .25);
      vec3 inkA = vec3(.995,.93,.80), inkB = vec3(.055,.045,.06);
      float block = floor(vPlace.z / uStretch);
      vec3 hot = mix(vec3(1.,.16,.36), vec3(1.,.55,.08), fract(block * .5) * 2.);
      hot = mix(hot, vec3(.1,.62,.86), step(1.5, mod(block, 3.)));
      c = mix(inkA, mix(inkB, hot, step(.5, fract(floor(wave / 2.3 + .25) * .5))), stripe);
      float seams = max(step(.94, fract(vPlace.x * 2.2)), step(.94, fract(vPlace.z * 2.2)));
      c *= 1. - seams * .08;
      float wet = smoothstep(.52, .66, noise3(vec3(vPlace.xz * .3, 2.)));
      g = mix(vec3(.105,.125,.15), vec3(.27,.32,.38), wet * .8) * mix(1., .55, uNight);
      float dash = step(abs(vPlace.x), .09) * step(.45, fract(vPlace.z * .16));
      g = mix(g, vec3(.5,.54,.57) * mix(1., .5, uNight), dash * .8);`,
    light: /* glsl */ `
      if (uMirrorOn > .5) {
        vec4 seen = uMirrorMatrix * vec4(vPlace, 1.);
        float ripple = noise3(vec3(vPlace.xz * 5., uTime * .6)) - .5;
        vec2 uv = seen.xy / seen.w + vec2(ripple * .012, ripple * .03);
        vec3 facing = normalize(cameraPosition - vPlace);
        float shine = pow(1. - clamp(facing.y, 0., 1.), 2.6);
        float puddle = smoothstep(.42, .68, noise3(vec3(vPlace.xz * .3, 2.)));
        float amount = shine * mix(.3 + .7 * puddle, .22 + .3 * puddle, painted) * smoothstep(1.2, .15, abs(vPlace.y - uMirrorHeight));
        totalEmissiveRadiance += texture2D(uMirror, uv).rgb * amount * (1. - uHush * .5);
      }`,
    fragmentHead: "uniform sampler2D uMirror; uniform mat4 uMirrorMatrix; uniform float uMirrorHeight, uMirrorOn;",
    roughness: 0.55,
  });

export interface Street {
  group: Group;
  length: number;
  /** Height of the road. */
  rise: (z: number) => number;
  crowd: Crowd;
  /** Hidden while the reflection is drawn. */
  ground: Mesh[];
  dispose: () => void;
}

export function buildStreet(gig: Gig, rng: Rng, density = 1): Street {
  const group = new Group();
  const length = gig.route.length * STRETCH;
  const near = -78;
  const far = length + 62;
  const middle = (i: number) => (i + 0.5) * STRETCH;
  const at = (z: number): Terrain => gig.route[Math.floor(z / STRETCH)] ?? "open";
  const hills = gig.route.flatMap((t, i) => (t === "hill" ? [middle(i)] : []));
  const rise = (z: number) => {
    let y = 0;
    for (const h of hills) {
      const t = (z - h) / (STRETCH * 1.5) + 0.5;
      if (t > 0 && t < 1) y += 4.2 * Math.sin(Math.PI * t) ** 2;
    }
    return y;
  };
  const b = new Builder();
  const signQuads: { matrix: Matrix4; row: number }[] = [];
  const windowSpots: Spot[] = [];

  const tenement = (z: number, width: number, side: 1 | -1) => {
    const y0 = rise(z);
    // Local space: x runs out from the wall towards the road, z along it.
    b.base = new Matrix4().makeTranslation(side * FRONT, y0, z).multiply(new Matrix4().makeScale(-side, 1, 1));
    const wall = pick(rng, WALLS);
    const trim = pick(rng, TRIMS);
    const dark = new Color(wall).multiplyScalar(0.72);
    const floors = int(rng, 2, 3);
    const ground = 3.7;
    const storey = 3.05;
    const top = ground + floors * storey;
    b.box(-3.5, top / 2 - 2, 0, 7, top + 4, width, wall);
    b.box(0.08, ground, 0, 0.5, 0.26, width, trim);
    b.box(0.16, top, 0, 0.75, 0.42, width + 0.1, trim);
    b.box(0.05, top - 0.42, 0, 0.36, 0.2, width, trim);
    for (let f = 1; f < floors; f++) b.box(0.03, ground + f * storey, 0, 0.18, 0.12, width, trim);
    b.add("roof", [-3.4, top + 0.2, 0], [7.2, 2.3, width], "#5a4f7a");
    for (const e of [-1, 1]) {
      if (random(rng) < 0.35) continue;
      b.box(-2.6, top + 2.2, e * (width / 2 - 0.55), 1.5, 2.3, 0.75, dark);
      for (let k = 0; k < 3; k++) b.add("cylinder", [-3.05 + k * 0.45, top + 3.6, e * (width / 2 - 0.55)], [0.13, 0.6, 0.13], "#ff9440");
    }

    // Shops, with the close door between them.
    const door = (random(rng) < 0.5 ? -1 : 1) * width * 0.18;
    b.box(0.02, 1.5, door, 0.2, 3, 1.35, trim);
    b.box(0.08, 1.4, door, 0.2, 2.7, 1.02, pick(rng, DOORS));
    for (const e of [-1, 1]) {
      const from = e < 0 ? -width / 2 + 0.25 : door + 0.85;
      const to = e < 0 ? door - 0.85 : width / 2 - 0.25;
      const w = to - from;
      if (w < 1.4) continue;
      const c = (from + to) / 2;
      b.box(0.03, 1.55, c, 0.16, 2.5, w, pick(rng, DOORS));
      b.box(0.09, 1.6, c, 0.16, 1.95, w - 0.35, "#ffe39a", 0.9);
      for (let k = 1; k < Math.floor(w / 1.3); k++) b.box(0.14, 1.6, from + (k * w) / Math.floor(w / 1.3), 0.14, 1.95, 0.08, trim);
      if (w > 2.6) {
        const matrix = new Matrix4()
          .makeTranslation(0.27, 3.13, c)
          .multiply(new Matrix4().makeRotationY(Math.PI / 2))
          .multiply(new Matrix4().makeScale(Math.min(w - 0.1, 5.4), 0.6, 1));
        signQuads.push({ matrix: b.base.clone().multiply(matrix), row: int(rng, 0, SIGNS.length - 1) });
        if (random(rng) < 0.55) {
          const stripes = Math.max(3, Math.round(w / 0.55));
          const ink = pick(rng, DOORS);
          for (let k = 0; k < stripes; k++)
            b.add(
              "box",
              [0.72, 2.66, from + ((k + 0.5) * w) / stripes],
              [1.25, 0.07, w / stripes],
              k % 2 ? "#fffaf0" : ink,
              0,
              [0, 0, -0.42],
            );
        }
      }
    }

    // Upper floors: flat windows and the big canted bays.
    const bays = width > 9.4 ? [-width * 0.27, width * 0.27] : [(random(rng) < 0.5 ? -1 : 1) * width * 0.22];
    for (const z of bays) {
      const h = floors * storey - 0.3;
      b.add("octagon", [-0.35, ground + h / 2 + 0.12, z], [1.42, h, 1.62], new Color(wall).lerp(new Color("#ffffff"), 0.12));
      b.add("octagon", [-0.35, top + 0.06, z], [1.62, 0.34, 1.82], trim);
    }
    const columns = Math.max(3, Math.round(width / 2.5));
    for (let f = 0; f < floors; f++) {
      const y = ground + f * storey + 1.62;
      const lit = () => (random(rng) < 0.62 ? 0.5 + random(rng) * 0.7 : 0.05);
      const glass = () => pick(rng, ["#ffd166", "#ffe39a", "#ffb84d", "#ff9fc4", "#8fe8ff"]);
      for (const z of bays) {
        for (const [dx, dz, turn] of [
          [1.0, 0, 0],
          [0.62, 1.05, -0.8],
          [0.62, -1.05, 0.8],
        ]) {
          b.add("box", [dx - 0.03, y, z + dz], [0.14, 1.9, 0.98], trim, 0, [0, turn, 0]);
          b.add("box", [dx + 0.03, y, z + dz], [0.14, 1.62, 0.76], glass(), lit(), [0, turn, 0]);
        }
      }
      for (let k = 0; k < columns; k++) {
        const z = -width / 2 + ((k + 0.5) * width) / columns;
        if (bays.some((v) => Math.abs(v - z) < 2.05)) continue;
        b.box(0.02, y, z, 0.16, 1.95, 1.16, trim);
        b.box(0.07, y, z, 0.14, 1.68, 0.88, glass(), lit());
        b.box(0.16, y, z, 0.08, 0.07, 0.88, trim);
        b.box(0.14, y - 1.02, z, 0.34, 0.12, 1.32, trim);
      }
      for (const z of bays)
        if (random(rng) < (at(b.base.elements[14]) === "windows" ? 1 : 0.22))
          windowSpots.push({
            x: side * (FRONT - 1.12),
            y: y0 + y - 2.02,
            z: b.base.elements[14] + z + (random(rng) - 0.5) * 0.4,
            turn: (-side * Math.PI) / 2,
            needs: 0.12 + ((f + 1) / floors) * 0.62,
            size: 1.05,
            window: true,
          });
    }
  };

  for (const side of [-1, 1] as const) {
    let z = near;
    while (z < far) {
      const width = 8.2 + random(rng) * 3.2;
      const c = z + width / 2;
      const square = gig.route.findIndex((t, i) => t === "square" && side === (i % 2 ? 1 : -1) && Math.abs(c - middle(i)) < STRETCH * 0.36);
      if (square >= 0) {
        // Leave the plot empty and set the buildings back behind it.
        b.base = new Matrix4();
        b.box(side * (FRONT + 8.5), rise(c) - 0.5, c, 19, 1.3, width + 0.02, "#ffe3b8");
        const h = 9 + random(rng) * 6;
        b.box(side * 29, h / 2, c, 9, h, width, pick(rng, WALLS));
        for (let y = 2; y < h - 1; y += 2.6)
          for (let k = -1; k <= 1; k++) b.box(side * 24.4, y + 0.4, c + k * width * 0.3, 0.2, 1.5, 1, "#ffe39a", 0.7);
      } else {
        const bridge = gig.route.some((t, i) => t === "bridge" && Math.abs(c - middle(i)) < width / 2 + 3.2);
        if (!bridge) tenement(c, width - 0.02, side);
        else {
          b.base = new Matrix4();
          b.box(side * (FRONT + 3.5), 4.4 + rise(c), c, 7, 9.4, width, "#c96f4a");
        }
      }
      z += width;
    }
  }

  b.base = new Matrix4();
  gig.route.forEach((terrain, i) => {
    const z = middle(i);
    if (terrain === "bridge") bridge(b, z);
    if (terrain === "square") statue(b, i % 2 ? 1 : -1, z, rise(z));
  });
  furniture(
    b,
    rng,
    near,
    far,
    rise,
    gig.route.map((t, i) => (t === "bridge" ? middle(i) : NaN)),
  );
  if (gig.id === "clyde") crane(b, -62);
  b.base = new Matrix4();
  skyline(b, near);
  backstreets(b, rng, near, far);

  const solid = new Mesh(b.build(), paintMaterial());
  solid.castShadow = solid.receiveShadow = true;
  group.add(solid);

  const road = new Mesh(ribbon(-KERB, KERB, near, far, 0, rise), roadMaterial());
  road.receiveShadow = true;
  group.add(road);
  const ground = [road];
  for (const side of [-1, 1]) {
    const a = side < 0 ? -FRONT - 0.2 : KERB;
    const kerb = new Mesh(ribbon(a, a + FRONT + 0.2 - KERB, near, far, 0.17, rise, "#ffdba6"), solid.material);
    kerb.receiveShadow = true;
    group.add(kerb);
    ground.push(kerb);
  }
  const boards = signMesh(signQuads);
  group.add(boards);

  // Who's about: a few people under umbrellas, and everyone else once it gets good.
  const spots: Spot[] = [...windowSpots];
  gig.route.forEach((terrain, i) => {
    const n = Math.round((terrain === "square" ? 170 : 104) * density);
    for (let k = 0; k < n; k++) {
      const side = random(rng) < 0.5 ? -1 : 1;
      const open = terrain === "square" && side === (i % 2 ? 1 : -1);
      const z = (i + random(rng)) * STRETCH;
      const depth = open ? random(rng) ** 1.4 * 12 : random(rng) * 2.35;
      const x = side * (KERB + 0.35 + depth);
      const always = k < n * 0.11;
      if (terrain === "bridge" && Math.abs(z - middle(i)) < 3.4 && Math.abs(x) > 6.2) continue;
      spots.push({
        x,
        z,
        y: rise(z) + (open && depth > 3 ? 0.17 : 0.17),
        turn: -side * (Math.PI / 2) + (random(rng) - 0.5) * 0.9 + side * 0.35,
        needs: always ? -1 : 0.06 + (k / n) * 0.92,
        umbrella: always || random(rng) < 0.09,
      });
    }
  });
  const crowd = new Crowd(spots, rng, density < 1);
  group.add(crowd.people, crowd.umbrellas);

  return {
    group,
    length,
    rise,
    crowd,
    ground,
    dispose() {
      group.traverse((o) => {
        if (o instanceof Mesh && o !== crowd.people && o !== crowd.umbrellas) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((x) => x.dispose());
        }
      });
      crowd.dispose();
    },
  };
}

function ribbon(
  x0: number,
  x1: number,
  from: number,
  to: number,
  y: number,
  rise: (z: number) => number,
  color = "#ffffff",
): BufferGeometry {
  const rows = Math.ceil((to - from) / 1.6);
  const g = new PlaneGeometry(x1 - x0, to - from, 1, rows).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (from + to) / 2);
  const pos = g.getAttribute("position");
  const c = new Color(color);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, rise(pos.getZ(i)) + y);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.computeVertexNormals();
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setAttribute("glow", new Float32BufferAttribute(new Float32Array(pos.count), 1));
  return g;
}
function signMesh(quads: { matrix: Matrix4; row: number }[]): Mesh {
  const plane = new PlaneGeometry(1, 1).toNonIndexed();
  const pos = plane.getAttribute("position");
  const uv = plane.getAttribute("uv");
  const out = { p: [] as number[], n: [] as number[], u: [] as number[] };
  for (const { matrix, row } of quads) {
    const mirrored = matrix.determinant() < 0;
    for (let i = 0; i < pos.count; i++) {
      const j = mirrored ? i - (i % 3) + (2 - (i % 3)) : i;
      const v = matrix.elements;
      const [x, y] = [pos.getX(j), pos.getY(j)];
      out.p.push(v[0] * x + v[4] * y + v[12], v[1] * x + v[5] * y + v[13], v[2] * x + v[6] * y + v[14]);
      out.n.push(-Math.sign(v[12]), 0, 0);
      // A mirrored wall would print its sign backwards.
      const u = uv.getX(j);
      out.u.push(mirrored ? 1 - u : u, 1 - (row + 1 - uv.getY(j)) / SIGN_ROWS);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(out.p, 3));
  g.setAttribute("normal", new Float32BufferAttribute(out.n, 3));
  g.setAttribute("uv", new Float32BufferAttribute(out.u, 2));
  g.setAttribute("color", new Float32BufferAttribute(new Float32Array(out.p.length).fill(1), 3));
  g.setAttribute("glow", new Float32BufferAttribute(new Float32Array(out.p.length / 3).fill(0.25), 1));
  return new Mesh(g, paintMaterial({ map: signTexture(), side: 2 }));
}

function bridge(b: Builder, z: number) {
  const steel = "#2f56d9";
  for (const side of [-1, 1]) {
    b.box(side * 7.4, 4, z, 2.5, 9, 5.4, "#c96f4a");
    b.box(side * 7.4, 8.1, z, 2.8, 0.5, 5.8, "#fff4d6");
  }
  b.box(0, 9.3, z, 26, 0.7, 5, steel);
  for (const e of [-1, 1]) {
    b.box(0, 10.3, z + e * 2.5, 26, 1.8, 0.2, steel);
    b.box(0, 11.2, z + e * 2.55, 26, 0.22, 0.36, "#ffd21f");
    b.box(0, 8.95, z + e * 2.55, 26, 0.22, 0.36, "#ffd21f");
    for (let x = -12; x <= 12; x += 2) b.box(x, 10.1, z + e * 2.62, 0.16, 2, 0.14, "#ffd21f");
  }
  // The orange train that is always going over when you're underneath.
  b.box(1, 12, z, 17, 2.5, 2.7, "#ff8a1f");
  b.box(1, 12.25, z, 17.05, 0.95, 2.76, "#ffe39a", 1);
  b.box(1, 11.1, z, 17.08, 0.3, 2.8, "#16110f");
}
/** The Duke, on his horse, wearing the cone. */
function statue(b: Builder, side: number, z: number, y: number) {
  const bronze = "#3ccf9a";
  const x = side * (FRONT + 5.2);
  b.box(x, y + 1.7, z, 2, 3.4, 3.4, "#fff4d6");
  b.box(x, y + 0.4, z, 2.8, 0.8, 4.2, "#ffcf33");
  b.box(x, y + 3.5, z, 2.3, 0.3, 3.7, "#ffcf33");
  b.add("ball", [x, y + 5.35, z], [0.62, 0.72, 1.35], bronze);
  for (const [dx, dz] of [
    [0.35, 0.85],
    [-0.35, 0.85],
    [0.35, -0.85],
    [-0.35, -0.85],
  ])
    b.add("cylinder", [x + dx, y + 4.3, z + dz], [0.14, 1.5, 0.14], bronze);
  b.add("cylinder", [x, y + 6.2, z + 1.35], [0.3, 1.5, 0.34], bronze, 0, [0.6, 0, 0]);
  b.add("ball", [x, y + 6.95, z + 1.9], [0.28, 0.32, 0.6], bronze);
  b.add("cylinder", [x, y + 6.7, z - 0.1], [0.4, 1.4, 0.36], bronze);
  b.add("ball", [x, y + 7.7, z - 0.1], [0.34, 0.38, 0.34], bronze);
  b.add("cone", [x, y + 8.5, z - 0.1], [0.42, 1.25, 0.42], "#ff6a13", 0.9);
  b.add("cylinder", [x, y + 8.42, z - 0.1], [0.27, 0.2, 0.27], "#ffffff", 0.6);
  b.box(x, y + 7.95, z - 0.1, 0.95, 0.1, 0.95, "#ff6a13", 0.6);
}
function furniture(b: Builder, rng: Rng, near: number, far: number, rise: (z: number) => number, bridges: number[]) {
  const flags = ["#ff3d6e", "#ffd21f", "#23c48e", "#1fb2e8", "#ff8a1f", "#a56bff"];
  let count = 0;
  for (let z = near + 6; z < far; z += 11.3) {
    if (bridges.some((x) => Math.abs(x - z) < 5)) continue;
    const y = rise(z);
    for (const side of [-1, 1]) {
      b.add("cylinder", [side * 5.75, y + 3, z], [0.08, 6, 0.08], "#2b2352");
      b.add("cylinder", [side * 5.75, y + 0.5, z], [0.17, 1, 0.17], "#2b2352");
      b.box(side * 5.3, y + 5.95, z, 1.1, 0.09, 0.09, "#2b2352");
      b.add("ball", [side * 4.85, y + 5.75, z], [0.26, 0.3, 0.26], "#ffe9a8", 2.4);
    }
    // Bunting sags from post to post.
    const flagsAcross = 15;
    const lean = (random(rng) - 0.5) * 7;
    for (let k = 0; k <= flagsAcross; k++) {
      const t = k / flagsAcross;
      const x = -5.7 + t * 11.4;
      const sag = Math.sin(Math.PI * t) * 1.15;
      b.add("cone", [x, y + 7.15 - sag, z + 1 + lean * (t - 0.5)], [0.27, 0.62, 0.05], flags[(k + count) % 6], 0.25, [Math.PI, 0, 0]);
    }
    count++;
    if (random(rng) < 0.42) {
      const side = random(rng) < 0.5 ? -1 : 1;
      car(b, side * 6.05 - side * 1.65, rise(z + 5), z + 5, pick(rng, ["#ff3d6e", "#1fb2e8", "#ffd21f", "#23c48e", "#16110f"]));
    }
  }
}
function car(b: Builder, x: number, y: number, z: number, color: string) {
  // Parked tight to the kerb, out of the parade's way.
  const px = Math.sign(x) * 4.75;
  b.box(px, y + 0.62, z, 1.35, 0.62, 3.3, color);
  b.box(px, y + 1.16, z - 0.15, 1.18, 0.56, 1.8, "#cfeaff", 0.1);
  b.box(px, y + 1.48, z - 0.15, 1.2, 0.1, 1.85, color);
  for (const dz of [-1.05, 1.05])
    for (const dx of [-0.6, 0.6]) b.add("cylinder", [px + dx, y + 0.34, z + dz], [0.33, 0.2, 0.33], "#16110f", 0, [0, 0, Math.PI / 2]);
  for (const dx of [-0.42, 0.42]) b.box(px + dx, y + 0.68, z + 1.67, 0.28, 0.2, 0.06, "#fff6c9", 1.4);
}
/** The rest of the city, seen over the rooftops once the band has gone by. */
function backstreets(b: Builder, rng: Rng, near: number, far: number) {
  b.box(0, -4.6, (near + far) / 2, 260, 0.5, far - near + 260, "#c9a36f");
  for (const side of [-1, 1])
    for (const row of [27, 41, 58])
      for (let z = near - 30; z < far + 40;) {
        const width = 11 + random(rng) * 9;
        const h = 9 + random(rng) * 5 + (random(rng) < 0.06 ? 16 : 0);
        const x = side * (row + random(rng) * 2);
        b.box(x, h / 2 - 3, z + width / 2, 8, h + 6, width - 0.2, pick(rng, WALLS));
        b.add("roof", [x, h, z + width / 2], [8.4, 2.4, width], "#5a4f7a");
        for (const e of [-1, 1]) b.box(x, h + 2, z + width / 2 + e * (width / 2 - 0.7), 1.6, 2, 0.8, "#b06a4c");
        z += width + (random(rng) < 0.15 ? 9 : 0);
      }
}
/** What closes off the end of the street: a spire, the university tower, high flats. */
function skyline(b: Builder, near: number) {
  const z = near - 14;
  b.box(-15, 9, z, 13, 18, 6, "#a983ff");
  b.box(14, 8, z - 6, 14, 16, 6, "#ff7f66");
  b.box(3.4, 13, z - 22, 4.6, 26, 4.6, "#ff9440");
  b.add("cone", [3.4, 33, z - 22], [2.9, 15, 2.9], "#ffcf33");
  for (const dx of [-2, 2]) for (const dz of [-2, 2]) b.add("cone", [3.4 + dx, 28, z - 22 + dz], [0.6, 5, 0.6], "#ffcf33");
  b.box(-6.5, 16, z - 34, 5, 32, 5, "#35b8ea");
  for (let y = 3; y < 30; y += 2.6) b.box(-6.5, y, z - 31.4, 4.2, 0.9, 0.2, "#ffe39a", 1);
}
/** The big hammerhead crane on the river. */
function crane(b: Builder, z: number) {
  const steel = "#ffcf33";
  for (const dx of [-2.6, 2.6]) for (const dz of [-2.6, 2.6]) b.box(dx, 14, z + dz, 0.6, 28, 0.6, steel, 0.35);
  for (let y = 3; y < 28; y += 4.2)
    for (const e of [-2.6, 2.6]) {
      b.add("box", [0, y + 2, z + e], [6.6, 0.32, 0.32], steel, 0.35, [0, 0, 0.67]);
      b.add("box", [0, y + 2, z + e], [6.6, 0.32, 0.32], steel, 0.35, [0, 0, -0.67]);
    }
  b.box(7, 30, z, 46, 1.4, 2.6, steel, 0.5);
  b.box(7, 33.4, z, 40, 0.5, 2, steel, 0.5);
  for (let x = -12; x < 28; x += 3.2) b.add("box", [x, 31.7, z], [4.4, 0.28, 0.28], steel, 0.4, [0, 0, x % 2 ? 0.85 : -0.85]);
  b.box(-12, 28.6, z, 6, 3, 3.4, "#ff3d6e", 0.3);
  b.box(24, 24, z, 0.14, 11, 0.14, steel, 0.4);
  b.add("cylinder", [24, 15.6, z], [3.4, 4.4, 3.4], "#ff3d6e", 0.6);
  b.add("cylinder", [24, 17.9, z], [3.55, 0.35, 3.55], "#fff4d6", 0.9);
}
