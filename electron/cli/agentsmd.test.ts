/**
 * Tests of the command line tool ./agentsmd (bash), the part about its version.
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

import { execFileSync } from "node:child_process";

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
