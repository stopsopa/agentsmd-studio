/**
 * Tests of the command line tool ./agentsmd (bash): its version, and the one thing it does - called without
 * arguments in a git repository it opens the link "<protocol>://project?git=...&cwd=...&md_files=...".
 * The link is caught by a fake "open" put first in PATH (a temporary directory), so no app is started.
 *
 * Why: the script carries its own version (line VERSION="..." marked x-release-please-version), so a copy of it
 * which is older than the app can be recognised ("agentsmd --version"). release-please rewrites that line
 * together with package.json - this test fails when the two went apart (somebody edited one by hand, the entry
 * of the script was lost from "extra-files" of release-please-config.json).
 *
 *   node --test electron/cli/agentsmd.test.ts
 */
import { describe, it } from "node:test";

import assert from "node:assert";

import fs from "node:fs";
import path from "node:path";

import os from "node:os";

import { execFileSync, spawnSync } from "node:child_process";

import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));

const script = path.join(dir, "agentsmd");

const pkg = JSON.parse(fs.readFileSync(path.join(dir, "..", "..", "package.json"), "utf8"));

describe("cli/agentsmd version", () => {
  it("VERSION of the script is the version of package.json", () => {
    const text = fs.readFileSync(script, "utf8");

    const match = text.match(/^VERSION="([^"]+)" # x-release-please-version$/m);

    assert.ok(match, `line VERSION="..." # x-release-please-version found`);

    assert.strictEqual(match[1], pkg.version);
  });

  it("the script is listed in extra-files of release-please", () => {
    const config = JSON.parse(fs.readFileSync(path.join(dir, "..", "..", "release-please-config.json"), "utf8"));

    const paths = config.packages["."]["extra-files"].map((file: { path: string }) => file.path);

    assert.ok(paths.includes("electron/cli/agentsmd"));
  });

  it("--version prints the version in the first line", () => {
    let stdout: string;

    try {
      stdout = execFileSync("/bin/bash", [script, "--version"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch (e) {
      // exit code 1: an installed app of another version than the sources - the first line is still there
      stdout = String((e as { stdout: string }).stdout);
    }

    assert.strictEqual(stdout.split("\n")[0], `agentsmd ${pkg.version}`);
  });
});

describe("cli/agentsmd link", () => {
  // temporary repository with remote "origin" + a fake "open" which writes its argument to a file
  function sandbox(files: string[]) {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "agentsmd-test-")));

    const repo = path.join(root, "my repo");

    const bin = path.join(root, "bin");

    const opened = path.join(root, "opened.txt");

    fs.mkdirSync(path.join(repo, "sub"), { recursive: true });

    fs.mkdirSync(bin);

    fs.writeFileSync(path.join(bin, "open"), `#!/bin/bash\nprintf '%s' "\${1}" > "${opened}"\n`, { mode: 0o755 });

    execFileSync("git", ["init", "--quiet", repo]);

    execFileSync("git", ["-C", repo, "remote", "add", "origin", "git@github.com:me/app.git"]);

    for (const file of files) {
      fs.writeFileSync(path.join(repo, file), "x\n");
    }

    const run = (args: string[], cwd: string, env: Record<string, string> = {}) =>
      spawnSync("/bin/bash", [script, ...args], {
        cwd,
        encoding: "utf8",
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, AGENTSMD_STUDIO_PROTOCOL: "agentsmd-studio-test", ...env },
      });

    const link = () => (fs.existsSync(opened) ? fs.readFileSync(opened, "utf8") : null);

    return { root, repo, run, link };
  }

  it("no arguments: opens the link of the repository, also from a subdirectory", () => {
    const box = sandbox(["AGENTS.md", "CLAUDE.md"]);

    try {
      const result = box.run([], path.join(box.repo, "sub"));

      assert.strictEqual(result.status, 0, result.stderr);

      const url = new URL(String(box.link()));

      assert.strictEqual(url.protocol, "agentsmd-studio-test:");

      assert.strictEqual(url.host, "project");

      assert.deepStrictEqual(Object.fromEntries(url.searchParams), {
        git: "git@github.com:me/app.git",
        cwd: box.repo,
        md_files: "AGENTS.md,CLAUDE.md",
      });
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it("origin which is a directory inside of home: sent written from ~/", () => {
    const box = sandbox([]);

    try {
      execFileSync("git", ["-C", box.repo, "remote", "set-url", "origin", path.join(box.root, "origins", "app")]);

      const result = box.run([], box.repo, { HOME: box.root });

      assert.strictEqual(result.status, 0, result.stderr);

      assert.strictEqual(new URL(String(box.link())).searchParams.get("git"), "~/origins/app");

      // not inside of home: as it is
      const other = box.run([], box.repo, { HOME: "/nowhere" });

      assert.strictEqual(other.status, 0, other.stderr);

      assert.strictEqual(new URL(String(box.link())).searchParams.get("git"), path.join(box.root, "origins", "app"));
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it("no md files: no param md_files", () => {
    const box = sandbox([]);

    try {
      const result = box.run([], box.repo);

      assert.strictEqual(result.status, 0, result.stderr);

      const url = new URL(String(box.link()));

      assert.strictEqual(url.searchParams.has("md_files"), false);
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it("arguments of older versions and unknown ones: error, nothing opened", () => {
    const box = sandbox([]);

    try {
      for (const arg of ["new_project", "open_project", "--print", "whatever"]) {
        const result = box.run([arg], box.repo);

        assert.strictEqual(result.status, 1, arg);

        assert.match(result.stderr, new RegExp(`error: .*>${arg}<`));
      }

      assert.strictEqual(box.link(), null);
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it("not a git repository: error, nothing opened", () => {
    const box = sandbox([]);

    try {
      const result = box.run([], box.root);

      assert.strictEqual(result.status, 1);

      assert.match(result.stderr, /no url of remote 'origin'/);

      assert.strictEqual(box.link(), null);
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });

  it("--help: exit code 0, nothing opened", () => {
    const box = sandbox([]);

    try {
      const result = box.run(["--help"], box.repo);

      assert.strictEqual(result.status, 0);

      assert.match(result.stdout, /agentsmd --version/);

      assert.strictEqual(box.link(), null);
    } finally {
      fs.rmSync(box.root, { recursive: true, force: true });
    }
  });
});
