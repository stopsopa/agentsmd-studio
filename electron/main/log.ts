/**
 * Log file of the main process of the app. An app started from Finder / Dock has no terminal, so whatever the
 * main process prints (console.log / console.error of ./main.ts, ./server.ts, ../express, the client of matcher)
 * and every crash of it would be lost. Here all of that also goes to a file:
 *
 *   ~/Library/Logs/AgentsMD Studio/main.log        (the standard place of macOS, visible also in Console.app)
 *
 *   initLog("/Users/me/Library/Logs/AgentsMD Studio/main.log");   // once, first thing of main.ts
 *   console.log("server started", origin);                         // terminal (when there is one) + the file
 *   logFilePath();                                                  // path given to initLog()
 *
 * Line of the file:   2026-12-19 16:40:12.345 [error] message
 *
 * The file is cut to its last half when it grows over 5 MB (checked on start), so it never grows forever.
 * The other logs: of the window (renderer) - developer console (Alt + Cmd + I), of matcher - AGENTS_MD_MATCHER_LOG.
 *
 * No "electron" import: main.ts gives the path (app.getPath("logs")).
 */
import fs from "node:fs";
import path from "node:path";
import { format } from "node:util";

const MAX_BYTES = 5 * 1024 * 1024;

let file: string | undefined;

export function logFilePath(): string | undefined {
  return file;
}

function timestamp(): string {
  const now = new Date();

  const pad = (value: number, length = 2) => String(value).padStart(length, "0");

  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${pad(now.getMilliseconds(), 3)}`;

  return `${date} ${time}`;
}

function write(level: string, args: unknown[]) {
  if (file === undefined) {
    return;
  }

  try {
    fs.appendFileSync(file, `${timestamp()} [${level}] ${format(...args)}\n`);
  } catch (e) {
    // logging must never break the app
  }
}

// keeps the last half of a file which is too big
function trim(target: string) {
  try {
    const { size } = fs.statSync(target);

    if (size > MAX_BYTES) {
      const content = fs.readFileSync(target);

      fs.writeFileSync(target, content.subarray(content.length - MAX_BYTES / 2));
    }
  } catch (e) {}
}

export function initLog(target: string) {
  file = target;

  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
  } catch (e) {}

  trim(target);

  for (const level of ["log", "info", "warn", "error"] as const) {
    const original = console[level].bind(console);

    console[level] = (...args: unknown[]) => {
      write(level, args);

      original(...args);
    };
  }

  process.on("uncaughtException", (error) => {
    console.error("uncaughtException:", error);
  });

  process.on("unhandledRejection", (reason) => {
    console.error("unhandledRejection:", reason);
  });

  console.log(`---- start, pid ${process.pid}, log: ${target}`);
}
