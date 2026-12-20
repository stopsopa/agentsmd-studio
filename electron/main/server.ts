/**
 * Local http server of the app: the window of electron loads the UI from it and the UI talks to it with fetch,
 * exactly as it did with the dev server of the repository this tool was born in - so ../ui and ../express didn't
 * have to change.
 *
 *   const server = await startServer({ version: "1.2.3", token: "random", openPath, pickDirectory });
 *   server.origin      // http://127.0.0.1:53211  (random free port, only loopback)
 *
 * What it serves:
 *   /                      ../ui/index.html (the UI). Env vars not ready (./env.ts): redirect to /settings.html
 *   /settings.html         ../ui/settings.html - screen Setup (first run) / Settings
 *   any other page         404 + ../ui/notfound.html - screen "404" (../ui/NotFound.tsx). Not a page (endpoint,
 *                          file of /dist or /vendor, request which doesn't accept html): 404 { error }
 *   /dist/...              ../ui/dist - bundles of the UI (xx build)
 *   /vendor/...            ../ui/vendor - css / web components loaded by the html files
 *   /agents_md/...         ../express/index.ts - only when env vars are ready, otherwise 503
 *   GET  /app/info         { version, protocol, prettier, ready, env_file } - footer of the window
 *                          (../ui/AppFooter.tsx), address bar (../ui/UrlBar.tsx)
 *   POST /app/navigate     { url } what was typed into the address bar (./deepLink.ts deepLinkToPath: link of the
 *                          app, address of the window, path) -> { path: "/?t=..." } | 400 { error }
 *   GET  /app/settings     state of the env vars (./env.ts EnvState)
 *   PUT  /app/settings     { values: { AGENTS_MD_WORKDIR: "...", ... } } -> validated and written to the env file.
 *                          200 { saved: true, ...EnvState } | 422 { saved: false, ...EnvState } (nothing written)
 *   POST /app/settings/reveal  shows the env file in Finder (not there yet: opens its directory)
 *   POST /app/console          opens the developer console of the window (separate window)
 *   POST /app/log/open         opens the log file of the main process (./log.ts, "log_file" of /app/info)
 *   POST /app/ask              { message, detail?, ok?, cancel? } question in a native dialog with two buttons, in
 *                              the place of confirm() of the UI (../ui/askNative.ts) -> { ok: true | false }
 *   POST /app/settings/pick-directory   { current } -> { directory: "/abs/path" | null } - directory picker of the system
 *   GET  /app/cli              command line tool "agentsmd" (./cliInstall.ts CliStatus): the link next to the env
 *                              file, does it point to this app, line for the startup files of zsh / bash
 *   POST /app/cli/install      creates / replaces that link -> CliStatus | 500 { error }
 *   POST /app/cli/version      runs "agentsmd --version" in the login shell of the user -> { command, code, output }
 *   POST /app/cli/shell        { shell: "zsh" | "bash" } runs the code of that shell (adds the PATH line to its
 *                              startup file, once) -> { code, output, status: CliStatus }
 *
 * Guard: this server can write files and run commands (git, "open in IDE"), so only the window of the app may
 * use it. Every request has to have
 *   - header Host equal to 127.0.0.1:<port> (a page of the internet can't reach it under another name), and
 *   - cookie "agentsmd_studio_token" with the token of this launch (main.ts puts it into the session of the
 *     window) - a browser or a script of the same machine doesn't have it.
 * Anything else: 403.
 *
 * No "electron" import here (what needs it comes as an option): can be started and tested with plain node.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import { fileURLToPath } from "node:url";

import express from "express";

import prettier from "prettier";

import agentsMdRouter from "../express/index.ts";

import { matcherKill } from "../express/lib/matcherClient.ts";

import { loadEnv, saveEnv, type EnvState } from "./env.ts";

import { cliLiveVersion, cliShellRun, cliStatus, installCli } from "./cliInstall.ts";

import { deepLinkToPath } from "./deepLink.ts";

export const TOKEN_COOKIE = "agentsmd_studio_token";

export type ServerOptions = {
  // version of the app (package.json)
  version: string;
  // protocol of the links of this instance (../lib/appLink.ts): "agentsmd-studio", from the sources "agentsmd-studio-dev"
  protocol: string;
  // secret of this launch, see "Guard"
  token: string;
  // opens a file with the default application of the system (electron: shell.openPath)
  openPath: (file: string) => Promise<unknown> | unknown;
  // shows a file in the file manager of the system, selected (electron: shell.showItemInFolder)
  showInFolder: (file: string) => Promise<unknown> | unknown;
  // directory picker of the system, undefined = cancelled (electron: dialog.showOpenDialog)
  pickDirectory: (current: string) => Promise<string | undefined>;
  // question with two buttons in a native dialog, true = the user agreed (electron: dialog.showMessageBox)
  ask: (question: { message: string; detail?: string; ok?: string; cancel?: string }) => Promise<boolean>;
  // opens the developer console of the window (electron: webContents.openDevTools, separate window)
  openConsole: () => Promise<unknown> | unknown;
  // log file of the main process (./log.ts), undefined when there is none
  logFile?: string;
};

export type Server = {
  origin: string;
  port: number;
  // are the env vars good = is /agents_md mounted
  ready: () => boolean;
  close: () => Promise<void>;
};

// directory "electron" of the repository
const toolDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const uiDir = path.join(toolDir, "ui");

// value of a cookie of the request, undefined when it is not there
function cookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");

    if (index > -1 && part.slice(0, index).trim() === name) {
      return part.slice(index + 1).trim();
    }
  }

  return undefined;
}

// stops the matcher process when it runs: it was started with the old env vars. Never fails
async function stopMatcher() {
  try {
    await matcherKill();
  } catch (e) {}
}

export async function startServer(options: ServerOptions): Promise<Server> {
  let state: EnvState = loadEnv();

  const ready = () => state.problems.length === 0;

  const app = express();

  app.disable("x-powered-by");

  let port = 0;

  // see "Guard" at the top
  app.use((req, res, next) => {
    const hostOk = req.headers.host === `127.0.0.1:${port}`;

    const tokenOk = cookie(req.headers.cookie, TOKEN_COOKIE) === options.token;

    if (hostOk && tokenOk) {
      next();
    } else {
      res.status(403).type("text/plain").send("403: only the window of AgentsMD Studio may use this server");
    }
  });

  app.use(express.urlencoded({ extended: true }));

  app.use(express.json({ limit: "50mb" }));

  // every request which failed goes to the log of the main process (./log.ts): what the window was refused
  app.use((req, res, next) => {
    res.on("finish", () => {
      if (res.statusCode >= 400) {
        console.warn(`${req.method} ${req.originalUrl} -> ${res.statusCode}`);
      }
    });

    next();
  });

  app.get("/app/info", (req, res) => {
    res.json({
      version: options.version,
      protocol: options.protocol,
      // for ../ui/homeDir.ts: paths inside of it are written from "~/"
      home: os.homedir(),
      prettier: prettier.version,
      ready: ready(),
      env_file: state.file,
      log_file: options.logFile ?? null,
    });
  });

  // address bar of the window (../ui/UrlBar.tsx): what was typed there -> page to load
  app.post("/app/navigate", async (req, res) => {
    const url = typeof req.body?.url === "string" ? req.body.url : "";

    try {
      const page = await deepLinkToPath(url);

      res.json({ path: page });
    } catch (e) {
      res.status(400).json({ error: (e as Error).message });
    }
  });

  // developer console of the window which asked (footer of the window, ../ui/AppFooter.tsx)
  app.post("/app/console", async (req, res) => {
    await options.openConsole();

    res.json({ opened: true });
  });

  app.post("/app/log/open", async (req, res) => {
    if (options.logFile === undefined) {
      res.status(404).json({ error: "the app has no log file" });

      return;
    }

    await options.openPath(options.logFile);

    res.json({ opened: options.logFile });
  });

  app.get("/app/settings", (req, res) => {
    // fresh from the disk: the file could be edited by hand in the meantime
    state = loadEnv();

    res.json(state);
  });

  app.put("/app/settings", async (req, res) => {
    const values = req.body?.values;

    if (values === null || typeof values !== "object") {
      res.status(400).json({ error: `"values" (object: name of env var -> value) is required` });

      return;
    }

    // before process.env changes: the client still knows the old socket
    await stopMatcher();

    const result = saveEnv(values);

    if (result.problems.length === 0) {
      state = result;

      console.log(`settings saved to ${result.file}`);

      res.json({ saved: true, ...result });
    } else {
      state = loadEnv();

      console.warn(`settings NOT saved, problems:\n  ${result.problems.join("\n  ")}`);

      res.status(422).json({ saved: false, ...result });
    }
  });

  app.post("/app/settings/reveal", async (req, res) => {
    if (fs.existsSync(state.file)) {
      await options.showInFolder(state.file);

      res.json({ revealed: state.file });
    } else {
      // before the first save there is no file to select: its directory (when it exists) is all there is
      const dir = path.dirname(state.file);

      await options.openPath(dir);

      res.json({ revealed: dir });
    }
  });

  app.post("/app/settings/pick-directory", async (req, res) => {
    const current = typeof req.body?.current === "string" ? req.body.current : "";

    const directory = await options.pickDirectory(current);

    res.json({ directory: directory ?? null });
  });

  // native dialog in the place of confirm() of the UI (../ui/askNative.ts): answers when a button is pressed
  app.post("/app/ask", async (req, res) => {
    const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);

    const message = text(req.body?.message);

    if (message === undefined) {
      res.status(400).json({ error: 'param "message" is required' });

      return;
    }

    const ok = await options.ask({
      message,
      detail: text(req.body?.detail),
      ok: text(req.body?.ok),
      cancel: text(req.body?.cancel),
    });

    res.json({ ok });
  });

  // the command line tool lives next to the env file, in the same directory (../ui/CliInstall.tsx)
  app.get("/app/cli", (req, res) => {
    res.json(cliStatus(path.dirname(state.file)));
  });

  app.post("/app/cli/install", (req, res) => {
    try {
      const status = installCli(path.dirname(state.file));

      console.log(`command line tool linked: ${status.link} -> ${status.target}`);

      res.json(status);
    } catch (e) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  app.post("/app/cli/shell", async (req, res) => {
    const shell = typeof req.body?.shell === "string" ? req.body.shell : "";

    const result = await cliShellRun(path.dirname(state.file), shell);

    console.log(`command line tool, code of shell >${shell}< executed: exit code ${result.code}, ${result.output.trim()}`);

    res.json(result);
  });

  app.post("/app/cli/version", async (req, res) => {
    const result = await cliLiveVersion();

    res.json(result);
  });

  app.use("/agents_md", (req, res, next) => {
    if (ready()) {
      agentsMdRouter(req, res, next);
    } else {
      res.status(503).json({ error: "env vars of agents_md are not configured", problems: state.problems });
    }
  });

  app.get("/", (req, res) => {
    if (ready()) {
      res.sendFile(path.join(uiDir, "index.html"));
    } else {
      res.redirect("/settings.html");
    }
  });

  app.get("/settings.html", (req, res) => {
    res.sendFile(path.join(uiDir, "settings.html"));
  });

  app.use("/dist", express.static(path.join(uiDir, "dist")));

  app.use("/vendor", express.static(path.join(uiDir, "vendor")));

  // nothing above answered: no such address. A page (typed into the address bar, an old link) gets the screen
  // "404", everything else (endpoints, files of the UI, fetch of a script) a short json
  app.use((req, res) => {
    const isAsset = ["/app/", "/agents_md/", "/dist/", "/vendor/"].some((prefix) => req.path.startsWith(prefix));

    const isPage = req.method === "GET" && !isAsset && req.accepts(["html", "json"]) === "html";

    if (isPage) {
      res.status(404).sendFile(path.join(uiDir, "notfound.html"));
    } else {
      res.status(404).json({ error: `404: ${req.method} ${req.path} not found` });
    }
  });

  const server = http.createServer(app);

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);

    // port 0: any free one
    server.listen(0, "127.0.0.1", () => resolve());
  });

  port = (server.address() as { port: number }).port;

  return {
    origin: `http://127.0.0.1:${port}`,
    port,
    ready,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
