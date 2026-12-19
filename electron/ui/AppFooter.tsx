/**
 * Footer of the window of the app, the same on every screen (the UI: agents_md.entry.tsx, Setup / Settings:
 * settings.entry.tsx). Always visible at the bottom edge of the window:
 *
 *   AgentsMD Studio v1.2.3 · prettier v2.8.8                                   settings: ~/.config/agentsmd-studio/.env
 *
 * Versions come from the main process (GET /app/info, ../main/server.ts): version of the app and of the prettier
 * package bundled with it - the one "Prettier" buttons of the UI really format with. Nothing typed by hand here.
 *
 * On the right: link to the Settings screen with the path of the file the settings are stored in.
 */
import React, { useEffect, useState } from "react";

import "./AppFooter.css";

type Info = {
  version: string;
  prettier: string;
  ready: boolean;
  env_file: string;
};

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
          <span data-testid="app-footer-version">AgentsMD Studio v{info.version}</span>
          <span className="app_footer_sep">·</span>
          <span data-testid="app-footer-prettier">prettier v{info.prettier}</span>
          <a className="app_footer_settings" href="/settings.html" data-testid="app-footer-settings">
            settings: {info.env_file}
          </a>
        </>
      )}
    </footer>
  );
}
