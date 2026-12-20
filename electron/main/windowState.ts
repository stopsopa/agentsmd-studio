/**
 * Size and position of the main window, remembered between launches of the app: the window opens the way it was
 * left (also maximized), not with the default size every time.
 *
 * Stored as json in the directory of the data of the app (main.ts gives the path):
 *   ~/Library/Application Support/AgentsMD Studio/window-state.json
 *   { "x": 120, "y": 80, "width": 1700, "height": 1100, "maximized": false }
 * Not in the settings file (~/.config/agentsmd-studio/.env): this is not a setting, nobody edits it.
 *
 *   const state = loadWindowState(file, { width: 1500, height: 1000 }, displays);
 *   new BrowserWindow({ ...state.bounds });        // bounds: { width, height } or { x, y, width, height }
 *   if (state.maximized) win.maximize();
 *   ...
 *   saveWindowState(file, { ...win.getNormalBounds(), maximized: win.isMaximized() });
 *
 * loadWindowState() never trusts the file:
 *   1. no file, broken json, wrong types -> the defaults, no position (the system centers the window)
 *   2. size: at least MIN_WIDTH x MIN_HEIGHT, at most the biggest display
 *   3. position: kept only when the window would be visible on one of the displays connected now (an external
 *      monitor which is gone would otherwise leave the window off screen, with no way to reach it)
 *
 * No "electron" import: displays come as an argument (electron: screen.getAllDisplays() -> workArea), so it is
 * tested with plain node (windowState.test.ts).
 */
import fs from "node:fs";

import path from "node:path";

export type Size = { width: number; height: number };

export type Rect = Size & { x: number; y: number };

export type WindowState = Rect & { maximized: boolean };

export type LoadedWindowState = {
  // for the constructor of BrowserWindow: without x / y the system picks the place
  bounds: Size | Rect;
  maximized: boolean;
};

export const MIN_WIDTH = 600;

export const MIN_HEIGHT = 400;

// part of the window (px, both directions) which has to be on a display to count as visible: enough to grab it
const VISIBLE = 100;

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function visibleOn(rect: Rect, display: Rect): boolean {
  const horizontal = Math.min(rect.x + rect.width, display.x + display.width) - Math.max(rect.x, display.x);

  const vertical = Math.min(rect.y + rect.height, display.y + display.height) - Math.max(rect.y, display.y);

  return horizontal >= VISIBLE && vertical >= VISIBLE;
}

export function loadWindowState(file: string, defaults: Size, displays: Rect[]): LoadedWindowState {
  let saved: Partial<WindowState> = {};

  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));

    if (parsed !== null && typeof parsed === "object") {
      saved = parsed;
    }
  } catch (e) {
    // first launch or a broken file: defaults
  }

  if (!isNumber(saved.width) || !isNumber(saved.height)) {
    return { bounds: { ...defaults }, maximized: false };
  }

  const maxWidth = Math.max(MIN_WIDTH, ...displays.map((display) => display.width));

  const maxHeight = Math.max(MIN_HEIGHT, ...displays.map((display) => display.height));

  const size: Size = {
    width: Math.round(Math.min(Math.max(saved.width, MIN_WIDTH), maxWidth)),
    height: Math.round(Math.min(Math.max(saved.height, MIN_HEIGHT), maxHeight)),
  };

  const maximized = saved.maximized === true;

  if (isNumber(saved.x) && isNumber(saved.y)) {
    const rect: Rect = { x: Math.round(saved.x), y: Math.round(saved.y), ...size };

    if (displays.some((display) => visibleOn(rect, display))) {
      return { bounds: rect, maximized };
    }
  }

  return { bounds: size, maximized };
}

export function saveWindowState(file: string, state: WindowState): void {
  const data: WindowState = {
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    maximized: state.maximized,
  };

  fs.mkdirSync(path.dirname(file), { recursive: true });

  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}
