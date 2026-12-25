import { existsSync, readdirSync, readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Keep the v1 game on the original origin so browsers can still open v1 saves.
const classic = new URL("./docs/original.html", import.meta.url);
// Vite bundles files whether or not git ignores them, so stop a Vercel build made on this computer from publishing these.
const local = new URL("./src/music/local/", import.meta.url);
if (process.env.VERCEL && existsSync(local) && readdirSync(local).some((f) => !f.startsWith("."))) {
  throw new Error("src/music/local holds recordings that aren't cleared for publishing. Build from a clean checkout instead.");
}

export default defineConfig({
  assetsInclude: ["**/*.pack"],
  plugins: [
    react(),
    {
      name: "classic-edition",
      configureServer(server) {
        server.middlewares.use("/classic/", (_req, res) => {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(readFileSync(classic));
        });
      },
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "classic/index.html",
          source: readFileSync(classic),
        });
      },
    },
  ],
});
