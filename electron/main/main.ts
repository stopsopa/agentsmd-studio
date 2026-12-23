/**
 * Main process of AgentsMD Studio (entry of electron, "main" of package.json). Executed by electron directly as
 * TypeScript (native type stripping of its node), nothing is compiled / bundled for this process.
 *
 * The app is a window around what used to be a page of a dev server (docs/CONTEXT.md): ./server.ts serves ../ui
 * and the /agents_md endpoints of ../express on a random port of 127.0.0.1, the window loads it.
 *
 * Steps:
 *   1. one instance only: a second start (also a deep link opened while the app runs) is handed to the first one
 *   2. protocol agentsmd-studio:// is registered (./deepLink.ts, links come from the cli: ../cli/agentsmd)
 *   3. server is started (./server.ts) - it loads the env vars (./env.ts)
 *   4. cookie with the token of this launch is put into the session (guard of ./server.ts), window is opened:
 *      env vars good -> the UI, otherwise the server redirects to the Setup screen (/settings.html)
 *   5. deep link which came in the meantime (or started the app) is opened
 *   quit: the matcher process is stopped - the next start (maybe of an updated app) starts a fresh binary
 *
 * Started from the sources (xx dev) it is a separate world: protocol agentsmd-studio-dev://, and xx dev gives it
 * its own env file (AGENTSMD_STUDIO_ENV_FILE), so it never shares the socket of matcher with the installed app.
 * A deep link can be given to it also as an argument:  electron . "agentsmd-studio-dev://project?git=...&cwd=..."
 */
import crypto from "node:crypto";
import path from "node:path";

import { fileURLToPath } from "node:url";

import { app, BrowserWindow, dialog, Menu, screen, session, shell, type MenuItemConstructorOptions } from "electron";

import { matcherKill } from "../express/lib/matcherClient.ts";

import { deepLinkToPath, isDeepLink, PROTOCOL, PROTOCOL_DEV } from "./deepLink.ts";

import { pageOfLink } from "../lib/appLink.ts";

import { quitOnClose } from "./env.ts";

import { initLog, logFilePath } from "./log.ts";

import { startServer, TOKEN_COOKIE, type Server } from "./server.ts";

import { loadWindowState, saveWindowState, MIN_HEIGHT, MIN_WIDTH } from "./windowState.ts";

// first thing: from here everything printed by the main process (and every crash of it) is also in the log file
// ~/Library/Logs/<name of the app>/main.log
initLog(path.join(app.getPath("logs"), "main.log"));

const protocol = app.isPackaged ? PROTOCOL : PROTOCOL_DEV;

let server: Server | undefined;

let win: BrowserWindow | undefined;

// deep link which came before the window was ready
let pendingLink: string | undefined = process.argv.find(isDeepLink);

// size and position of the main window of the previous launch (./windowState.ts)
const windowStateFile = path.join(app.getPath("userData"), "window-state.json");

function createWindow(query = ""): BrowserWindow {
  const displays = screen.getAllDisplays().map((display) => display.workArea);

  // the way the window was left the last time, first launch: 1500 x 1000 in the middle of the screen
  const state = loadWindowState(windowStateFile, { width: 1500, height: 1000 }, displays);

  const created = new BrowserWindow({
    ...state.bounds,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    title: app.getName(),
    webPreferences: {
      // the UI is a plain web page talking to ./server.ts, it needs nothing of node / electron
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  // links: of the app (CMD + click on a tab ...) -> another window of the app, anything else -> browser of the system
  created.webContents.setWindowOpenHandler(({ url }) => {
    if (server !== undefined && url.startsWith(`${server.origin}/`)) {
      return { action: "allow" };
    }

    shell.openExternal(url);

    return { action: "deny" };
  });

  created.webContents.on("will-navigate", (event, url) => {
    if (server === undefined || !url.startsWith(`${server.origin}/`)) {
      event.preventDefault();

      shell.openExternal(url);
    }
  });

  if (state.maximized) {
    created.maximize();
  }

  // getNormalBounds(): size of the window when it is not maximized / fullscreen - that one is restored, with the
  // flag "maximized" next to it. Fullscreen is not remembered: the next launch starts as a normal window
  function remember() {
    if (created.isDestroyed() || created.isMinimized()) {
      return;
    }

    try {
      saveWindowState(windowStateFile, { ...created.getNormalBounds(), maximized: created.isMaximized() });
    } catch (e) {
      console.error(`main.ts error: can't save the state of the window to >${windowStateFile}<`, e);
    }
  }

  // resizing / moving fires many events per second: saved once, half a second after the last one
  let rememberTimer: ReturnType<typeof setTimeout> | undefined;

  function rememberLater() {
    clearTimeout(rememberTimer);

    rememberTimer = setTimeout(remember, 500);
  }

  created.on("resize", rememberLater);

  created.on("move", rememberLater);

  // the window is still there: the last word, also when the app quits before the timer
  created.on("close", () => {
    clearTimeout(rememberTimer);

    remember();
  });

  created.on("closed", () => {
    if (win === created) {
      win = undefined;
    }
  });

  created.loadURL(`${server!.origin}/${query === "" ? "" : `?${query}`}`);

  return created;
}

// main window, created when it was closed (macOS: the app lives without windows)
function mainWindow(): BrowserWindow {
  if (win === undefined) {
    win = createWindow();
  }

  if (win.isMinimized()) {
    win.restore();
  }

  win.show();

  win.focus();

  return win;
}

async function openDeepLink(link: string) {
  if (server === undefined) {
    pendingLink = link;

    return;
  }

  const target = mainWindow();

  // env vars not configured yet: nothing to open a project with, the Setup screen is already there.
  // Addresses of pages (agentsmd-studio://settings ...) need no configuration: the server decides what to show
  if (pageOfLink(link) === null && !server.ready()) {
    return;
  }

  try {
    const page = await deepLinkToPath(link);

    await target.loadURL(`${server.origin}${page}`);
  } catch (e) {
    // ERR_ABORTED (-3): not a failure of the link. The promise of loadURL() rejects on any aborted load of the
    // window, also on the one this navigation replaced: app started by the link, the first page of the just
    // created window (createWindow()) is still loading when the page of the link takes over
    // errno too: for the replaced load chromium gives no description of the error, then code is "" and the
    // message starts with "(-3) loading ..." - only the number says it was an abort
    const failure = e as NodeJS.ErrnoException;

    if (failure.code === "ERR_ABORTED" || failure.errno === -3) {
      return;
    }

    dialog.showErrorBox("Can't open the link", `${link}\n\n${(e as Error).message}`);
  }
}

function openSettings() {
  mainWindow().loadURL(`${server!.origin}/settings.html`);
}

/**
 * Developer console (DevTools of chromium) of the focused window, in a separate window: console of the UI with its
 * errors, network tab with every request to the server and its answer. Menu View, Alt + Cmd + I, footer of the window.
 */
/**
 * Question with two buttons in a native dialog (sheet of the window). The one dialog of the app for "are you
 * sure": not saved changes of the UI, asked from two sides:
 *   - the UI itself, in the place of confirm() (../ui/askNative.ts -> POST /app/ask of ./server.ts): ask()
 *   - leaving a page which refuses to be left (handler of "beforeunload"): askSync(), see "will-prevent-unload"
 * The button which refuses is the default one (Enter) and the answer of Esc.
 *
 * AGENTSMD_STUDIO_DIALOG_ANSWER=ok|cancel: no dialog, that answer at once - for automated checks of the app,
 * where nobody can press a button of a native dialog.
 */
type Question = { message: string; detail?: string; ok?: string; cancel?: string };

const questionOptions = (question: Question) => ({
  type: "warning" as const,
  message: question.message,
  detail: question.detail,
  // 0: agrees, 1: refuses
  buttons: [question.ok ?? "OK", question.cancel ?? "Cancel"],
  defaultId: 1,
  cancelId: 1,
});

const forcedAnswer = () => {
  const forced = process.env.AGENTSMD_STUDIO_DIALOG_ANSWER;

  return forced === "ok" || forced === "cancel" ? forced === "ok" : undefined;
};

async function ask(question: Question): Promise<boolean> {
  const forced = forcedAnswer();

  if (forced !== undefined) {
    return forced;
  }

  const target = BrowserWindow.getFocusedWindow() ?? mainWindow();

  const result = await dialog.showMessageBox(target, questionOptions(question));

  return result.response === 0;
}

function askSync(target: BrowserWindow | null, question: Question): boolean {
  const forced = forcedAnswer();

  if (forced !== undefined) {
    return forced;
  }

  const options = questionOptions(question);

  const response = target === null ? dialog.showMessageBoxSync(options) : dialog.showMessageBoxSync(target, options);

  return response === 0;
}

/**
 * A page with not saved changes refuses to be left (handler of "beforeunload": MdFileEditor.tsx,
 * SnippetEditor.tsx). A browser asks "Leave site?" then - electron shows nothing and just stays: reload, the
 * address bar, links to Settings, closing the window and quitting the app all silently do nothing.
 * So the question is asked here, for every window of the app (also the ones opened with CMD + click):
 * "Leave" -> event.preventDefault(), which in this event means "ignore the refusal of the page".
 */
app.on("web-contents-created", (event, contents) => {
  contents.on("will-prevent-unload", (unloadEvent) => {
    const leave = askSync(BrowserWindow.fromWebContents(contents), {
      message: "Changes are not saved",
      detail: "This page has changes which are not saved. Leave anyway? The changes will be lost.",
      ok: "Leave",
      cancel: "Stay",
    });

    if (leave) {
      unloadEvent.preventDefault();
    }
  });
});

function openConsole() {
  const target = BrowserWindow.getFocusedWindow() ?? mainWindow();

  target.webContents.openDevTools({ mode: "detach" });
}

// log of the main process (./log.ts) in the default application of the system for *.log (Console.app)
function openLogFile() {
  const file = logFilePath();

  if (file !== undefined) {
    shell.openPath(file);
  }
}

// installing of the command line tool is a part of the screen Settings (tab "Advanced", ../ui/CliInstall.tsx):
// there is room there for what a dialog can't show - the lines for zsh / bash to copy, state of the link
function installCommandLineTool() {
  mainWindow().loadURL(`${server!.origin}/settings.html#advanced`);
}

function buildMenu() {
  const template: MenuItemConstructorOptions[] = [
    {
      label: app.getName(),
      submenu: [
        { role: "about" },
        { type: "separator" },
        { label: "Settings...", accelerator: "CmdOrCtrl+,", click: openSettings },
        { label: "Install command line tool...", click: installCommandLineTool },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { type: "separator" },
        { label: "Developer console", accelerator: "Alt+CmdOrCtrl+I", click: openConsole },
        { label: "Open log file", accelerator: "Alt+CmdOrCtrl+L", click: openLogFile },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    { role: "windowMenu" },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function start() {
  // started from the sources there is no bundle with icon.icns: the Dock would show the icon of electron
  if (!app.isPackaged && app.dock !== undefined) {
    app.dock.setIcon(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "resources", "icon.png"));
  }

  const token = crypto.randomBytes(32).toString("hex");

  server = await startServer({
    version: app.getVersion(),
    protocol,
    token,
    openPath: (file) => shell.openPath(file),
    showInFolder: (file) => shell.showItemInFolder(file),
    openConsole,
    ask,
    logFile: logFilePath(),
    pickDirectory: async (current) => {
      const result = await dialog.showOpenDialog({
        defaultPath: current === "" ? undefined : current,
        properties: ["openDirectory", "createDirectory"],
      });

      return result.canceled ? undefined : result.filePaths[0];
    },
  });

  await session.defaultSession.cookies.set({
    url: server.origin,
    name: TOKEN_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "strict",
  });

  console.log(`server: ${server.origin}, env vars ready: ${server.ready()}, version: ${app.getVersion()}, packaged: ${app.isPackaged}`);

  buildMenu();

  mainWindow();

  if (pendingLink !== undefined) {
    const link = pendingLink;

    pendingLink = undefined;

    await openDeepLink(link);
  }
}

if (app.requestSingleInstanceLock()) {
  if (app.isPackaged) {
    app.setAsDefaultProtocolClient(protocol);
  } else {
    // started as "electron <dir of the app>": the system has to start it the same way for a link
    app.setAsDefaultProtocolClient(protocol, process.execPath, [path.resolve(process.argv[1] ?? ".")]);
  }

  // macOS: link opened while the app runs, or the one which started it (then it comes before "ready")
  app.on("open-url", (event, url) => {
    event.preventDefault();

    openDeepLink(url);
  });

  // second start of the app: its arguments come here, that process ends
  app.on("second-instance", (event, argv) => {
    const link = argv.find(isDeepLink);

    if (link === undefined) {
      if (server !== undefined) {
        mainWindow();
      }
    } else {
      openDeepLink(link);
    }
  });

  app.on("activate", () => {
    if (server !== undefined) {
      mainWindow();
    }
  });

  // closing the window ends the app (also on mac, where apps usually stay in the Dock): nothing of it is
  // useful without the window, and quitting stops the matcher process and the local server.
  // Can be switched off: Settings, tab "Advanced" (AGENTS_MD_APP_QUIT_ON_CLOSE of ./env.ts) - then the mac way,
  // the app stays in the Dock and "activate" above opens the window again
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin" || quitOnClose()) {
      app.quit();
    }
  });

  let stopped = false;

  // matcher would stop on its own after its keep alive, but an updated app must not meet the old binary
  app.on("before-quit", (event) => {
    if (stopped || server === undefined || !server.ready()) {
      return;
    }

    event.preventDefault();

    stopped = true;

    matcherKill()
      .catch(() => {})
      .finally(() => app.quit());
  });

  app.whenReady().then(start);
} else {
  app.quit();
}
