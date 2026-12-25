/** A Glasgow street, put together from the Blender kit for each gig's route. */
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { Gig, Terrain } from "../game/data";
import { int, pick, random, type Rng } from "../game/rng";
import { LAMP_GAP, LAMP_X } from "./air";
import type { Assets } from "./assets";
import { Builder } from "./build";
import { Crowd, type Spot } from "./crowd";
import { Kit, sharpen, SURFACE_GLSL, type Surfaces } from "./kit";
import { FRONT, KERB, paint, paintMaterial, STRETCH } from "./paint";

/** What the band paints the walls, and what the shopkeepers painted the shops. */
const WALLS = ["#e8436f", "#ee7a2e", "#f0b429", "#23a37b", "#2592c9", "#7d62d6", "#e55f49", "#cc3f86", "#5fae49", "#3a62d8"].map(
  (c) => new Color(c),
);
const PAINTS = ["#0e3b34", "#17254f", "#5a1020", "#101418", "#0c4a63", "#6b2410", "#33205c", "#0f5a3a", "#8a1433", "#c9a21c"].map(
  (c) => new Color(c),
);
const CLOTHS = ["#c8143c", "#0c5a8c", "#0d6b4a", "#e07a10", "#5a2a96"].map((c) => new Color(c));
const CARS = ["#b8142f", "#12486e", "#d8d9d6", "#23282e", "#c79a12", "#1d6b52"].map((c) => new Color(c));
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
const FLAT = 2.3;
const BAY = 3.5;
const GROUND = 3.9;
/** The upper floors start here, clear of the shop signs. */
const FIRST = 4.55;
const STOREY = 3.15;

let signs: CanvasTexture | null = null;
/** Hand-painted gold and cream lettering on nothing, so the shop's own paint shows through. */
function signTexture() {
  if (signs) return signs;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1536;
  const c = canvas.getContext("2d")!;
  SIGNS.forEach((text, i) => {
    const y = i * 96;
    c.fillStyle = i % 3 ? "#f6ead0" : "#f0c14b";
    c.font = `${i % 2 ? 700 : 800} ${i % 2 ? 58 : 64}px 'Archivo Variable', Helvetica, sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.letterSpacing = i % 2 ? "9px" : "2px";
    c.fillText(text, 512, y + 50, 980);
  });
  signs = new CanvasTexture(canvas);
  signs.colorSpace = SRGBColorSpace;
  signs.anisotropy = 8;
  return signs;
}

/** Tarmac with standing water, until it turns into the wave pavement of Copacabana. */
const roadMaterial = (surfaces: Surfaces) =>
  paintMaterial({
    uniforms: { uTarmac: { value: surfaces.tarmac }, uPaving: { value: surfaces.paving } },
    fragmentHead: /* glsl */ `
      uniform sampler2D uMirror, uTarmac, uPaving; uniform mat4 uMirrorMatrix; uniform float uMirrorHeight, uMirrorOn;
      ${SURFACE_GLSL}
      float pool; vec2 ring;
      /** Rings where drops land. */
      vec2 ringsAt(vec2 p){
        vec2 sum = vec2(0.);
        for (int i = 0; i < 2; i++) {
          vec2 q = p * (2.6 + float(i) * 1.3) + float(i) * 7.3; vec2 cell = floor(q);
          float k = hash3(vec3(cell, float(i))); float t = fract(uTime * (1.1 + k * .5) + k * 9.);
          vec2 to = fract(q) - .5 - (vec2(hash3(vec3(cell, 3.)), hash3(vec3(cell, 5.))) - .5) * .5; float d = length(to);
          sum += to / max(d, .01) * sin((d - t * .5) * 46.) * (1. - smoothstep(0., .09, abs(d - t * .5))) * (1. - t) * step(k, uRain);
        }
        return sum;
      }`,
    color: /* glsl */ `
      vec3 tar = surfaceAt(uTarmac, vPlace, nOut, 1.9, .55, nBump);
      float wear = noise3(vec3(vPlace.xz * .3, 2.));
      float near = (1. - smoothstep(12., 34., length(vPlace - cameraPosition)));
      pool = smoothstep(.45, .68, wear + (tar.b - .5) * .16 * near - .035 * cos(vPlace.x * 1.05));
      ring = uRain > .02 ? ringsAt(vPlace.xz) : vec2(0.);
      // Wheel tracks are darker and smoother.
      float track = (1. - smoothstep(.1, .5, abs(abs(abs(vPlace.x) - 2.9) - .8)));
      g = vec3(.082,.09,.102) * (.45 + tar.b * 1.15) * (1. - track * .18);
      float dash = step(abs(vPlace.x), .075) * step(.45, fract(vPlace.z * .16)) + step(abs(abs(vPlace.x) - ${(KERB - 0.42).toFixed(2)}), .055) + step(abs(abs(vPlace.x) - ${(KERB - 0.24).toFixed(2)}), .055);
      g = mix(g, vec3(.4,.41,.38) * (.4 + tar.b), min(1., dash) * smoothstep(.25, .5, tar.b + noise3(vPlace * 3.) * .3) * .85);
      g *= 1. - pool * .55;

      float wave = vPlace.x + sin(vPlace.z * .62) * 1.05;
      float stripe = smoothstep(.0, .035, abs(fract(wave / 2.3) - .5) - .25);
      vec3 inkA = vec3(.66,.58,.46), inkB = vec3(.045,.04,.05);
      float block = floor(vPlace.z / uStretch);
      vec3 hot = mix(vec3(.92,.09,.26), vec3(.98,.42,.04), fract(block * .5) * 2.);
      hot = mix(hot, vec3(.04,.42,.68), step(1.5, mod(block, 3.)));
      c = mix(inkA, mix(inkB, hot, step(.5, fract(floor(wave / 2.3 + .25) * .5))), stripe);
      // Thousands of little hand-cut stones.
      vec2 cob = vPlace.xz * 13. + vec2(noise3(vPlace * 2.), noise3(vPlace * 2. + 9.)) * .8; cob.x += floor(cob.y) * .37;
      vec2 f = abs(fract(cob) - .5); float gap = (1. - smoothstep(.4, .5, max(f.x, f.y)));
      float far = (1. - smoothstep(9., 26., length(vPlace - cameraPosition)));
      c *= mix(.9, .55 + .5 * gap + .22 * (hash3(vec3(floor(cob), 1.)) - .5), far) * (.8 + .4 * tar.b);
      kitRough = mix(mix(.62, .3, pool), mix(.62, .24, pool), painted);
      nBump = normalize(mix(nBump, nOut, max(pool * .97, painted * .75)) + vec3(ring.x, 0., ring.y) * .3 * (.35 + pool));
      c *= 1. - pool * .25;`,
    light: /* glsl */ `
      if (uMirrorOn > .5) {
        vec4 seen = uMirrorMatrix * vec4(vPlace, 1.);
        vec2 ripple = vec2(noise3(vec3(vPlace.xz * 5., uTime * .6)), noise3(vec3(vPlace.xz * 5. + 40., uTime * .6))) - .5;
        vec2 uv = seen.xy / seen.w + ripple * vec2(.006, .02) + nBump.xz * vec2(.03, .1) * (1. - pool * .4);
        vec3 facing = normalize(cameraPosition - vPlace);
        float shine = .04 + .96 * pow(1. - clamp(dot(facing, nBump), 0., 1.), 4.);
        float amount = shine * mix(.28 + .72 * pool, .1 + .42 * pool, painted) * (1. - smoothstep(.15, 1.2, abs(vPlace.y - uMirrorHeight)));
        // Rough ground smears what it reflects.
        vec3 there = texture2D(uMirror, uv).rgb * .4;
        for (int i = 1; i < 4; i++) there += texture2D(uMirror, uv + vec2(0., float(i) * .011 * (1.3 - pool))).rgb * .2;
        // A low sun in the wet would bleach out the colour they've just painted.
        there = min(there, vec3(mix(1.6, .8, painted)));
        diffuseColor.rgb *= 1. - amount * .7;
        totalEmissiveRadiance += there * amount * (1. - uHush * .35);
      }`,
    roughness: 0.55,
  });
const pavementMaterial = (surfaces: Surfaces) =>
  paintMaterial({
    uniforms: { uPaving: { value: surfaces.paving } },
    fragmentHead: `uniform sampler2D uPaving; ${SURFACE_GLSL}`,
    color: /* glsl */ `
      vec3 slab = surfaceAt(uPaving, vPlace, nOut, 3.6, .7, nBump);
      float damp = smoothstep(.42, .66, noise3(vec3(vPlace.xz * .45, 7.)));
      float kerb = step(abs(vPlace.x), ${(KERB + 0.26).toFixed(2)});
      g = vec3(.2,.212,.228) * (.35 + slab.b * 1.05) * mix(1., .62, damp) * mix(1., 1.25, kerb);
      c = mix(vec3(.93,.66,.4), vec3(.98,.86,.66), step(.5, fract(floor(vPlace.z / 1.2) * .5))) * (.35 + slab.b); c = mix(c, vec3(.96,.93,.86), kerb);
      kitRough = mix(.75, .3, damp); nBump = normalize(mix(nBump, nOut, damp * .6));`,
  });

export interface Street {
  group: Group;
  length: number;
  /** Height of the road. */
  rise: (z: number) => number;
  /** The underside of whatever is overhead, for keeping the camera out of it. */
  ceiling: (z: number) => number;
  crowd: Crowd;
  /** Hidden while the reflection is drawn. */
  ground: Mesh[];
  /** Things that move by themselves, and how finely to draw what's near the camera. */
  update: (time: number, along: number, eye: Vector3) => void;
  /** Lighter shapes everywhere, for a reflection that ripples too much to tell. */
  coarsen: (eye: Vector3, on: boolean) => void;
  dispose: () => void;
}
const HILL = 4.2;
const BRIDGE_HALF = 3.6;

export function buildStreet(gig: Gig, rng: Rng, assets: Assets, density = 1): Street {
  const group = new Group();
  const length = gig.route.length * STRETCH;
  const near = -78;
  const far = length + 62;
  const middle = (i: number) => (i + 0.5) * STRETCH;
  const at = (z: number): Terrain => gig.route[Math.floor(z / STRETCH)] ?? "open";
  const places = (t: Terrain) => gig.route.flatMap((x, i) => (x === t ? [middle(i)] : []));
  const hills = places("hill").slice(0, 2);
  const bridges = places("bridge");
  const rise = (z: number) => {
    let y = 0;
    for (const h of hills) {
      const t = (z - h) / (STRETCH * 1.5) + 0.5;
      if (t > 0 && t < 1) y += HILL * Math.sin(Math.PI * t) ** 2;
    }
    return y;
  };
  paint.uHills.value.set(hills[0] ?? -999, hills[1] ?? -999, hills[0] ? HILL : 0, hills[1] ? HILL : 0);
  const underBridge = (z: number, slack = 0) => bridges.some((b) => Math.abs(z - b) < BRIDGE_HALF + slack);

  const kit = new Kit(assets.city, assets.cityFar);
  const letters: { at: Matrix4; row: number }[] = [];
  const windowSpots: Spot[] = [];

  /** Stand on a plot: x comes out towards the road, z runs along it. */
  const plot = (side: 1 | -1, out: number, y: number, z: number) =>
    new Matrix4().makeTranslation(side * out, y, z).multiply(new Matrix4().makeRotationY(side > 0 ? Math.PI : 0));
  const move = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) =>
    new Matrix4().makeTranslation(x, y, z).scale(new Vector3(sx, sy, sz));

  const tenement = (z: number, columns: ("flat" | "bay")[], side: 1 | -1, out = FRONT) => {
    const width = columns.reduce((a, c) => a + (c === "bay" ? BAY : FLAT), 0);
    const y0 = rise(z);
    const base = plot(side, out, y0, z);
    const wall = pick(rng, WALLS)
      .clone()
      .offsetHSL((random(rng) - 0.5) * 0.02, 0, (random(rng) - 0.5) * 0.05);
    const seed = random(rng);
    const put = (piece: string, m: Matrix4, ink = wall, w = wall) => kit.put(piece, new Matrix4().multiplyMatrices(base, m), w, ink, seed);
    const floors = random(rng) < 0.3 ? 2 : 3;
    const top = FIRST + floors * STOREY;
    const from = -width / 2;
    const to = width / 2;

    // Behind the front, so the ends and the back are solid.
    put("block", move(-3.35, 0, 0, 6.6, top + 0.6, width - 0.02));
    put("block", move(-3.35, -4, 0, 6.9, 4.05, width));

    // The close up to the flats, with shops on either side.
    const door = (random(rng) - 0.5) * Math.max(0, width - 7.5);
    put("close", move(0, 0, door), pick(rng, PAINTS));
    for (const [a, b] of [
      [from, door - 0.8],
      [door + 0.8, to],
    ]) {
      const w = b - a;
      if (w < 2.2) {
        if (w > 0.05) put("wall", move(0, 0, (a + b) / 2, 1, GROUND, w));
        continue;
      }
      const ink = pick(rng, PAINTS);
      put("pilaster", move(0, 0, a + 0.17), ink);
      put("pilaster", move(0, 0, b - 0.17), ink);
      const inside = w - 0.68;
      const n = Math.max(1, Math.round((inside - 1.1) / 1.15));
      const pane = (inside - 1.1) / n;
      const where = int(rng, 0, n);
      let s = a + 0.34;
      for (let k = 0; k <= n; k++) {
        if (k === where) {
          put("shop_door", move(0, 0, s + 0.55), ink);
          s += 1.1;
        }
        if (k === n) break;
        put("shop_glass", move(0, 0, s + pane / 2, 1, 1, pane), ink);
        s += pane;
      }
      put("fascia", move(0, 0, (a + b) / 2, 1, 1, inside), ink);
      const sign = Math.min(inside - 0.1, 5.2);
      const m = move(0.125, 3.41, (a + b) / 2)
        .multiply(new Matrix4().makeRotationY(Math.PI / 2))
        .scale(new Vector3(sign, sign * 0.094 * 1.05, 1));
      letters.push({ at: new Matrix4().multiplyMatrices(base, m), row: int(rng, 0, SIGNS.length - 1) });
      if (random(rng) < 0.45) {
        const cloth = pick(rng, CLOTHS);
        const lengths = Math.max(1, Math.round(inside));
        for (let k = 0; k < lengths; k++)
          put("awning", move(0.02, 0, a + 0.34 + ((k + 0.5) * inside) / lengths, 1, 1, inside / lengths), cloth);
      }
    }

    // Upstairs.
    put("wall", move(0, GROUND, 0, 1, FIRST - GROUND, width));
    put("course", move(0, FIRST, 0, 1, 1, width));
    let s = from;
    for (const kind of columns) {
      const w = kind === "bay" ? BAY : FLAT;
      const c = s + w / 2;
      s += w;
      for (let f = 0; f < floors; f++) put(kind, move(0, FIRST + f * STOREY, c));
      if (kind === "bay") {
        put("bay_base", move(0, FIRST + 0.02, c));
        put("bay_top", move(0, top, c));
      }
      const lively = out === FRONT ? (at(z) === "windows" ? 0.85 : 0.2) : 0.12;
      for (let f = 0; f < floors; f++) {
        if (random(rng) > lively) continue;
        const spot = new Vector3(kind === "bay" ? 0.4 : -0.38, FIRST + f * STOREY - 0.12, c + (random(rng) - 0.5) * 0.3).applyMatrix4(base);
        windowSpots.push({
          x: spot.x,
          y: spot.y,
          z: spot.z,
          turn: (-side * Math.PI) / 2,
          needs: 0.12 + ((f + 1) / floors) * 0.62,
          window: true,
        });
      }
    }
    put("cornice", move(0, top, 0, 1, 1, width));
    const eaves = top + 0.62;
    put("roof", move(0, eaves, 0, 1, 1, width - 0.3));
    for (const e of [-1, 1]) {
      put("gable", move(0, eaves, e * (width / 2 - 0.19)));
      if (random(rng) < 0.75) put("chimney", move(-3.3, eaves + 1.75, e * (width / 2 - 0.34)));
    }
    if (random(rng) < 0.8) put("pipe", move(0, 0.2, to - 0.12, 1, (top - 0.2) / 13, 1));
    return width;
  };
  const wide = (columns: string[]) => columns.reduce((a, c) => a + (c === "bay" ? BAY : FLAT), 0);
  const FRONTS: ("flat" | "bay")[][] = [
    ["flat", "bay", "flat", "bay", "flat"],
    ["bay", "flat", "bay"],
    ["bay", "flat", "flat", "bay"],
    ["flat", "bay", "bay", "flat"],
    ["flat", "bay", "flat", "flat"],
    ["bay", "flat", "flat", "flat", "bay"],
  ];

  for (const side of [-1, 1] as const) {
    let z = near;
    while (z < far) {
      let columns = pick(rng, FRONTS);
      // Stop short of the railway, which has walls of its own.
      const next = bridges.find((b) => b + BRIDGE_HALF > z + 0.01);
      if (next !== undefined && z >= next - BRIDGE_HALF - 0.01) {
        z = next + BRIDGE_HALF;
        continue;
      }
      let width = wide(columns);
      if (next !== undefined && z + width > next - BRIDGE_HALF) {
        const room = next - BRIDGE_HALF - z;
        columns = room > 5.8 ? ["flat", "bay"] : [];
        width = columns.length ? wide(columns) : room;
        if (!columns.length) {
          const c = z + room / 2;
          kit.put(
            "block",
            new Matrix4().makeTranslation(side * (FRONT + 3.4), rise(c), c).scale(new Vector3(6.8, 9.2, room)),
            new Color("#b4583a"),
            undefined,
            random(rng),
          );
          z += room;
          continue;
        }
      }
      const c = z + width / 2;
      const square = gig.route.findIndex((t, i) => t === "square" && side === (i % 2 ? 1 : -1) && Math.abs(c - middle(i)) < STRETCH * 0.4);
      // Round a square, the buildings stand back.
      tenement(c, columns, side, square >= 0 ? FRONT + 13 : FRONT);
      z += width;
    }
  }

  // The railway.
  const steel = new Color("#1f3f8f");
  for (const z of bridges) {
    const y = rise(z);
    for (const side of [-1, 1]) {
      kit.put(
        "block",
        new Matrix4().makeTranslation(side * (FRONT + 2.6), y - 1, z).scale(new Vector3(6.6, 8, BRIDGE_HALF * 2)),
        new Color("#b4583a"),
        undefined,
        0.3,
      );
      kit.put(
        "block",
        new Matrix4().makeTranslation(side * (FRONT + 2.6), y + 6.6, z).scale(new Vector3(7, 0.4, BRIDGE_HALF * 2 + 0.3)),
        new Color("#e8d8b4"),
        undefined,
        0.2,
      );
    }
    const across = new Matrix4().makeRotationY(Math.PI / 2);
    for (let k = 0; k < 7; k++)
      for (const dz of [-3.3, -1.1, 1.1, 3.3])
        kit.put("girder", new Matrix4().makeTranslation(-12 + k * 4, y + 6.55, z + dz).multiply(across), steel, steel, 0.5);
    kit.put(
      "block",
      new Matrix4().makeTranslation(0, y + 8.45, z).scale(new Vector3(27, 0.35, BRIDGE_HALF * 2)),
      new Color("#3a3f4a"),
      undefined,
      0.5,
    );
  }
  const trainInk = new Color("#e8640c");
  const carriages = bridges.length ? [-1, 0, 1] : [];
  const train = new Kit(assets.city);
  for (const k of carriages) train.put("train", new Matrix4().makeTranslation(k * 14.3, 0, 0), trainInk, trainInk, 0.4);

  gig.route.forEach((terrain, i) => {
    if (terrain !== "square") return;
    const side = i % 2 ? 1 : -1;
    const z = middle(i);
    const bronze = new Color("#e8d3a8");
    kit.put(
      "statue",
      new Matrix4().makeTranslation(side * (FRONT + 4.6), rise(z) + 0.15, z).scale(new Vector3(1.15, 1.15, 1.15)),
      bronze,
      bronze,
      0.6,
    );
    for (let k = -3; k <= 3; k++)
      kit.put("bollard", new Matrix4().makeTranslation(side * (KERB + 0.55), rise(z + k * 1.7) + 0.15, z + k * 1.7), bronze);
  });

  // Lamp posts keep the same time as the light they throw.
  const flags = new Builder();
  let string = 0;
  for (let k = Math.ceil(near / LAMP_GAP); k * LAMP_GAP < far; k++) {
    const z = k * LAMP_GAP;
    if (underBridge(z, 1)) continue;
    const y = rise(z);
    for (const side of [-1, 1] as const)
      kit.put(
        "lamp",
        plot(side, LAMP_X + 0.98, y + 0.15, z).multiply(new Matrix4().makeRotationY(Math.PI)),
        WALLS[0],
        WALLS[0],
        random(rng),
      );
    if (z > -20 && string++ % 1 === 0) bunting(flags, y, z + 0.4, (random(rng) - 0.5) * 5, string);
    for (const side of [-1, 1] as const) {
      if (random(rng) > 0.36 || underBridge(z + 7, 3)) continue;
      const cab = random(rng) < 0.4;
      const ink = cab ? new Color("#0b0c0f") : pick(rng, CARS);
      // Two wheels up on the pavement, as is the custom.
      const m = new Matrix4()
        .makeTranslation(side * (KERB - 0.75), rise(z + 7) + 0.07, z + 7)
        .multiply(new Matrix4().makeRotationZ(side * 0.07));
      kit.put(cab ? "taxi" : "car", m.multiply(new Matrix4().makeRotationY(random(rng) < 0.5 ? Math.PI : 0)), ink, ink, random(rng));
    }
    if (random(rng) < 0.4) {
      const side = random(rng) < 0.5 ? -1 : 1;
      for (let n = 0; n < int(rng, 1, 3); n++)
        kit.put(
          "bin",
          plot(side, FRONT - 0.42, rise(z + 3) + 0.15, z + 3 + n * 0.68),
          WALLS[0],
          pick(
            rng,
            ["#17508c", "#1c6b3c", "#5a2a86", "#2b2f36"].map((c) => new Color(c)),
          ),
        );
    }
  }

  // Rooftops beyond, for when the camera gets up there, and what closes off the end.
  for (const side of [-1, 1])
    for (const row of [30, 45, 63, 85])
      for (let z = near - 40; z < far + 50;) {
        const width = 13 + random(rng) * 12;
        const h = 11 + random(rng) * 5 + (random(rng) < 0.07 ? 20 : 0);
        const x = side * (row + random(rng) * 2);
        const wall = pick(rng, WALLS);
        const seed = random(rng);
        const c = z + width / 2;
        kit.put("block", new Matrix4().makeTranslation(x, -3, c).scale(new Vector3(8, h + 3, width - 0.2)), wall, wall, seed, 1);
        kit.put("roof", new Matrix4().makeTranslation(x + 3.6, h, c).scale(new Vector3(1.1, 1, width)), wall, wall, seed);
        for (const e of [-1, 1]) kit.put("chimney", new Matrix4().makeTranslation(x, h + 1.7, c + e * (width / 2 - 0.6)), wall, wall, seed);
        z += width + (random(rng) < 0.2 ? 9 : 0);
      }
  const end = near - 16;
  const stone = new Color("#e6a85c");
  kit.put("tower", new Matrix4().makeTranslation(-13.5, -2, end - 46).scale(new Vector3(1.25, 1.25, 1.25)), stone, stone, 0.2);
  for (const [x, z, w, h, d] of [
    [-24, 4, 20, 15, 9],
    [21, 0, 22, 14, 9],
    [30, -30, 9, 46, 9],
    [44, -44, 9, 54, 9],
    [-44, -30, 26, 20, 10],
  ])
    kit.put(
      "block",
      new Matrix4().makeTranslation(x, -2, end + z).scale(new Vector3(w, h, d)),
      pick(rng, WALLS),
      undefined,
      random(rng),
      1,
    );

  const solid = kit.build(assets.surfaces, STRETCH * 1.5);
  group.add(solid);
  const trains = bridges.length ? train.build(assets.surfaces, 1000) : new Group();
  group.add(trains);
  if (gig.id === "clyde") crane(flags, -62);
  const extras = new Mesh(
    flags.build(),
    paintMaterial({
      side: 2,
      vertexHead: "",
      vertex:
        "if (glow > .1 && glow < .3) transformed += vec3(0., 0., sin(uTime * 3.1 + position.x * 2.3 + position.z) * .09) * fract(position.y * 7.);",
    }),
  );
  extras.castShadow = true;
  group.add(extras);

  const road = new Mesh(
    loft(
      [
        [-KERB, 0],
        [KERB, 0],
      ],
      near - 30,
      far,
      rise,
    ),
    roadMaterial(assets.surfaces),
  );
  road.receiveShadow = true;
  group.add(road);
  const ground = [road];
  const slabs = pavementMaterial(assets.surfaces);
  for (const side of [-1, 1]) {
    const line: [number, number][] = [
      [KERB, -0.05],
      [KERB, 0.13],
      [KERB + 0.03, 0.15],
      [FRONT + 14.5, 0.15],
    ];
    const kerb = new Mesh(loft(side > 0 ? line : line.map(([x, y]) => [-x, y] as [number, number]).reverse(), near - 30, far, rise), slabs);
    kerb.receiveShadow = true;
    group.add(kerb);
    ground.push(kerb);
  }
  const earth = new Mesh(
    loft(
      [
        [-400, -3],
        [400, -3],
      ],
      near - 260,
      far + 200,
      () => 0,
    ),
    slabs,
  );
  group.add(earth);
  const boards = lettering(letters);
  group.add(boards);

  // Who's about: a few people under umbrellas, and everyone else once it gets good.
  const spots: Spot[] = [...windowSpots];
  gig.route.forEach((terrain, i) => {
    const n = Math.round((terrain === "square" ? 190 : 112) * density);
    for (let k = 0; k < n; k++) {
      const side = random(rng) < 0.5 ? -1 : 1;
      const open = terrain === "square" && side === (i % 2 ? 1 : -1);
      const z = (i + random(rng)) * STRETCH;
      const depth = open ? random(rng) ** 1.4 * 11 : random(rng) ** 1.25 * 2.7;
      const x = side * (KERB + 0.42 + depth);
      const always = k < n * 0.1;
      // Leave room for the Duke, the lamp posts and the parked cars.
      if (open && Math.abs(z - middle(i)) < 2.6 && Math.abs(depth - 7.8) < 1.6) continue;
      if (Math.abs(((z / LAMP_GAP + 0.5) % 1) - 0.5) * LAMP_GAP < 0.35 && depth < 0.4) continue;
      spots.push({
        x,
        z,
        y: rise(z) + 0.15,
        turn: -side * (Math.PI / 2) + (random(rng) - 0.5) * 0.9 + side * 0.35,
        needs: always ? -1 : 0.06 + (k / n) * 0.92,
        umbrella: always || random(rng) < 0.07,
      });
    }
  });
  const crowd = new Crowd(spots, rng, assets);
  group.add(crowd.group);

  return {
    group,
    length,
    rise,
    ceiling: (z) => rise(z) + (underBridge(z, 1) ? 6.4 : 60),
    crowd,
    ground,
    coarsen(eye, on) {
      sharpen(solid, eye, on ? 0 : undefined);
      crowd.look(eye, on ? 0 : undefined);
    },
    update(time, along, eye) {
      sharpen(solid, eye);
      crowd.look(eye);
      // A train is always going over when you're underneath.
      const b = bridges.reduce((a, z) => (Math.abs(z - along) < Math.abs(a - along) ? z : a), bridges[0] ?? 0);
      trains.position.set(((time * 9) % 150) - 75, rise(b) + 8.6, b);
    },
    dispose() {
      group.traverse((o) => {
        if (o instanceof Mesh && !crowd.owns(o)) {
          for (const g of o.userData.shapes ?? [o.geometry]) g.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((x) => x.dispose());
        }
      });
      crowd.dispose();
    },
  };
}

/** Pull a cross-section along the street, up and down its hills. */
function loft(line: [number, number][], from: number, to: number, rise: (z: number) => number): BufferGeometry {
  const rows = Math.ceil((to - from) / 1.4);
  const p: number[] = [];
  const n: number[] = [];
  const index: number[] = [];
  for (let k = 0; k + 1 < line.length; k++) {
    const [[x0, y0], [x1, y1]] = [line[k], line[k + 1]];
    const l = Math.hypot(x1 - x0, y1 - y0);
    const base = p.length / 3;
    for (let r = 0; r <= rows; r++) {
      const z = from + ((to - from) * r) / rows;
      const y = rise(z);
      const slope = (rise(z + 0.1) - rise(z - 0.1)) / 0.2;
      const v = new Vector3(-(y1 - y0) / l, (x1 - x0) / l, (-slope * (x1 - x0)) / l).normalize();
      p.push(x0, y0 + y, z, x1, y1 + y, z);
      n.push(v.x, v.y, v.z, v.x, v.y, v.z);
      if (r < rows) {
        const a = base + r * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p, 3));
  g.setAttribute("normal", new Float32BufferAttribute(n, 3));
  g.setAttribute("color", new Float32BufferAttribute(new Float32Array(p.length).fill(1), 3));
  g.setAttribute("glow", new Float32BufferAttribute(new Float32Array(p.length / 3), 1));
  g.setIndex(index);
  return g;
}
function lettering(quads: { at: Matrix4; row: number }[]): Mesh {
  const plane = new PlaneGeometry(1, 1).toNonIndexed();
  const pos = plane.getAttribute("position");
  const uv = plane.getAttribute("uv");
  const p: number[] = [];
  const n: number[] = [];
  const u: number[] = [];
  const v = new Vector3();
  for (const { at, row } of quads)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(at);
      p.push(v.x, v.y, v.z);
      n.push(-Math.sign(at.elements[12]), 0, 0);
      u.push(uv.getX(i), 1 - (row + 1 - uv.getY(i)) / SIGNS.length);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p, 3));
  g.setAttribute("normal", new Float32BufferAttribute(n, 3));
  g.setAttribute("uv", new Float32BufferAttribute(u, 2));
  g.setAttribute("color", new Float32BufferAttribute(new Float32Array(p.length).fill(1), 3));
  g.setAttribute("glow", new Float32BufferAttribute(new Float32Array(p.length / 3).fill(0.4), 1));
  return new Mesh(
    g,
    paintMaterial({ map: signTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
}

/** Flags on a string from post to post, moving in the wind. */
function bunting(b: Builder, y: number, z: number, lean: number, count: number) {
  const inks = ["#ff2d5e", "#ffc814", "#12b886", "#1597d4", "#ff7a14", "#8f4dff"];
  const n = 19;
  const at = (t: number) =>
    [-LAMP_X + t * LAMP_X * 2, y + 6.55 - Math.sin(Math.PI * t) * 1.05, z + lean * (t - 0.5)] as [number, number, number];
  for (let k = 0; k < n; k++) {
    const [x0, y0, z0] = at(k / n);
    const [x1, y1, z1] = at((k + 1) / n);
    const l = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    b.add("box", [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [l, 0.014, 0.014], "#d9d2c4", 0, [
      0,
      -Math.atan2(z1 - z0, x1 - x0),
      Math.atan2(y1 - y0, x1 - x0),
    ]);
    b.flag([x0 + (x1 - x0) * 0.1, y0, z0], [x1 - (x1 - x0) * 0.1, y1, z1], 0.5, inks[(k + count) % 6]);
  }
}
/** The big hammerhead crane on the river. */
function crane(b: Builder, z: number) {
  const steel = "#f0b429";
  for (const dx of [-2.6, 2.6]) for (const dz of [-2.6, 2.6]) b.box(dx + 7, 14, z + dz, 0.6, 28, 0.6, steel, 0.35);
  for (let y = 3; y < 28; y += 4.2)
    for (const e of [-2.6, 2.6]) {
      b.add("box", [7, y + 2, z + e], [6.6, 0.32, 0.32], steel, 0.35, [0, 0, 0.67]);
      b.add("box", [7, y + 2, z + e], [6.6, 0.32, 0.32], steel, 0.35, [0, 0, -0.67]);
    }
  b.box(14, 30, z, 46, 1.4, 2.6, steel, 0.5);
  b.box(14, 33.4, z, 40, 0.5, 2, steel, 0.5);
  for (let x = -5; x < 35; x += 3.2) b.add("box", [x, 31.7, z], [4.4, 0.28, 0.28], steel, 0.4, [0, 0, x % 2 ? 0.85 : -0.85]);
  b.box(-5, 28.6, z, 6, 3, 3.4, "#c8204c", 0.3);
  b.box(31, 24, z, 0.14, 11, 0.14, steel, 0.4);
}
