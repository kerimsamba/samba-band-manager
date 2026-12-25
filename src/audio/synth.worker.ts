import { renderLoop } from "./synth";
onmessage = (e: MessageEvent<number>) => {
  const loop = renderLoop(e.data);
  postMessage({ level: e.data, loop }, { transfer: [loop.left.buffer, loop.right.buffer] });
};
