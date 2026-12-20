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
 * Besides the bundles: files of npm packages loaded at runtime are copied to electron/ui/dist/npm (copyNpmAssets()
 * below), so the app loads nothing from the internet.
 *
 * Types are not checked here (esbuild only removes them): xx type.
 */
import fs from "node:fs";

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

/**
 * Files of npm packages the UI loads at runtime by url (too big, or made of many lazy chunks, to be a part of the
 * bundle) -> electron/ui/dist/npm/<name>/..., served by the app as /dist/npm/<name>/...
 * The app loads nothing from the internet: before this, monaco and the libraries of the markdown preview came
 * from a cdn. The packages are devDependencies: only these copies are packaged with the app.
 *
 *   monaco-editor        min/vs                          editor of diffs (composite-monaco-diff, agents_md.entry.tsx)
 *   mermaid              esm build + its chunks          diagrams in the markdown preview, loaded with the first one
 *   katex                katex.mjs, css, fonts           math in the markdown preview
 *   github-markdown-css  one css                         look of the markdown preview
 *   highlight.js         two css                         colours of code blocks (the library itself is bundled)
 * (who loads them: electron/ui/bridge/MarkdownBridge.ts)
 *
 * Copied again only when the version of the package changed (file .version next to the copy).
 */
const NPM_ASSETS: { name: string; files: { from: string; to?: string }[] }[] = [
  { name: "monaco-editor", files: [{ from: "min/vs", to: "vs" }] },
  {
    name: "mermaid",
    files: [
      { from: "dist/mermaid.esm.min.mjs", to: "mermaid.esm.min.mjs" },
      { from: "dist/chunks/mermaid.esm.min", to: "chunks/mermaid.esm.min" },
    ],
  },
  {
    name: "katex",
    files: [
      { from: "dist/katex.mjs", to: "katex.mjs" },
      { from: "dist/katex.min.css", to: "katex.min.css" },
      { from: "dist/fonts", to: "fonts" },
    ],
  },
  { name: "github-markdown-css", files: [{ from: "github-markdown.css" }] },
  {
    name: "highlight.js",
    files: [
      { from: "styles/github.min.css", to: "github.min.css" },
      { from: "styles/github-dark.min.css", to: "github-dark.min.css" },
    ],
  },
];

function copyNpmAssets() {
  for (const { name, files } of NPM_ASSETS) {
    const source = path.join(root, "node_modules", name);

    const target = path.join(ui, "dist", "npm", name);

    const versionFile = path.join(target, ".version");

    const version: string = JSON.parse(fs.readFileSync(path.join(source, "package.json"), "utf8")).version;

    if (fs.existsSync(versionFile) && fs.readFileSync(versionFile, "utf8") === version) {
      continue;
    }

    fs.rmSync(target, { recursive: true, force: true });

    for (const { from, to } of files) {
      fs.cpSync(path.join(source, from), path.join(target, to ?? from), {
        recursive: true,
        // source maps: megabytes nobody reads
        filter: (file) => !file.endsWith(".map"),
      });
    }

    fs.writeFileSync(versionFile, version);

    console.log(`build.ts: copied ${name}@${version} -> electron/ui/dist/npm/${name}`);
  }
}

copyNpmAssets();

if (watch) {
  const context = await esbuild.context(options);

  await context.watch();

  console.log("build.ts: watching ...");
} else {
  await esbuild.build(options);
}
