import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { createReadStream, copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin, ViteDevServer } from "vite";

const pyodideFiles = [
  "pyodide.asm.js",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
];

function pyodideAssets(): Plugin {
  let projectRoot = process.cwd();
  let outputDirectory = resolve(projectRoot, "dist");
  const packageDirectory = resolve(projectRoot, "node_modules", "pyodide");

  const serveAssets = (server: ViteDevServer) => {
    server.middlewares.use("/pyodide", (request, response, next) => {
      const fileName = request.url?.slice(1).split("?")[0];
      if (!fileName || !pyodideFiles.includes(fileName)) {
        next();
        return;
      }

      const contentTypes: Record<string, string> = {
        "pyodide.asm.js": "text/javascript",
        "pyodide.asm.wasm": "application/wasm",
        "python_stdlib.zip": "application/zip",
        "pyodide-lock.json": "application/json",
      };
      response.setHeader("Content-Type", contentTypes[fileName]);
      createReadStream(resolve(packageDirectory, fileName)).pipe(response);
    });
  };

  return {
    name: "pyodide-static-assets",
    configResolved(config) {
      projectRoot = config.root;
      outputDirectory = resolve(projectRoot, config.build.outDir, "pyodide");
    },
    configureServer: serveAssets,
    closeBundle() {
      mkdirSync(outputDirectory, { recursive: true });
      for (const fileName of pyodideFiles) {
        copyFileSync(resolve(packageDirectory, fileName), resolve(outputDirectory, fileName));
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), pyodideAssets()],
  build: {
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  worker: {
    format: "es",
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
