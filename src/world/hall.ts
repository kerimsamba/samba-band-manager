/** Where the band lives between gigs: a community sports hall, slightly too warm. */
import { Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PointLight } from "three";
import { COLS, MAX_ROWS } from "../game/band";
import { Builder } from "./build";

export const GAP_X = 1.5;
export const GAP_Z = 1.62;
/** Where a formation position stands, with the front row at z = 0. */
export const standing = (slot: number) => ({
  x: ((slot % COLS) - (COLS - 1) / 2) * GAP_X,
  z: -Math.floor(slot / COLS) * GAP_Z,
});

export function buildHall() {
  const group = new Group();
  const b = new Builder();
  const w = 17;
  const near = 9;
  const far = -13;
  const depth = near - far;
  const mid = (near + far) / 2;
  // Sprung floor in narrow boards, with the court lines everyone trips over.
  for (let i = 0; i < 34; i++)
    b.box(
      -w / 2 + (i + 0.5) * (w / 34),
      -0.05,
      mid,
      w / 34 - 0.012,
      0.1,
      depth,
      new Color("#d9b98f").offsetHSL(0, 0, ((i * 7919) % 11) / 230 - 0.024),
    );
  b.box(0, -0.12, mid, w, 0.1, depth, "#7a4e2b");
  const line = (x: number, z: number, lw: number, ld: number, c: string) => b.box(x, 0.004, z, lw, 0.006, ld, c);
  for (const x of [-6.3, 6.3]) line(x, mid, 0.06, depth - 2, "#f4f6f8");
  line(0, near - 1.6, 12.6, 0.06, "#f4f6f8");
  line(0, far + 1, 12.6, 0.06, "#f4f6f8");
  line(-4.6, mid, 0.05, depth - 2, "#2f7dd1");
  line(4.6, mid, 0.05, depth - 2, "#2f7dd1");

  // Walls: painted brick below, plaster above.
  const wall = "#e9ebe8";
  const paint = "#2f8f83";
  b.box(0, 3.4, far - 0.1, w, 7.2, 0.2, wall);
  b.box(0, 0.85, far + 0.02, w, 1.7, 0.08, paint);
  b.box(0, 1.74, far + 0.05, w, 0.07, 0.1, "#ffffff");
  for (const side of [-1, 1]) {
    b.box(side * (w / 2 + 0.1), 3.4, mid, 0.2, 7.2, depth, wall);
    b.box(side * (w / 2 - 0.02), 0.85, mid, 0.08, 1.7, depth, paint);
    for (let z = far + 2.4; z < near - 1; z += 3.5) {
      b.box(side * (w / 2 - 0.03), 4.2, z, 0.1, 2.9, 2.2, "#ffffff");
      b.box(side * (w / 2 - 0.07), 4.2, z, 0.1, 2.6, 1.9, side < 0 ? "#dff1ff" : "#c8dff0", 1);
      b.box(side * (w / 2 - 0.11), 4.2, z, 0.1, 0.06, 1.9, "#ffffff");
      b.box(side * (w / 2 - 0.11), 4.2, z, 0.1, 2.6, 0.06, "#ffffff");
    }
  }
  // Stage at the back with the curtains drawn, a hoop nobody lowered, and kit.
  b.box(0, 0.5, far + 1.2, 10.5, 1, 2.2, "#8a5a34");
  b.box(0, 1.02, far + 1.2, 10.7, 0.08, 2.3, "#b9814d");
  for (let i = 0; i < 21; i++) b.add("cylinder", [-4.9 + i * 0.49, 3.05, far + 0.55], [0.27, 4, 0.2], i % 2 ? "#b01f45" : "#c7284f");
  b.box(0, 5.2, far + 0.6, 10.9, 0.5, 0.5, "#8f1837");
  const stack: [number, number, number, number, string][] = [
    [-6.9, far + 2.4, 0.42, 0.62, "#f0356a"],
    [-6.1, far + 1.5, 0.42, 0.62, "#f08a3c"],
    [-7.3, far + 3.6, 0.3, 0.5, "#f2c033"],
    [6.8, far + 1.8, 0.42, 0.62, "#2fa5d4"],
    [7.3, far + 3, 0.26, 0.4, "#35b58a"],
  ];
  for (const [x, z, r, h, c] of stack) {
    b.add("cylinder", [x, h / 2, z], [r, h, r], c);
    b.add("cylinder", [x, h + 0.01, z], [r * 0.97, 0.02, r * 0.97], "#f7f4ee");
  }
  b.add("cylinder", [-6.9, 0.93, far + 2.4], [0.3, 0.42, 0.3], "#8f74e0");
  b.add("cylinder", [-6.9, 1.15, far + 2.4], [0.29, 0.02, 0.29], "#f7f4ee");
  // Bench down one side, coats and a flask on it.
  b.box(7.3, 0.45, 1, 0.5, 0.07, 5, "#c98d55");
  for (const z of [-1, 1, 3]) b.box(7.3, 0.22, z, 0.4, 0.42, 0.08, "#8f979e");
  b.box(7.3, 0.62, 0.2, 0.5, 0.26, 0.9, "#e0a92b");
  b.box(7.32, 0.6, 1.5, 0.44, 0.22, 0.7, "#3b5f86");
  b.add("cylinder", [7.25, 0.68, 2.6], [0.075, 0.4, 0.075], "#c7284f");
  b.add("cylinder", [7.25, 0.91, 2.6], [0.06, 0.07, 0.06], "#f7f4ee");
  // Strip lights.
  for (const x of [-4, 0, 4]) for (const z of [-8, -2.5, 3]) b.box(x, 6.6, z, 0.28, 0.08, 2.2, "#ffffff", 1);
  b.box(0, 7, mid, w, 0.1, depth, "#d3d7d6");
  for (let z = far + 1; z < near; z += 2.8) b.box(0, 6.82, z, w, 0.28, 0.16, "#b7bdbc");

  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float glow; varying float vGlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGlow;")
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * .85;",
      );
  };
  const room = new Mesh(b.build(), material);
  room.receiveShadow = true;
  group.add(room);

  // Taped marks on the floor: one per position, brightened when it can be used.
  const marks: Mesh[] = [];
  for (let slot = 0; slot < COLS * MAX_ROWS; slot++) {
    const { x, z } = standing(slot);
    const t = new Builder();
    for (const e of [-1, 1]) {
      t.box(e * 0.6, 0.012, 0, 0.05, 0.01, 1.25, "#ffffff");
      t.box(0, 0.012, e * 0.6, 1.25, 0.01, 0.05, "#ffffff");
    }
    const mark = new Mesh(t.build(), new MeshStandardMaterial({ color: "#ffffff", transparent: true, roughness: 0.5 }));
    mark.position.set(x, 0, z);
    marks.push(mark);
    group.add(mark);
  }

  const sky = new HemisphereLight("#f2f7ff", "#c4ad90", 1.7);
  const sun = new DirectionalLight("#fff4e2", 2.1);
  sun.position.set(-9, 11, 6);
  sun.target.position.set(0, 0, -2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 32 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.07;
  sun.shadow.radius = 5;
  const warm = new PointLight("#ffd9a6", 14, 16);
  warm.position.set(3, 5, 3);
  group.add(sky, sun, sun.target, warm);
  return { group, marks };
}
