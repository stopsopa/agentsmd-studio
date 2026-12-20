/**
 * Tests of windowState.ts, native node.js test runner. From the root of the project:
 *
 *   node --test electron/main/windowState.test.ts
 */
import { describe, it } from "node:test";

import assert from "node:assert";

import fs from "node:fs";

import os from "node:os";

import path from "node:path";

import { loadWindowState, saveWindowState, MIN_HEIGHT, MIN_WIDTH } from "./windowState.ts";

const DEFAULTS = { width: 1500, height: 1000 };

const LAPTOP = { x: 0, y: 25, width: 1728, height: 1050 };

// external monitor on the right of the laptop
const MONITOR = { x: 1728, y: 0, width: 2560, height: 1440 };

function tmpFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "window-state-"));

  return path.join(dir, "nested", "window-state.json");
}

describe("windowState", () => {
  it("no file: defaults, no position", () => {
    assert.deepStrictEqual(loadWindowState(tmpFile(), DEFAULTS, [LAPTOP]), { bounds: DEFAULTS, maximized: false });
  });

  it("saved state comes back", () => {
    const file = tmpFile();

    saveWindowState(file, { x: 100, y: 80, width: 1200, height: 800, maximized: false });

    assert.deepStrictEqual(loadWindowState(file, DEFAULTS, [LAPTOP]), {
      bounds: { x: 100, y: 80, width: 1200, height: 800 },
      maximized: false,
    });
  });

  it("maximized is remembered together with the size before it", () => {
    const file = tmpFile();

    saveWindowState(file, { x: 100, y: 80, width: 1200, height: 800, maximized: true });

    const state = loadWindowState(file, DEFAULTS, [LAPTOP]);

    assert.strictEqual(state.maximized, true);

    assert.deepStrictEqual(state.bounds, { x: 100, y: 80, width: 1200, height: 800 });
  });

  it("window was on a monitor which is gone: size kept, position dropped", () => {
    const file = tmpFile();

    saveWindowState(file, { x: 2000, y: 100, width: 1200, height: 800, maximized: false });

    assert.deepStrictEqual(loadWindowState(file, DEFAULTS, [LAPTOP, MONITOR]).bounds, {
      x: 2000,
      y: 100,
      width: 1200,
      height: 800,
    });

    assert.deepStrictEqual(loadWindowState(file, DEFAULTS, [LAPTOP]).bounds, { width: 1200, height: 800 });
  });

  it("size is kept between the minimum and the biggest display", () => {
    const file = tmpFile();

    saveWindowState(file, { x: 0, y: 25, width: 10, height: 10, maximized: false });

    assert.deepStrictEqual(loadWindowState(file, DEFAULTS, [LAPTOP]).bounds, {
      x: 0,
      y: 25,
      width: MIN_WIDTH,
      height: MIN_HEIGHT,
    });

    saveWindowState(file, { x: 0, y: 25, width: 5000, height: 5000, maximized: false });

    assert.deepStrictEqual(loadWindowState(file, DEFAULTS, [LAPTOP]).bounds, {
      x: 0,
      y: 25,
      width: LAPTOP.width,
      height: LAPTOP.height,
    });
  });

  it("broken file or wrong types: defaults", () => {
    const file = tmpFile();

    fs.mkdirSync(path.dirname(file), { recursive: true });

    for (const content of ["{ not json", "null", '{"width":"big","height":800}', "[]"]) {
      fs.writeFileSync(file, content);

      assert.deepStrictEqual(loadWindowState(file, DEFAULTS, [LAPTOP]), { bounds: DEFAULTS, maximized: false });
    }
  });
});
