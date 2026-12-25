/** Loads the packs that art/build.py makes: a JSON header, then plain arrays, all deflated. */
import { BufferAttribute, BufferGeometry, Vector3 } from "three";

const urls = import.meta.glob<string>("../models/*.pack", { query: "?url", import: "default", eager: true });

interface PartInfo {
  n: number;
  t: number;
  lo: number[];
  size: number[];
  position: number;
  normal: number;
  color: number;
  mat: number;
  index: number;
  bones?: number;
  weights?: number;
}
export interface Skeleton {
  bones: string[];
  joints: number[][];
  along: number[];
  grip: number[];
  palm: number;
}
export type Pack = Map<string, BufferGeometry>;

async function inflate(url: string): Promise<ArrayBuffer> {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`Couldn't load ${url.slice(0, 80)}: ${answer.status}`);
  return new Response(answer.body!.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer();
}

/** Reads named packs into one set of shapes. Any of them may carry the skeleton. */
export async function loadPacks(names: string[]): Promise<{ parts: Pack; skeleton: Skeleton | null }> {
  const parts: Pack = new Map();
  let skeleton: Skeleton | null = null;
  await Promise.all(
    names.map(async (name) => {
      const url = urls[`../models/${name}.pack`];
      if (!url) throw new Error(`No model pack called ${name}. Run npm run art.`);
      const data = await inflate(url);
      const length = new DataView(data).getUint32(0, true);
      const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length)));
      const base = 4 + length;
      if (head.bones) skeleton = head as Skeleton;
      for (const [key, info] of Object.entries<PartInfo>(head.parts)) parts.set(key, unpack(data, base, info));
    }),
  );
  return { parts, skeleton };
}

function unpack(data: ArrayBuffer, base: number, info: PartInfo): BufferGeometry {
  const { n, t, lo, size } = info;
  const g = new BufferGeometry();
  const packed = new Uint16Array(data, base + info.position, n * 4);
  const position = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) position[i * 3 + k] = lo[k] + (packed[i * 4 + k] / 65535) * size[k];
  // Normals come as points on an octahedron, two bytes each.
  const folded = new Int8Array(data, base + info.normal, n * 2);
  const normal = new Int8Array(n * 4);
  const v = new Vector3();
  for (let i = 0; i < n; i++) {
    let x = folded[i * 2] / 127;
    let y = folded[i * 2 + 1] / 127;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    v.set(x, y, z).normalize();
    normal.set([Math.round(v.x * 127), Math.round(v.y * 127), Math.round(v.z * 127)], i * 4);
  }
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setAttribute("normal", new BufferAttribute(normal, 4, true));
  g.setAttribute("aColor", new BufferAttribute(new Uint8Array(data, base + info.color, n * 4).slice(), 4, true));
  g.setAttribute("aMat", new BufferAttribute(new Uint8Array(data, base + info.mat, n * 4).slice(), 4));
  if (info.bones !== undefined && info.weights !== undefined) {
    g.setAttribute("aBones", new BufferAttribute(new Uint8Array(data, base + info.bones, n * 4).slice(), 4));
    g.setAttribute("aWeights", new BufferAttribute(new Uint8Array(data, base + info.weights, n * 4).slice(), 4, true));
  }
  g.setIndex(new BufferAttribute(new Uint16Array(data, base + info.index, t * 3).slice(), 1));
  return g;
}

/** The same shape carried whole by one bone, for things people hold. */
export function carriedBy(g: BufferGeometry, bone: number): BufferGeometry {
  const n = g.getAttribute("position").count;
  const out = g.clone();
  const bones = new Uint8Array(n * 4);
  const weights = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    bones[i * 4] = bone;
    weights[i * 4] = 255;
  }
  out.setAttribute("aBones", new BufferAttribute(bones, 4));
  out.setAttribute("aWeights", new BufferAttribute(weights, 4, true));
  return out;
}
