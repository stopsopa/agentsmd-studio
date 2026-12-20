/**
 * Footer of the window of the app, the same on every screen (the UI: agents_md.entry.tsx, Setup / Settings:
 * settings.entry.tsx). Always visible at the bottom edge of the window:
 *
 *   (github icon) AgentsMD Studio v1.2.3 · prettier v2.8.8 · [console ⌥⌘I] [log ⌥⌘L]         settings: ~/.config/agentsmd-studio/.env
 *
 * Versions come from the main process (GET /app/info, ../main/server.ts): version of the app and of the prettier
 * package bundled with it - the one "Prettier" buttons of the UI really format with. Nothing typed by hand here.
 *
 * On the right: link to the Settings screen with the path of the file the settings are stored in.
 *
 * Debugging, right after the versions (the same as menu View of the app):
 *   console ⌥⌘I  - developer console of this window in a separate window (POST /app/console): errors of the UI,
 *                  every request to the server with its answer (tab Network)
 *   log ⌥⌘L      - log file of the main process (POST /app/log/open), its path is in the tooltip-less label
 *                  next to it: ~/Library/Logs/AgentsMD Studio/main.log
 */
import React, { useEffect, useState } from "react";

import { GithubIcon } from "./Icons.tsx";

import "./AppFooter.css";

type Info = {
  version: string;
  prettier: string;
  ready: boolean;
  env_file: string;
  // log file of the main process, null when there is none
  log_file: string | null;
};

// action of the main process without an answer worth showing (open the console / the log file)
async function post(url: string) {
  try {
    await fetch(url, { method: "POST" });
  } catch (e) {
    console.error(`AppFooter.tsx error: POST ${url} failed`, e);
  }
}

export default function AppFooter() {
  const [info, setInfo] = useState<Info | null>(null);

  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/app/info");

        const json = await res.json();

        setInfo(json);
      } catch (e) {
        setError(String((e as Error)?.message || e));
      }
    }

    load();
  }, []);

  return (
    <footer className="app_footer" data-testid="app-footer">
      {error !== "" && <span className="app_footer_error">{error}</span>}
      {info !== null && (
        <>
          {/* repository of the project: opened in the browser of the system (main.ts sends foreign urls there) */}
          <a
            className="app_footer_version"
            href="https://github.com/stopsopa/agentsmd-studio"
            target="_blank"
            rel="noreferrer"
            data-testid="app-footer-version"
          >
            <GithubIcon />
            AgentsMD Studio v{info.version}
          </a>
          <span className="app_footer_sep">·</span>
          <span data-testid="app-footer-prettier">prettier v{info.prettier}</span>
          <span className="app_footer_sep">·</span>
          <button type="button" onClick={() => post("/app/console")} data-testid="app-footer-console">
            console ⌥⌘I
          </button>
          {info.log_file !== null && (
            <button type="button" onClick={() => post("/app/log/open")} data-testid="app-footer-log">
              log ⌥⌘L: {info.log_file}
            </button>
          )}
          <a className="app_footer_settings" href="/settings.html" data-testid="app-footer-settings">
            settings: {info.env_file}
          </a>
        </>
      )}
    </footer>
  );
}
