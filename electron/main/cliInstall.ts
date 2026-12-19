/**
 * Installing the command line tool: makes the script shipped with the app (../cli/agentsmd) available in every
 * terminal as "agentsmd", the same idea as "Install 'code' command in PATH" of VS Code. Used by the tab
 * "Advanced" of the screen Settings (../ui/CliInstall.tsx, endpoints /app/cli of ./server.ts).
 *
 * Where: next to the settings file of the app, in the same directory -
 *
 *   ~/.config/agentsmd-studio/agentsmd  ->  /Applications/AgentsMD Studio.app/Contents/Resources/app/electron/cli/agentsmd
 *
 * Why there (it used to be /usr/local/bin, then ~/.local/bin): everything the app puts on the machine lives in
 * one directory which is always writable - no sudo, no guessing which of two places was used.
 *
 * A symlink, not a copy: it points into the installed app, so after an update of the app the command is the new
 * version too ("agentsmd --version" compares the two).
 *
 * That directory is in PATH of nobody, so one line has to be added to the startup file of the shell. The app
 * doesn't edit files of the user: it tells the line and whether it is already there (rc files are searched for
 * the directory - PATH of the app itself says nothing, an app started from Finder doesn't have PATH of a shell).
 *
 *   const dir = path.dirname(envFilePath());            // ~/.config/agentsmd-studio
 *
 *   cliStatus(dir)
 *   // {
 *   //   link: "/Users/me/.config/agentsmd-studio/agentsmd",
 *   //   target: "/Applications/AgentsMD Studio.app/Contents/Resources/app/electron/cli/agentsmd",
 *   //   installed: false,          // true: the link exists and points to target
 *   //   points_to: null,           // where the link points now (another copy of the app?), null: no link
 *   //   line: 'export PATH="$HOME/.config/agentsmd-studio:$PATH"',
 *   //   shells: [
 *   //     { shell: "zsh", file: "/Users/me/.zshrc", found: false },
 *   //     { shell: "bash", file: "/Users/me/.bash_profile", found: true },
 *   //   ],
 *   //   old_links: ["/Users/me/.local/bin/agentsmd"],   // links of older versions of the app, to be removed
 *   // }
 *
 *   installCli(dir)                // creates / replaces the link, returns the same shape. Throws when it can't
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { fileURLToPath } from "node:url";

export const CLI_NAME = "agentsmd";

export type CliShell = {
  shell: "zsh" | "bash";
  // startup file the line belongs to
  file: string;
  // does the file mention the directory of the link already
  found: boolean;
};

export type CliStatus = {
  link: string;
  target: string;
  installed: boolean;
  points_to: string | null;
  // line for the startup file of the shell, the same for zsh and bash
  line: string;
  shells: CliShell[];
  old_links: string[];
};

const target = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "cli", CLI_NAME);

// /Users/me/.config/x -> $HOME/.config/x (the line then works on every machine of the user), others unchanged
function withHome(dir: string, home: string): string {
  if (dir === home || dir.startsWith(`${home}/`)) {
    return `$HOME${dir.slice(home.length)}`;
  }

  return dir;
}

function mentions(file: string, needles: string[]): boolean {
  let text: string;

  try {
    text = fs.readFileSync(file, "utf8");
  } catch (e) {
    return false;
  }

  return needles.some((needle) => text.includes(needle));
}

// where the link points, null when there is no link (or it is not a link)
function readLink(link: string): string | null {
  try {
    return fs.readlinkSync(link);
  } catch (e) {
    return null;
  }
}

/**
 * home: only for tests, the real home directory otherwise.
 * bash: Terminal of macOS starts login shells, bash reads ~/.bash_profile then (~/.bashrc only when that file
 * loads it) - the line is looked for in both, ~/.bash_profile is the one suggested.
 */
export function cliStatus(dir: string, home: string = os.homedir()): CliStatus {
  const link = path.join(dir, CLI_NAME);

  const pointsTo = readLink(link);

  const short = withHome(dir, home);

  // the directory written any of the usual ways
  const needles = [dir, short, short.replace("$HOME", "${HOME}"), short.replace("$HOME", "~")];

  const places = [path.join("/usr/local/bin", CLI_NAME), path.join(home, ".local", "bin", CLI_NAME)];

  return {
    link,
    target,
    installed: pointsTo === target,
    points_to: pointsTo,
    line: `export PATH="${short}:$PATH"`,
    shells: [
      { shell: "zsh", file: path.join(home, ".zshrc"), found: mentions(path.join(home, ".zshrc"), needles) },
      {
        shell: "bash",
        file: path.join(home, ".bash_profile"),
        found: mentions(path.join(home, ".bash_profile"), needles) || mentions(path.join(home, ".bashrc"), needles),
      },
    ],
    old_links: places.filter((place) => readLink(place) !== null),
  };
}

export function installCli(dir: string, home: string = os.homedir()): CliStatus {
  const link = path.join(dir, CLI_NAME);

  try {
    fs.mkdirSync(dir, { recursive: true });

    // old link (of a previous location of the app) is replaced. unlink, not rm: the old link may be dangling
    // (the app was moved), which rm with "force" takes for "nothing there" and leaves in place
    if (readLink(link) !== null || fs.existsSync(link)) {
      fs.unlinkSync(link);
    }

    fs.symlinkSync(target, link);
  } catch (e) {
    throw new Error(`cliInstall.ts error: can't create the link >${link}<: ${(e as Error).message}`);
  }

  return cliStatus(dir, home);
}
