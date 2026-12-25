/** Writes the stand-in loops as WAV files so they can be measured or auditioned. */
import { mkdirSync, writeFileSync } from "node:fs";
import { RATE, renderLoop } from "../src/audio/synth.ts";
const dir = process.argv[2] ?? "test-results/loops";
mkdirSync(dir, { recursive: true });
for (const level of process.argv[3] ? [Number(process.argv[3])] : [1, 2, 3, 4, 5, 6]) {
  const t = performance.now();
  const { left, right, bpm } = renderLoop(level);
  const ms = performance.now() - t;
  const data = Buffer.alloc(44 + left.length * 4);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + left.length * 4, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(left.length * 4, 40);
  for (let i = 0; i < left.length; i++) {
    data.writeInt16LE(Math.round(left[i] * 32767), 44 + i * 4);
    data.writeInt16LE(Math.round(right[i] * 32767), 46 + i * 4);
  }
  writeFileSync(`${dir}/level-${level}.wav`, data);
  console.log(`level ${level}: ${bpm} bpm, ${(left.length / RATE).toFixed(2)} s, rendered in ${ms.toFixed(0)} ms`);
}
