/**
 * Tests of ./cliInstall.ts: the link of the command line tool next to the settings file, and what is told about
 * the startup files of the shells. Everything in a temporary directory which plays the home directory.
 *
 *   node --test electron/main/cliInstall.test.ts
 */
import { describe, it, after } from "node:test";

import assert from "node:assert";

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { execFileSync } from "node:child_process";

import { cliLiveVersion, cliShellRun, cliStatus, installCli } from "./cliInstall.ts";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "agentsmd-studio-cli-"));

const dir = path.join(home, ".config", "agentsmd-studio");

after(() => {
  fs.rmSync(home, { recursive: true, force: true });
});

describe("cliInstall", () => {
  it("cliStatus: nothing installed", () => {
    const status = cliStatus(dir, home);

    assert.strictEqual(status.link, path.join(dir, "agentsmd"));

    assert.strictEqual(status.installed, false);

    assert.strictEqual(status.points_to, null);

    assert.strictEqual(status.line, 'export PATH="${HOME}/.config/agentsmd-studio:${PATH}"');

    assert.strictEqual(
      status.shells[0].code,
      [
        "if grep -qF '# agentsmd-studio - https://github.com/stopsopa/agentsmd-studio' ~/.zshrc 2> /dev/null; then",
        '  echo "already in ~/.zshrc, nothing added"',
        "else",
        "  cat <<'EEE' >> ~/.zshrc",
        "",
        "# agentsmd-studio - https://github.com/stopsopa/agentsmd-studio",
        'export PATH="${HOME}/.config/agentsmd-studio:${PATH}"',
        "EEE",
        '  echo "added to ~/.zshrc"',
        "fi",
        "",
      ].join("\n")
    );

    assert.deepStrictEqual(
      status.shells.map(({ shell, found }) => [shell, found]),
      [
        ["zsh", false],
        ["bash", false],
      ]
    );
  });

  it("installCli: link next to the settings file pointing to the script of the app", () => {
    const status = installCli(dir, home);

    assert.strictEqual(status.installed, true);

    assert.strictEqual(fs.readlinkSync(status.link), status.target);

    assert.ok(fs.existsSync(status.target));

    assert.match(status.target, /electron\/cli\/agentsmd$/);

    assert.strictEqual(
      status.link_code,
      `mkdir -p ~/.config/agentsmd-studio\n\nln -sf \\\n  "${status.target}" \\\n  ~/.config/agentsmd-studio/agentsmd\n`
    );

    // the snippet really does what installCli() does
    fs.rmSync(status.link);

    execFileSync("/bin/bash", ["-c", status.link_code], { env: { ...process.env, HOME: home } });

    assert.strictEqual(fs.readlinkSync(status.link), status.target);
  });

  it("installCli: link pointing somewhere else is replaced", () => {
    fs.rmSync(path.join(dir, "agentsmd"));

    fs.symlinkSync("/somewhere/else/agentsmd", path.join(dir, "agentsmd"));

    const before = cliStatus(dir, home);

    assert.strictEqual(before.installed, false);

    assert.strictEqual(before.points_to, "/somewhere/else/agentsmd");

    const status = installCli(dir, home);

    assert.strictEqual(status.installed, true);
  });

  it("cliStatus: line found in the startup files, written with $HOME or as absolute path", () => {
    fs.writeFileSync(path.join(home, ".zshrc"), `export PATH="$HOME/.config/agentsmd-studio:$PATH"\n`);

    fs.writeFileSync(path.join(home, ".bashrc"), `PATH="${dir}:$PATH"\n`);

    const status = cliStatus(dir, home);

    assert.deepStrictEqual(
      status.shells.map(({ shell, found }) => [shell, found]),
      [
        ["zsh", true],
        ["bash", true],
      ]
    );
  });

  it("code of a shell: adds the line to the startup file once, the file is then reported as having it", () => {
    const other = fs.mkdtempSync(path.join(os.tmpdir(), "agentsmd-studio-cli-code-"));

    const { code } = cliStatus(path.join(other, ".config", "agentsmd-studio"), other).shells[0];

    const options = { env: { ...process.env, HOME: other }, encoding: "utf8" as const };

    assert.strictEqual(execFileSync("/bin/bash", ["-c", code], options), "added to ~/.zshrc\n");

    assert.strictEqual(execFileSync("/bin/bash", ["-c", code], options), "already in ~/.zshrc, nothing added\n");

    assert.strictEqual(
      fs.readFileSync(path.join(other, ".zshrc"), "utf8"),
      '\n# agentsmd-studio - https://github.com/stopsopa/agentsmd-studio\nexport PATH="${HOME}/.config/agentsmd-studio:${PATH}"\n'
    );

    assert.strictEqual(cliStatus(path.join(other, ".config", "agentsmd-studio"), other).shells[0].found, true);

    fs.rmSync(other, { recursive: true, force: true });
  });

  it("cliShellRun: runs the code of the shell, reports the new state; unknown shell is refused", async () => {
    const other = fs.mkdtempSync(path.join(os.tmpdir(), "agentsmd-studio-cli-run-"));

    const otherDir = path.join(other, ".config", "agentsmd-studio");

    const first = await cliShellRun(otherDir, "bash", other);

    assert.strictEqual(first.code, 0);

    assert.strictEqual(first.output, "added to ~/.bash_profile\n");

    assert.deepStrictEqual(
      first.status.shells.map(({ shell, found }) => [shell, found]),
      [
        ["zsh", false],
        ["bash", true],
      ]
    );

    const second = await cliShellRun(otherDir, "bash", other);

    assert.strictEqual(second.output, "already in ~/.bash_profile, nothing added\n");

    const unknown = await cliShellRun(otherDir, "fish", other);

    assert.strictEqual(unknown.code, null);

    assert.strictEqual(fs.existsSync(path.join(other, ".zshrc")), false);

    fs.rmSync(other, { recursive: true, force: true });
  });

  it("cliLiveVersion: output and exit code of the shell, a missing command is an answer too", async () => {
    // real bash of this machine with its real startup files: agentsmd may be installed there or not
    const missing = await cliLiveVersion("/bin/bash");

    assert.strictEqual(missing.command, "/bin/bash -lic 'agentsmd --version'");

    if (missing.code === 1) {
      // installed, but not the script of the installed app (e.g. linked to the sources, "xx link cli")
      assert.match(missing.output, /is not the one shipped with the app/);
    } else if (missing.code !== 0) {
      assert.strictEqual(missing.code, 127);

      assert.match(missing.output, /not found/);
    }

    const broken = await cliLiveVersion("/no/such/shell");

    assert.strictEqual(broken.code, null);

    assert.match(broken.output, /ENOENT/);
  });

  it("cliStatus: directory outside of home is kept absolute, links of older versions are reported", () => {
    assert.strictEqual(cliStatus("/opt/x", home).line, 'export PATH="/opt/x:${PATH}"');

    fs.mkdirSync(path.join(home, ".local", "bin"), { recursive: true });

    fs.symlinkSync("/old/agentsmd", path.join(home, ".local", "bin", "agentsmd"));

    assert.ok(cliStatus(dir, home).old_links.includes(path.join(home, ".local", "bin", "agentsmd")));
  });
});
