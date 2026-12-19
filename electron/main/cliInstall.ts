/**
 * Menu "Install command line tool": makes the script shipped with the app (../cli/agentsmd) available in every
 * terminal as "agentsmd", the same idea as "Install 'code' command in PATH" of VS Code.
 *
 * A symlink, not a copy: it points into the installed app, so after an update of the app the command is the new
 * version too.
 *
 *   const result = installCli();
 *   // { link: "/usr/local/bin/agentsmd", target: "/Applications/.../cli/agentsmd", inPath: true }
 *
 * Where: first directory of the list which can be written:
 *   1. /usr/local/bin   - in PATH of every shell, but on some machines owned by root
 *   2. ~/.local/bin     - always possible (created when missing), might not be in PATH: inPath says so
 *
 * Throws when none of them worked (message has the reason of each).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { fileURLToPath } from "node:url";

export const CLI_NAME = "agentsmd";

export type CliInstall = {
  link: string;
  target: string;
  // is the directory of the link in PATH of the user (of the app, to be precise - good enough for a hint)
  inPath: boolean;
};

const target = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "cli", CLI_NAME);

export function installCli(): CliInstall {
  const dirs = ["/usr/local/bin", path.join(os.homedir(), ".local", "bin")];

  const errors: string[] = [];

  for (const dir of dirs) {
    const link = path.join(dir, CLI_NAME);

    try {
      fs.mkdirSync(dir, { recursive: true });

      // old link (of a previous location of the app) is replaced
      fs.rmSync(link, { force: true });

      fs.symlinkSync(target, link);

      const inPath = (process.env.PATH ?? "").split(":").includes(dir) || dir === "/usr/local/bin";

      return { link, target, inPath };
    } catch (e) {
      errors.push(`${link}: ${(e as Error).message}`);
    }
  }

  throw new Error(`cliInstall.ts error: can't create the link:\n${errors.join("\n")}`);
}
