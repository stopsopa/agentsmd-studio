/**
 * Tests of ./env.ts: text of the env file after a save (what is replaced, what is kept) and the rule that a
 * save with problems writes nothing.
 *
 *   node --test electron/main/env.test.ts
 *   xx test
 *
 * AGENTSMD_STUDIO_ENV_FILE points to a temporary directory, the real file of the user is never touched.
 */
import { describe, it, after } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

// /tmp and not os.tmpdir() (/var/folders/.../T): relative path of the socket is resolved from here and has to fit
// the limit of the system (~100 characters)
const tmp = fs.mkdtempSync("/tmp/agentsmd-env-test-");

const file = path.join(tmp, "config", ".env");

process.env.AGENTSMD_STUDIO_ENV_FILE = file;

// the test must not depend on what is exported in the shell which runs it
for (const name of Object.keys(process.env)) {
  if (name.startsWith("AGENTS_MD_")) {
    delete process.env[name];
  }
}

// imported after the environment is prepared: env.ts remembers AGENTS_MD_* of the process when it is loaded
const { loadEnv, saveEnv, mergeEnvFile, quitOnClose, ENV_VARS } = await import("./env.ts");

const workdir = path.join(tmp, "work");

const storage = path.join(tmp, "storage");

fs.mkdirSync(workdir, { recursive: true });

fs.mkdirSync(path.join(storage, "snippets"), { recursive: true });

fs.writeFileSync(path.join(storage, "config.json"), `{"similarity_threshold_percentage":80}`);

const run = {
  AGENTS_MD_MATCHER_SOCKET: path.join(tmp, "run", "m.sock"),
  AGENTS_MD_MATCHER_LOCK: path.join(tmp, "run", "m.lock"),
  AGENTS_MD_MATCHER_LOG: path.join(tmp, "run", "m.log"),
};

describe("describe_test: electron/main/env.test.ts", () => {
  after(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("mergeEnvFile: empty file gets a header and all values", () => {
    const text = mergeEnvFile("", { AGENTS_MD_WORKDIR: "/a b", AGENTS_MD_STORAGE: 'x"y' });

    assert.match(text, /^# Settings of AgentsMD Studio/);

    assert.ok(text.includes(`AGENTS_MD_WORKDIR="/a b"\n`));

    assert.ok(text.includes(`AGENTS_MD_STORAGE="x\\"y"\n`));
  });

  it("mergeEnvFile: replaces in place, keeps other lines", () => {
    const text = mergeEnvFile(`# mine\nOTHER=1\nexport AGENTS_MD_WORKDIR=/old\n`, {
      AGENTS_MD_WORKDIR: "/new",
      AGENTS_MD_STORAGE: "/s",
    });

    assert.strictEqual(text, `# mine\nOTHER=1\nAGENTS_MD_WORKDIR="/new"\nAGENTS_MD_STORAGE="/s"\n`);
  });

  it("loadEnv: no file - required variables are missing, the rest has defaults", () => {
    const state = loadEnv();

    assert.strictEqual(state.file, file);

    assert.strictEqual(state.fileExists, false);

    assert.ok(state.problems.length >= 2);

    assert.deepStrictEqual(
      state.vars.map(({ source }) => source),
      ["missing", "missing", "default", "default", "default", "default", "default"]
    );
  });

  it("quitOnClose: default true, false after it is saved, other value than true / false is a problem", () => {
    loadEnv();

    assert.strictEqual(quitOnClose(), true);

    const wrong = saveEnv({ AGENTS_MD_WORKDIR: workdir, AGENTS_MD_STORAGE: storage, ...run, AGENTS_MD_APP_QUIT_ON_CLOSE: "yes" });

    assert.ok(wrong.problems.some((problem) => problem.includes("AGENTS_MD_APP_QUIT_ON_CLOSE")));

    assert.strictEqual(fs.existsSync(file), false);

    const state = saveEnv({ AGENTS_MD_WORKDIR: workdir, AGENTS_MD_STORAGE: storage, ...run, AGENTS_MD_APP_QUIT_ON_CLOSE: "false" });

    assert.deepStrictEqual(state.problems, []);

    assert.ok(fs.readFileSync(file, "utf8").includes(`AGENTS_MD_APP_QUIT_ON_CLOSE="false"\n`));

    assert.strictEqual(quitOnClose(), false);

    fs.rmSync(file);

    loadEnv();
  });

  it("save with an empty directory as the storage: its layout is created and reported", () => {
    const fresh = path.join(tmp, "fresh");

    fs.mkdirSync(fresh);

    const state = saveEnv({ AGENTS_MD_WORKDIR: workdir, AGENTS_MD_STORAGE: fresh, ...run });

    assert.deepStrictEqual(state.problems, []);

    for (const name of ["snippets", "projects", "reports", "scripts"]) {
      assert.ok(fs.statSync(path.join(fresh, name)).isDirectory(), name);
    }

    assert.match(fs.readFileSync(path.join(fresh, "scripts", "coordinate.sh"), "utf8"), /lib_enter_root/);

    assert.deepStrictEqual(
      state.created,
      ["snippets/", "projects/", "reports/", "scripts/", "config.json", "scripts/coordinate.sh", "scripts/lib.sh", "scripts/run.sh"].map(
        // path.join() keeps the "/" at the end of a directory
        (name) => path.join(fresh, name)
      )
    );

    // the copied scripts work in the new storage: no reports, nothing to do
    const dry = spawnSync("/bin/bash", [path.join(fresh, "scripts", "run.sh")], { encoding: "utf8" });

    assert.strictEqual(dry.status, 0, dry.stderr);

    const config = JSON.parse(fs.readFileSync(path.join(fresh, "config.json"), "utf8"));

    assert.deepStrictEqual(Object.keys(config), ["similarity_threshold_percentage", "min_section_coverage", "open_in_ide_command"]);

    assert.strictEqual(config.similarity_threshold_percentage, 50);

    // existing config.json is never replaced
    fs.writeFileSync(path.join(fresh, "config.json"), `{"similarity_threshold_percentage":77}`);

    const again = saveEnv({ AGENTS_MD_WORKDIR: workdir, AGENTS_MD_STORAGE: fresh, ...run });

    assert.deepStrictEqual(again.problems, []);

    assert.deepStrictEqual(again.created, []);

    assert.strictEqual(fs.readFileSync(path.join(fresh, "config.json"), "utf8"), `{"similarity_threshold_percentage":77}`);

    // the directory itself is not created
    const missing = saveEnv({ AGENTS_MD_WORKDIR: workdir, AGENTS_MD_STORAGE: path.join(tmp, "nope"), ...run });

    assert.ok(missing.problems.some((problem) => problem.includes("AGENTS_MD_STORAGE")));

    assert.strictEqual(fs.existsSync(path.join(tmp, "nope")), false);

    fs.rmSync(file);

    loadEnv();
  });

  it("AGENTS_MD_STORAGE relative to AGENTS_MD_WORKDIR: saved as typed, used as an absolute path", () => {
    // "../storage"
    const relative = path.relative(workdir, storage);

    const state = saveEnv({ AGENTS_MD_WORKDIR: workdir, AGENTS_MD_STORAGE: relative, ...run });

    assert.deepStrictEqual(state.problems, []);

    assert.ok(fs.readFileSync(file, "utf8").includes(`AGENTS_MD_STORAGE="../storage"\n`));

    const row = state.vars.find(({ name }) => name === "AGENTS_MD_STORAGE")!;

    assert.strictEqual(row.value, "../storage");

    assert.strictEqual(row.resolved, storage);

    assert.strictEqual(process.env.AGENTS_MD_STORAGE, storage);

    // read again from the file: the same
    assert.strictEqual(loadEnv().vars.find(({ name }) => name === "AGENTS_MD_STORAGE")!.resolved, storage);

    // a directory which is not there, relative: a problem naming the resolved path
    const wrong = saveEnv({ AGENTS_MD_WORKDIR: workdir, AGENTS_MD_STORAGE: "nope/storage", ...run });

    assert.ok(wrong.problems.some((problem) => problem.includes(path.join(workdir, "nope", "storage"))));

    fs.rmSync(file);

    loadEnv();
  });

  it("saveEnv: problems - nothing is written", () => {
    const state = saveEnv({ AGENTS_MD_WORKDIR: path.join(tmp, "nope"), AGENTS_MD_STORAGE: storage, ...run });

    assert.ok(state.problems.length > 0);

    assert.strictEqual(fs.existsSync(file), false);

    assert.strictEqual(process.env.AGENTS_MD_WORKDIR, undefined);
  });

  it("saveEnv: too long path of the socket is a problem", () => {
    const state = saveEnv({
      AGENTS_MD_WORKDIR: workdir,
      AGENTS_MD_STORAGE: storage,
      ...run,
      AGENTS_MD_MATCHER_SOCKET: `${"x".repeat(120)}/m.sock`,
    });

    assert.ok(state.problems.some((problem) => problem.includes("AGENTS_MD_MATCHER_SOCKET")));

    assert.strictEqual(fs.existsSync(file), false);
  });

  it("loadEnv: defaults of matcher are relative, resolved from the directory of the env file", () => {
    const socket = loadEnv().vars.find(({ name }) => name === "AGENTS_MD_MATCHER_SOCKET")!;

    assert.strictEqual(socket.value, "var/matcher/matcher.sock");

    assert.strictEqual(socket.resolved, path.join(path.dirname(file), "var/matcher/matcher.sock"));

    assert.strictEqual(process.env.AGENTS_MD_MATCHER_SOCKET, socket.resolved);
  });

  it("saveEnv: relative path stays relative in the file", () => {
    const state = saveEnv({ AGENTS_MD_WORKDIR: workdir, AGENTS_MD_STORAGE: storage, AGENTS_MD_MATCHER_SOCKET: "var/matcher/matcher.sock" });

    assert.deepStrictEqual(state.problems, []);

    assert.ok(fs.readFileSync(file, "utf8").includes(`AGENTS_MD_MATCHER_SOCKET="var/matcher/matcher.sock"\n`));

    assert.strictEqual(process.env.AGENTS_MD_MATCHER_SOCKET, path.join(path.dirname(file), "var/matcher/matcher.sock"));

    fs.rmSync(file);
  });

  it("saveEnv: good values - file written with all variables, process.env filled", () => {
    const state = saveEnv({ AGENTS_MD_WORKDIR: workdir, AGENTS_MD_STORAGE: storage, ...run });

    assert.deepStrictEqual(state.problems, []);

    const text = fs.readFileSync(file, "utf8");

    for (const { name } of ENV_VARS) {
      assert.ok(text.includes(`${name}="`), `${name} is in the file`);
    }

    assert.strictEqual(process.env.AGENTS_MD_WORKDIR, workdir);

    assert.strictEqual(process.env.AGENTS_MD_MATCHER_KEEP_ALIVE_SEC, "30");

    assert.ok(state.vars.every(({ source }) => source === "file"));
  });
});
