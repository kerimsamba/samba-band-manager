// Package the production build for a double-click launch with no server.
// Use a module script so the browser waits for the root node to be parsed.
import { readFileSync, writeFileSync } from "node:fs";
import { extname } from "node:path";

const read = (path) => readFileSync("dist" + path, "utf8");
const mime = {
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
};
function embed(path) {
  const bytes = readFileSync("dist" + path);
  return `data:${mime[extname(path)]};base64,${bytes.toString("base64")}`;
}
const html = read("/index.html")
  .replace("/favicon.svg", embed("/favicon.svg"))
  .replace(
    /<link rel="stylesheet" crossorigin href="([^"]+)">/,
    (_, url) =>
      `<style>${read(url).replace(/\/assets\/[\w.-]+\.woff2/g, embed)}</style>`,
  )
  .replace(
    /<script type="module" crossorigin src="([^"]+)"><\/script>/,
    (_, url) =>
      `<script type="module">${read(url)
        .replaceAll("/favicon.svg", embed("/favicon.svg"))
        .replace(/\/art\/[\w.-]+\.(?:webp|jpg)/g, embed)
        .replace(/<\/script/gi, "<\\/script")}</script>`,
  );
if (/ (?:href|src)="\/|url\(\/assets\/|["']\/art\//.test(html)) {
  throw new Error("The Vite output still contains external assets");
}
writeFileSync("Samba Social.html", html);
