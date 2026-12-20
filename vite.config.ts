import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Keep the v1 game on the original origin so browsers can still open v1 saves.
const classic = new URL("./docs/original.html", import.meta.url);
export default defineConfig({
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
