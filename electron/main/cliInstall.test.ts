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

import { cliLiveVersion, cliStatus, installCli } from "./cliInstall.ts";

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

    assert.strictEqual(status.line, `export PATH="$HOME/.config/agentsmd-studio:$PATH"`);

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

  it("cliLiveVersion: output and exit code of the shell, a missing command is an answer too", async () => {
    // real bash of this machine with its real startup files: agentsmd may be installed there or not
    const missing = await cliLiveVersion("/bin/bash");

    assert.strictEqual(missing.command, "/bin/bash -lic 'agentsmd --version'");

    if (missing.code !== 0) {
      assert.strictEqual(missing.code, 127);

      assert.match(missing.output, /not found/);
    }

    const broken = await cliLiveVersion("/no/such/shell");

    assert.strictEqual(broken.code, null);

    assert.match(broken.output, /ENOENT/);
  });

  it("cliStatus: directory outside of home is kept absolute, links of older versions are reported", () => {
    assert.strictEqual(cliStatus("/opt/x", home).line, `export PATH="/opt/x:$PATH"`);

    fs.mkdirSync(path.join(home, ".local", "bin"), { recursive: true });

    fs.symlinkSync("/old/agentsmd", path.join(home, ".local", "bin", "agentsmd"));

    assert.ok(cliStatus(dir, home).old_links.includes(path.join(home, ".local", "bin", "agentsmd")));
  });
});
