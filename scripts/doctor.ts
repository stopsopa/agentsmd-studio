/**
 * Is this machine ready for development of AgentsMD Studio? Checks everything "xx dev" / "xx test" / "xx dist"
 * need and prints one line per check, so a broken setup is found here and not as a strange error of a build.
 *
 * Usage (pwd doesn't matter):
 *   node scripts/doctor.ts      # exit code 0: all good, 1: at least one [ERROR]
 *   xx doctor
 *
 * Checks:
 *   1. .nvmrc and .tool-versions exist and name the same version of node, the running node is that version
 *   2. pnpm, cargo, rustc are installed, rust target aarch64-apple-darwin is there (the only one we release)
 *   3. node_modules with the binary of electron (xx install)
 *   4. matcher binary (xx compile) and bundle of the UI (xx build) - only warnings: xx dev builds both
 *   5. settings of the dev instance (var/dev.env) - only a note: the app asks for them on the first start
 */
import fs from "node:fs";
import path from "node:path";

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let errors = 0;

function ok(message: string) {
  console.log(`[  OK   ] ${message}`);
}

function warn(message: string) {
  console.log(`[ WARN  ] ${message}`);
}

function error(message: string) {
  errors += 1;

  console.log(`[ ERROR ] ${message}`);
}

// trimmed content of a file of the repository, undefined when it doesn't exist
function read(file: string): string | undefined {
  try {
    return fs.readFileSync(path.join(root, file), "utf8").trim();
  } catch (e) {
    return undefined;
  }
}

// first line of stdout of a command, undefined when it can't be executed or fails
function run(command: string, args: string[]): string | undefined {
  const result = spawnSync(command, args, { encoding: "utf8" });

  if (result.error || result.status !== 0) {
    return undefined;
  }

  return result.stdout.trim();
}

// 1. node
const nvmrc = read(".nvmrc")?.replace(/^v/, "");

const toolVersions = read(".tool-versions")
  ?.split("\n")
  .map((line) => line.trim().split(/\s+/))
  .find(([name]) => name === "nodejs")?.[1]
  ?.replace(/^v/, "");

const running = process.versions.node;

if (nvmrc === undefined) {
  error(".nvmrc doesn't exist");
}

if (toolVersions === undefined) {
  error(".tool-versions doesn't exist or has no line 'nodejs <version>'");
}

if (nvmrc !== undefined && toolVersions !== undefined) {
  if (nvmrc === toolVersions) {
    ok(`.nvmrc and .tool-versions agree: node ${nvmrc}`);

    if (running === nvmrc) {
      ok(`running node ${running}`);
    } else {
      error(`running node is ${running}, .nvmrc / .tool-versions want ${nvmrc}`);
    }
  } else {
    error(`.nvmrc (${nvmrc}) and .tool-versions (${toolVersions}) name different versions of node`);
  }
}

// 2. tools
for (const [command, args, hint] of [
  ["pnpm", ["--version"], "https://pnpm.io/installation"],
  ["cargo", ["--version"], "https://rustup.rs"],
  ["rustc", ["--version"], "https://rustup.rs"],
] as const) {
  const version = run(command, [...args]);

  if (version === undefined) {
    error(`${command} not found in PATH, install: ${hint}`);
  } else {
    ok(`${command}: ${version}`);
  }
}

const host = run("rustc", ["-vV"])
  ?.split("\n")
  .find((line) => line.startsWith("host:"))
  ?.replace("host:", "")
  .trim();

if (host === "aarch64-apple-darwin") {
  ok(`rust host target: ${host}`);
} else {
  const installed = run("rustup", ["target", "list", "--installed"]) ?? "";

  if (installed.split("\n").includes("aarch64-apple-darwin")) {
    ok("rust target aarch64-apple-darwin is installed");
  } else {
    error(`rust target aarch64-apple-darwin is missing (host: ${host}): rustup target add aarch64-apple-darwin`);
  }
}

// 3. node_modules
if (fs.existsSync(path.join(root, "node_modules", "electron", "dist"))) {
  ok(`electron ${read("node_modules/electron/dist/version") ?? ""} is installed`);
} else {
  error("node_modules/electron/dist doesn't exist: xx install");
}

// 4. what xx dev builds
if (fs.existsSync(path.join(root, "electron", "matcher", "target", "release", "matcher"))) {
  ok("matcher binary is compiled");
} else {
  warn("matcher binary is not compiled yet: xx compile (xx dev does it)");
}

if (fs.existsSync(path.join(root, "electron", "ui", "dist", "agents_md.entry.bundle.js"))) {
  ok("bundle of the UI is built");
} else {
  warn("bundle of the UI is not built yet: xx build (xx dev does it)");
}

// 5. settings of the dev instance
if (fs.existsSync(path.join(root, "var", "dev.env"))) {
  ok("settings of the dev instance: var/dev.env");
} else {
  warn("var/dev.env doesn't exist: the first 'xx dev' opens the Setup screen and writes it");
}

if (errors > 0) {
  console.log(`\ndoctor.ts error: ${errors} problem(s) found`);

  process.exit(1);
}

console.log("\nall good");
