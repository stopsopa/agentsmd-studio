/**
 * Env vars of the tool (AGENTS_MD_*, docs/CONTEXT.md "Env vars") for the app: where they come from, are they good,
 * and saving them.
 *
 * Why: express (../express), the matcher binary and the shell scripts (../cli/matcher.sh, ../matcher/request.sh)
 * are all configured with the same AGENTS_MD_* env vars - that part is untouched. But an app started from Finder /
 * Dock doesn't see variables of ~/.zshrc, and macOS has no good place for env vars of GUI apps. So the app owns
 * one file and writes it itself (screen Setup / Settings, ../ui/Settings.tsx):
 *
 *   ~/.config/agentsmd-studio/.env          (another file: env var AGENTSMD_STUDIO_ENV_FILE - xx dev, tests)
 *
 * Nothing here imports "electron": works (and is tested) with plain node.
 *
 *   const state = loadEnv();           // file -> process.env, called on start and after every save
 *   state.problems                     // [] = express can be mounted
 *   state.vars                         // per variable: value, source ("file" | "environment" | "default" | "missing")
 *
 *   const saved = saveEnv({ AGENTS_MD_WORKDIR: "/Users/me/Workspace", AGENTS_MD_STORAGE: "/abs/storage" });
 *   saved.problems.length === 0        // the file was written, process.env has the new values
 *   saved.problems.length > 0          // NOTHING was written, process.env is as before
 *
 * Save also prepares a storage which is an empty directory: config.json, snippets/, projects/, reports/ and
 * scripts/ are created in it, reported in "created"
 * (./storageInit.ts). Only save does it, loadEnv() reports them missing.
 *
 * Where a value comes from, first which defines it wins:
 *   1. environment the process was started with (xx dev, tests, app started from a terminal). Shown read only in
 *      the form: saving the file wouldn't change it
 *   2. the env file
 *   3. default - only AGENTS_MD_MATCHER_*: nobody has to invent a path of a socket. Defaults are written to the
 *      file on save too, so the shell scripts (they read only the file) see complete configuration
 *
 * Paths of socket / lock / log may be relative (the defaults are: var/matcher/matcher.sock ...): relative to the
 * directory of the env file. The file and the form keep them as typed ("value"), process.env gets the absolute
 * path ("resolved") - so express and the matcher process never have to know what they are relative to.
 *
 * The result always lands in process.env: everybody else keeps reading process.env.AGENTS_MD_* as before.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseEnv } from "node:util";

import { agentsMdEnvProblems } from "../express/lib/envCheck.ts";

import { initStorage } from "./storageInit.ts";

export type EnvSource = "environment" | "file" | "default" | "missing";

export type EnvVarKind = "directory" | "file" | "number" | "boolean";

// tab of the screen Settings the variable is shown in (../ui/Settings.tsx)
export type EnvVarGroup = "general" | "advanced";

export type EnvVarSpec = {
  name: string;
  label: string;
  description: string;
  kind: EnvVarKind;
  group: EnvVarGroup;
  // undefined: the user has to give it
  default?: string;
};

export type EnvVarState = EnvVarSpec & {
  // as it is in the env file / in the form
  value: string;
  // what the app really uses (process.env): for kind "file" the absolute path, otherwise the same as value
  resolved: string;
  source: EnvSource;
};

export type EnvState = {
  // absolute path of the env file
  file: string;
  fileExists: boolean;
  vars: EnvVarState[];
  problems: string[];
  // only from saveEnv(): what was made in the storage because it was missing (./storageInit.ts), absolute paths
  created?: string[];
};

// longest path of a unix socket the system accepts (macOS: sun_path is 104 bytes with the ending zero)
const SOCKET_PATH_MAX = 103;

export const ENV_VARS: EnvVarSpec[] = [
  {
    name: "AGENTS_MD_WORKDIR",
    label: "Workdir",
    description:
      "Absolute path of the directory where your projects (git repositories) live, e.g. /Users/me/Workspace. Directories of projects are stored relative to it.",
    kind: "directory",
    group: "general",
  },
  {
    name: "AGENTS_MD_STORAGE",
    label: "Storage",
    description:
      "Data directory of the tool (usually a git repository of its own): an existing directory, may be empty - Save creates what is missing in it: config.json, snippets/, projects/, reports/ and scripts/. Absolute, or relative to Workdir.",
    kind: "directory",
    group: "general",
  },
  {
    name: "AGENTS_MD_MATCHER_SOCKET",
    label: "Matcher socket",
    description:
      "Path of the unix socket of the matcher process. Relative: from the directory of the settings file. The resolved path has to be shorter than 100 characters (limit of the system).",
    kind: "file",
    group: "general",
    default: "var/matcher/matcher.sock",
  },
  {
    name: "AGENTS_MD_MATCHER_LOCK",
    label: "Matcher lock file",
    description: "Path of the lock file of the matcher process. Relative: from the directory of the settings file.",
    kind: "file",
    group: "general",
    default: "var/matcher/matcher.lock",
  },
  {
    name: "AGENTS_MD_MATCHER_LOG",
    label: "Matcher log file",
    description:
      "Path of the log of the matcher process (start / stop, invalid snippets, watcher). Relative: from the directory of the settings file.",
    kind: "file",
    group: "general",
    default: "var/matcher/matcher.log",
  },
  {
    name: "AGENTS_MD_MATCHER_KEEP_ALIVE_SEC",
    label: "Matcher keep alive (seconds)",
    description: "How many seconds the matcher process lives after the last request. The next request starts it again.",
    kind: "number",
    group: "general",
    default: "30",
  },
  {
    // only for the app (main.ts "window-all-closed"): express, matcher and the shell scripts don't read it
    name: "AGENTS_MD_APP_QUIT_ON_CLOSE",
    label: "Quit the app when its window is closed",
    description:
      "Checked: closing the window ends the app (and stops the matcher process). Not checked: the usual behaviour of macOS - the app stays in the Dock, a click on its icon opens the window again.",
    kind: "boolean",
    group: "advanced",
    default: "true",
  },
];

// is closing of the window the end of the app (AGENTS_MD_APP_QUIT_ON_CLOSE, see ENV_VARS): asked by main.ts
export function quitOnClose(): boolean {
  return process.env.AGENTS_MD_APP_QUIT_ON_CLOSE !== "false";
}

// trimmed value, undefined when not set or empty
function clean(value: string | undefined): string | undefined {
  const trimmed = (value ?? "").trim();

  return trimmed === "" ? undefined : trimmed;
}

/**
 * AGENTS_MD_* the process was started with, remembered before anything of this module touches process.env -
 * later process.env holds also values of the file, and the two couldn't be told apart.
 */
const initial: Record<string, string> = {};

for (const { name } of ENV_VARS) {
  const value = clean(process.env[name]);

  if (value !== undefined) {
    initial[name] = value;
  }
}

export function envFilePath(): string {
  const custom = clean(process.env.AGENTSMD_STUDIO_ENV_FILE);

  if (custom !== undefined) {
    return path.resolve(custom);
  }

  return path.join(os.homedir(), ".config", "agentsmd-studio", ".env");
}

// AGENTS_MD_* of the env file, {} when there is no file
function readFile(file: string): Record<string, string> {
  let text: string;

  try {
    text = fs.readFileSync(file, "utf8");
  } catch (e) {
    return {};
  }

  const parsed = parseEnv(text);

  const values: Record<string, string> = {};

  for (const { name } of ENV_VARS) {
    const value = clean(parsed[name]);

    if (value !== undefined) {
      values[name] = value;
    }
  }

  return values;
}

/**
 * What the app uses for a value ("resolved", it goes to process.env): AGENTS_MD_STORAGE may be relative - then it
 * is relative to AGENTS_MD_WORKDIR. Paths of kind "file" (socket, lock, log of matcher) may be relative - then they
 * are relative to the directory of the env file (~/.config/agentsmd-studio), a place which exists, can be written
 * and is the same for the app and for the shell scripts (cli/matcher.sh resolves them the same way). Never to the
 * directory of the app: nothing may be written into an installed bundle.
 */
function resolvePath(spec: EnvVarSpec, value: string, workdir: string): string {
  // AGENTS_MD_STORAGE may be relative to AGENTS_MD_WORKDIR ("../agents_md", "me/agents_md"). Workdir itself not
  // absolute: left as it is, it is reported as a problem of the workdir (express/lib/envCheck.ts)
  if (spec.name === "AGENTS_MD_STORAGE" && value !== "" && !path.isAbsolute(value) && path.isAbsolute(workdir)) {
    return path.resolve(workdir, value);
  }

  if (spec.kind !== "file" || value === "") {
    return value;
  }

  return path.resolve(path.dirname(envFilePath()), value);
}

// environment > given values (file / form) > default
function resolve(values: Record<string, string>): EnvVarState[] {
  const rows = ENV_VARS.map((spec) => picked(spec, values));

  const workdir = rows.find(({ name }) => name === "AGENTS_MD_WORKDIR")?.value ?? "";

  return rows.map((row) => ({ ...row, resolved: resolvePath(row, row.value, workdir) }));
}

function picked(spec: EnvVarSpec, values: Record<string, string>): Omit<EnvVarState, "resolved"> {
  if (initial[spec.name] !== undefined) {
    return { ...spec, value: initial[spec.name], source: "environment" };
  }

  if (values[spec.name] !== undefined) {
    return { ...spec, value: values[spec.name], source: "file" };
  }

  if (spec.default !== undefined) {
    return { ...spec, value: spec.default, source: "default" };
  }

  return { ...spec, value: "", source: "missing" };
}

// resolved values -> process.env (a variable without a value is removed from it)
function apply(vars: EnvVarState[]) {
  for (const { name, resolved } of vars) {
    if (resolved === "") {
      delete process.env[name];
    } else {
      process.env[name] = resolved;
    }
  }
}

/**
 * Problems of the values which are in process.env right now: the ones express would refuse (lib/envCheck.ts) +
 * what only the app checks - directories of socket / lock / log are created, the resolved path of the socket
 * has to fit the limit of the system.
 */
function problemsOf(vars: EnvVarState[]): string[] {
  const problems = agentsMdEnvProblems("");

  for (const { name, kind, value, resolved } of vars) {
    if (kind === "boolean" && value !== "true" && value !== "false") {
      problems.push(`env var ${name}=>${value}< should be >true< or >false<`);
    }

    if (kind !== "file" || value === "") {
      continue;
    }

    const dir = path.dirname(resolved);

    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch (e) {
      problems.push(`env var ${name}=>${value}<: directory >${dir}< can't be created: ${(e as Error).message}`);
    }

    if (name === "AGENTS_MD_MATCHER_SOCKET" && Buffer.byteLength(resolved) > SOCKET_PATH_MAX) {
      problems.push(
        `env var ${name}=>${value}< (resolved: >${resolved}<) is ${Buffer.byteLength(resolved)} characters long, the system allows ${SOCKET_PATH_MAX} for a unix socket`
      );
    }
  }

  return problems;
}

// reads the env file, fills process.env, tells what is wrong
export function loadEnv(): EnvState {
  const file = envFilePath();

  const vars = resolve(readFile(file));

  apply(vars);

  return { file, fileExists: fs.existsSync(file), vars, problems: problemsOf(vars) };
}

// value of a line of the env file: in double quotes, the way node (util.parseEnv) and bash read the same thing
function quote(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/**
 * Text of the env file with the values: lines of AGENTS_MD_* variables are replaced in place, missing ones are
 * added at the end, every other line (comments, variables of somebody else) stays as it is.
 */
export function mergeEnvFile(text: string, values: Record<string, string>): string {
  const left = { ...values };

  const lines = text === "" ? [] : text.replace(/\n$/, "").split("\n");

  const merged = lines.map((line) => {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);

    if (match && left[match[1]] !== undefined) {
      const name = match[1];

      const value = left[name];

      delete left[name];

      return `${name}=${quote(value)}`;
    }

    return line;
  });

  if (merged.length === 0) {
    merged.push(
      "# Settings of AgentsMD Studio. Written by the app (screen Settings), read by the app and by its shell scripts.",
      ""
    );
  }

  for (const { name } of ENV_VARS) {
    if (left[name] !== undefined) {
      merged.push(`${name}=${quote(left[name])}`);
    }
  }

  return `${merged.join("\n")}\n`;
}

/**
 * Values of the form -> validated -> env file. With any problem nothing is written and process.env is restored.
 * Variables which came from the environment of the process are not taken from the form (see the top).
 */
export function saveEnv(input: Record<string, unknown>): EnvState {
  const file = envFilePath();

  const values: Record<string, string> = {};

  for (const { name } of ENV_VARS) {
    const value = clean(typeof input[name] === "string" ? (input[name] as string) : undefined);

    if (value !== undefined) {
      values[name] = value;
    }
  }

  const vars = resolve(values);

  apply(vars);

  // a new (empty) directory given as the storage: its layout is made instead of reported missing
  const created = initStorage(process.env.AGENTS_MD_STORAGE ?? "");

  if (created.length > 0) {
    console.log(`storage prepared, created:\n  ${created.join("\n  ")}`);
  }

  const problems = problemsOf(vars);

  if (problems.length > 0) {
    // back to what the file says
    loadEnv();

    return { file, fileExists: fs.existsSync(file), vars, problems, created };
  }

  // everything which is not forced by the environment goes to the file, defaults too
  const toWrite: Record<string, string> = {};

  for (const { name, value, source } of vars) {
    if (source !== "environment" && value !== "") {
      toWrite[name] = value;
    }
  }

  let text = "";

  try {
    text = fs.readFileSync(file, "utf8");
  } catch (e) {}

  fs.mkdirSync(path.dirname(file), { recursive: true });

  // temporary file + rename: never a half written file
  const tmp = `${file}.tmp`;

  fs.writeFileSync(tmp, mergeEnvFile(text, toWrite), { mode: 0o600 });

  fs.renameSync(tmp, file);

  const state = loadEnv();

  return { ...state, created };
}
