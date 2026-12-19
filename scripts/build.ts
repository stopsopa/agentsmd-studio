/**
 * Bundles the UI of the app (electron/ui) for the browser of the window: the only build step of TypeScript in
 * this repository. The main process (electron/main, electron/express ...) is NOT built - electron executes
 * those *.ts files directly (native type stripping of node). A browser can't do that: it knows neither tsx, nor
 * imports of css from modules, nor packages from node_modules - so the UI goes through esbuild.
 *
 * Entries -> output (loaded by electron/ui/index.html and settings.html as /dist/...):
 *   electron/ui/agents_md.entry.tsx  ->  electron/ui/dist/agents_md.entry.bundle.js + .css
 *   electron/ui/settings.entry.tsx   ->  electron/ui/dist/settings.entry.bundle.js + .css
 *   electron/ui/notfound.entry.tsx   ->  electron/ui/dist/notfound.entry.bundle.js + .css   (screen "404")
 *
 * Usage (pwd doesn't matter):
 *   node scripts/build.ts            # one build, exit code 1 when esbuild reports errors
 *   node scripts/build.ts --watch    # rebuilds on every change of a source file, until Ctrl+C
 *   xx build                         # compiles matcher too, then this
 *
 * Types are not checked here (esbuild only removes them): xx type.
 */
import path from "node:path";

import { fileURLToPath } from "node:url";

import * as esbuild from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ui = path.join(root, "electron", "ui");

const watch = process.argv.includes("--watch");

const options: esbuild.BuildOptions = {
  entryPoints: [
    path.join(ui, "agents_md.entry.tsx"),
    path.join(ui, "settings.entry.tsx"),
    path.join(ui, "notfound.entry.tsx"),
  ],
  outdir: path.join(ui, "dist"),
  entryNames: "[name].bundle",
  bundle: true,
  format: "iife",
  platform: "browser",
  // the same as "jsx": "react-jsx" of tsconfig.json: components don't have to import React only for jsx
  jsx: "automatic",
  target: "chrome140",
  // import of an svg: its content as a data url (illustration of the screen "404", NotFound.tsx)
  loader: { ".svg": "dataurl" },
  sourcemap: true,
  logLevel: "info",
  define: {
    "process.env.NODE_ENV": JSON.stringify(watch ? "development" : "production"),
  },
};

if (watch) {
  const context = await esbuild.context(options);

  await context.watch();

  console.log("build.ts: watching ...");
} else {
  await esbuild.build(options);
}
