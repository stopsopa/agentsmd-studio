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
 * tells the code which adds it (once) and whether the line is already there (rc files are searched for the
 * directory - PATH of the app itself says nothing, an app started from Finder doesn't have PATH of a shell).
 * It touches a startup file only when the user presses "run" of that shell: cliShellRun() executes exactly the
 * code which is shown, nothing else.
 *
 *   await cliShellRun(dir, "zsh")
 *   // { code: 0, output: "added to ~/.zshrc\n", status: { ...CliStatus, shells: [{ shell: "zsh", found: true ... }] } }
 *
 *   const dir = path.dirname(envFilePath());            // ~/.config/agentsmd-studio
 *
 *   cliStatus(dir)
 *   // {
 *   //   link: "/Users/me/.config/agentsmd-studio/agentsmd",
 *   //   target: "/Applications/AgentsMD Studio.app/Contents/Resources/app/electron/cli/agentsmd",
 *   //   installed: false,          // true: the link exists and points to target
 *   //   points_to: null,           // where the link points now (another copy of the app?), null: no link
 *   //   line: 'export PATH="${HOME}/.config/agentsmd-studio:${PATH}"',
 *   //   shells: [
 *   //     { shell: "zsh", file: "/Users/me/.zshrc", found: false, code: "if grep -qF ..." },
 *   //     { shell: "bash", file: "/Users/me/.bash_profile", found: true, code: "if grep -qF ..." },
 *   //   ],
 *   //   link_code: 'mkdir -p ~/.config/agentsmd-studio\n\nln -sf "/Applications/..." ~/.config/agentsmd-studio/agentsmd\n',
 *   //   old_links: ["/Users/me/.local/bin/agentsmd"],   // links of older versions of the app, to be removed
 *   // }
 *
 *   installCli(dir)                // creates / replaces the link, returns the same shape. Throws when it can't
 *
 * "Check live version": what a new terminal of the user would get for "agentsmd --version" - the command is run
 * through the login shell of the user (interactive, so its startup files are read and PATH is the real one),
 * not by the path of the link. So it also tells that the PATH line is missing ("command not found"), or that
 * another, older agentsmd wins in PATH.
 *
 *   await cliLiveVersion()
 *   // { command: "/bin/zsh -lic 'agentsmd --version'", code: 0, output: "agentsmd 0.4.0\n  script: ..." }
 *   // { command: "...", code: 127, output: "zsh:1: command not found: agentsmd" }
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { execFile } from "node:child_process";

import { fileURLToPath } from "node:url";

export const CLI_NAME = "agentsmd";

export type CliShell = {
  shell: "zsh" | "bash";
  // startup file the line belongs to
  file: string;
  // does the file mention the directory of the link already
  found: boolean;
  // script to paste into a terminal: appends the line (under MARKER) to the file, only when it is not there yet
  code: string;
};

export type CliStatus = {
  link: string;
  target: string;
  installed: boolean;
  points_to: string | null;
  // line for the startup file of the shell, the same for zsh and bash
  line: string;
  shells: CliShell[];
  // commands doing by hand what installCli() does: shows what is linked where (../ui/CliInstall.tsx)
  link_code: string;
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

// comment above the line in the startup file: who added it, and what the script looks for before adding it again
export const MARKER = "# agentsmd-studio - https://github.com/stopsopa/agentsmd-studio";

/**
 * Script for a terminal which adds the line to the startup file, once (run again: "already in ..., nothing added"):
 *
 *   if grep -qF '# agentsmd-studio - https://github.com/stopsopa/agentsmd-studio' ~/.zshrc 2> /dev/null; then
 *     echo "already in ~/.zshrc, nothing added"
 *   else
 *     cat <<'EEE' >> ~/.zshrc
 *
 *   # agentsmd-studio - https://github.com/stopsopa/agentsmd-studio
 *   export PATH="${HOME}/.config/agentsmd-studio:${PATH}"
 *   EEE
 *     echo "added to ~/.zshrc"
 *   fi
 *
 * The file is written as ~/... when it is in the home directory (not quoted, the shell has to expand ~).
 */
function appendCode(file: string, line: string, home: string): string {
  const inHome = file.startsWith(`${home}/`);

  const shown = inHome ? `~${file.slice(home.length)}` : file;

  const arg = inHome ? shown : `"${file}"`;

  return [
    `if grep -qF '${MARKER}' ${arg} 2> /dev/null; then`,
    `  echo "already in ${shown}, nothing added"`,
    `else`,
    `  cat <<'EEE' >> ${arg}`,
    ``,
    MARKER,
    line,
    `EEE`,
    `  echo "added to ${shown}"`,
    `fi`,
    ``,
  ].join("\n");
}

// path as an argument of a shell command: ~/... (not quoted, the shell expands ~) in the home directory, otherwise
// in double quotes. Part after ~/ is quoted when it has a space
function shellPath(file: string, home: string): string {
  if (file.startsWith(`${home}/`)) {
    const rest = file.slice(home.length + 1);

    return /^[A-Za-z0-9._\/-]+$/.test(rest) ? `~/${rest}` : `~/"${rest}"`;
  }

  return `"${file}"`;
}

/**
 *   mkdir -p ~/.config/agentsmd-studio
 *
 *   ln -sf \
 *     "/Applications/AgentsMD Studio.app/Contents/Resources/app/electron/cli/agentsmd" \
 *     ~/.config/agentsmd-studio/agentsmd
 *
 * One path per line: both are long, in one line the editor would break them in a random place.
 */
function linkCode(dir: string, link: string, home: string): string {
  return `mkdir -p ${shellPath(dir, home)}\n\nln -sf \\\n  "${target}" \\\n  ${shellPath(link, home)}\n`;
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
  const needles = [dir, short, short.replace("$HOME", "${HOME}"), short.replace("$HOME", "~"), MARKER];

  const line = `export PATH="${short.replace("$HOME", "${HOME}")}:\${PATH}"`;

  const zshrc = path.join(home, ".zshrc");

  const bashProfile = path.join(home, ".bash_profile");

  const places = [path.join("/usr/local/bin", CLI_NAME), path.join(home, ".local", "bin", CLI_NAME)];

  return {
    link,
    target,
    installed: pointsTo === target,
    points_to: pointsTo,
    line,
    shells: [
      { shell: "zsh", file: zshrc, found: mentions(zshrc, needles), code: appendCode(zshrc, line, home) },
      {
        shell: "bash",
        file: bashProfile,
        found: mentions(bashProfile, needles) || mentions(path.join(home, ".bashrc"), needles),
        code: appendCode(bashProfile, line, home),
      },
    ],
    link_code: linkCode(dir, link, home),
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

export type CliLiveVersion = {
  // what was executed, for the user to repeat in a terminal
  command: string;
  // exit code, null when the shell didn't end by itself (timeout, couldn't be started)
  code: number | null;
  // stdout + stderr, in this order
  output: string;
};

/**
 * Never throws: a command which is not there, exit code 1 of a version mismatch, a shell which can't be started -
 * all of it is the answer.
 * shell: only for tests, the login shell of the user ($SHELL, /bin/zsh when not set) otherwise.
 */
export function cliLiveVersion(shell: string = process.env.SHELL || "/bin/zsh"): Promise<CliLiveVersion> {
  const script = `${CLI_NAME} --version`;

  const command = `${shell} -lic '${script}'`;

  return new Promise((resolve) => {
    execFile(shell, ["-lic", script], { timeout: 10000, encoding: "utf8" }, (error, stdout, stderr) => {
      const output = [stdout, stderr].filter((part) => part.trim() !== "").join("\n");

      if (error === null) {
        resolve({ command, code: 0, output });

        return;
      }

      const code = typeof error.code === "number" ? error.code : null;

      // no exit code: the shell was not started or was killed (timeout) - the message of node is all there is
      resolve({ command, code, output: code === null ? [output, error.message].filter(Boolean).join("\n") : output });
    });
  });
}

export type CliShellRun = {
  // exit code of the code, null when bash couldn't be started / was killed
  code: number | null;
  // stdout + stderr: "added to ~/.zshrc" / "already in ~/.zshrc, nothing added" / the error
  output: string;
  // state after it: "found" of the shell says whether the line is there now
  status: CliStatus;
};

/**
 * Button "run" of a shell: executes the code of that shell (CliShell.code - the one shown to the user) with
 * /bin/bash. The only place where the app writes to a startup file of the user, and only on that click.
 * Never throws: a failure is in "code" / "output".
 */
export function cliShellRun(dir: string, shell: string, home: string = os.homedir()): Promise<CliShellRun> {
  const found = cliStatus(dir, home).shells.find((row) => row.shell === shell);

  if (found === undefined) {
    return Promise.resolve({ code: null, output: `unknown shell >${shell}<`, status: cliStatus(dir, home) });
  }

  return new Promise((resolve) => {
    const options = { timeout: 10000, encoding: "utf8" as const, env: { ...process.env, HOME: home } };

    execFile("/bin/bash", ["-c", found.code], options, (error, stdout, stderr) => {
      const output = [stdout, stderr].filter((part) => part.trim() !== "").join("\n");

      const status = cliStatus(dir, home);

      if (error === null) {
        resolve({ code: 0, output, status });

        return;
      }

      const code = typeof error.code === "number" ? error.code : null;

      resolve({ code, output: code === null ? [output, error.message].filter(Boolean).join("\n") : output, status });
    });
  });
}
