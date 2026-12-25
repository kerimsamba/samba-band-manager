// Packs the production build into one HTML file that opens with a double-click, no server needed.
import { readFileSync, writeFileSync } from "node:fs";
import { extname } from "node:path";

const OUT = "Samba Band Manager.html";
const TYPES = {
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
  ".pack": "application/octet-stream",
};
const read = (path) => readFileSync(`dist${path}`, "utf8");
const embed = (path) => {
  const type = TYPES[extname(path)];
  if (!type) throw new Error(`Don't know how to embed ${path}`);
  return `data:${type};base64,${readFileSync(`dist${decodeURI(path)}`).toString("base64")}`;
};
const ASSET = /\/assets\/[^"'`()\s]+\.(?:woff2|webp|mp3|m4a|aac|ogg|wav|flac|pack)/g;

const html = read("/index.html")
  .replace("/favicon.svg", () => embed("/favicon.svg"))
  .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/, (_, url) => `<style>${read(url).replace(ASSET, embed)}</style>`)
  // A module script, so the browser waits for the page before running it.
  .replace(
    /<script type="module" crossorigin src="([^"]+)"><\/script>/,
    (_, url) =>
      `<script type="module">${read(url)
        .replace(ASSET, embed)
        .replace(/<\/script/gi, "<\\/script")}</script>`,
  );
const left = html.match(/(?:href|src)="\/[^"]+|\/assets\/[\w.-]+/);
if (left) throw new Error(`Still points at a separate file: ${left[0]}`);
writeFileSync(OUT, html);
console.log(`${OUT}, ${(html.length / 1e6).toFixed(1)} MB`);
