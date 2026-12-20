/**
 * Deep links of the app: how the command line tool (../cli/agentsmd, typed in any git repository) tells the app
 * what to show. The script only describes the repository it stands in:
 *
 *   agentsmd-studio://project?git=git@github.com:me/app.git&cwd=/Users/me/Workspace/app&md_files=AGENTS.md,CLAUDE.md
 *
 * and everything which needs the configuration of the tool (env vars, matcher) is decided here, inside of the
 * app - so the script needs nothing but git. macOS starts the app when it is not running.
 *
 *   const query = await deepLinkToQuery("agentsmd-studio://project?git=git@github.com:me/app.git&cwd=/Users/me/Workspace/app");
 *   // "t=project&project=github.com%3Ame__app.git"   ->  window loads  <origin>/?<query>
 *
 * project - the one link of the cli (was: cli/new_project.sh of the SPECIAL_web repository):
 *   1. name of the project from the git url (../lib/projectName.ts)
 *   2. matcher knows such a project: tab "Project" of it, end
 *   3. there is a deleted one: restored (cmd "project_restore", with the directory from "cwd"), tab "Project", end
 *   4. otherwise tab "Projects" with the form "New project" filled in (params read by ../ui/ProjectsTab.tsx):
 *      project_dir = "cwd" relative to AGENTS_MD_WORKDIR (outside of it: absolute)
 *   Matcher can't be asked: as in 4 - the UI checks again on its own.
 *
 * Links of the cli of older versions are still understood (somebody has them in notes, or an old copy of the
 * script): new_project = project, open_project = tab "Project" of the name from the git url, registered or not
 * (the tab says "not found" then).
 *
 * Throws Error with a message for the user when the link is not understood.
 *
 * Besides the link of the cli there are addresses of pages of the window: the address bar
 * (../ui/UrlBar.tsx) shows and copies them, ../lib/appLink.ts defines them:
 *
 *   agentsmd-studio://open?t=project&project=github.com:me__app.git
 *   agentsmd-studio://settings#advanced
 *
 * deepLinkToPath() understands all of the above (and what else the address bar accepts: address of the window,
 * a path) and returns the page for the window:
 *
 *   const page = await deepLinkToPath("agentsmd-studio://settings#advanced");   // "/settings.html#advanced"
 *   const page = await deepLinkToPath("agentsmd-studio://project?git=...&cwd=..."); // "/?t=project&project=..."
 */
import path from "node:path";

import os from "node:os";

import { normaliseGitUrl, tildeHome } from "../lib/projectName.ts";

import { matcherRequest } from "../express/lib/matcherClient.ts";

import { getWorkdir } from "../express/lib/projectFile.ts";

import { pageOfLink, PROTOCOL, PROTOCOL_DEV } from "../lib/appLink.ts";

// defined in ../lib/appLink.ts (the UI needs them too), exported from here as before
export { PROTOCOL, PROTOCOL_DEV };

const th = (msg: string) => new Error(`deepLink.ts error: ${msg}`);

export function isDeepLink(value: unknown): value is string {
  return typeof value === "string" && (value.startsWith(`${PROTOCOL}://`) || value.startsWith(`${PROTOCOL_DEV}://`));
}

function projectQuery(name: string): string {
  const params = new URLSearchParams({ t: "project", project: name });

  return params.toString();
}

// "cwd" of the script -> directory of the project the way the form wants it
function projectDir(cwd: string): string {
  const workdir = getWorkdir();

  const relative = path.relative(workdir, cwd);

  const inside = relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);

  return inside ? relative : cwd;
}

async function newProject(params: URLSearchParams): Promise<string> {
  // a repository which is a directory inside of home: always written from "~/"
  const git = tildeHome(params.get("git") ?? "", os.homedir());

  const cwd = params.get("cwd") ?? "";

  const mdFiles = params.get("md_files") ?? "";

  if (!path.isAbsolute(cwd)) {
    throw th(`param "cwd"=>${cwd}< has to be an absolute path of the repository`);
  }

  const name = normaliseGitUrl(git);

  const dir = projectDir(cwd);

  try {
    const found = await matcherRequest({ cmd: "project", name });

    if (found?.project?.name) {
      return projectQuery(name);
    }
  } catch (e) {
    // 404 = no such project, anything else = matcher can't be asked: both go on
  }

  try {
    const restored = await matcherRequest({ cmd: "project_restore", name, project_dir: dir });

    if (restored?.restored === true) {
      return projectQuery(name);
    }
  } catch (e) {}

  const query = new URLSearchParams({ t: "projects", new_project_git: git, project_dir: dir });

  if (mdFiles !== "") {
    query.set("md_files", mdFiles);
  }

  return query.toString();
}

export async function deepLinkToQuery(link: string): Promise<string> {
  let url: URL;

  try {
    url = new URL(link);
  } catch (e) {
    throw th(`not a url: >${link}<`);
  }

  // agentsmd-studio://project?...  ->  host "project"
  const action = url.host || url.pathname.replace(/^\/+/, "");

  if (action === "project" || action === "new_project") {
    return newProject(url.searchParams);
  }

  if (action === "open_project") {
    return projectQuery(normaliseGitUrl(tildeHome(url.searchParams.get("git") ?? "", os.homedir())));
  }

  throw th(`unknown action >${action}< of the link >${link}<, known: project`);
}

// any link / address the app understands -> page of the window: "/?t=..." or "/settings.html#..."
export async function deepLinkToPath(link: string): Promise<string> {
  const text = link.trim();

  const page = pageOfLink(text);

  if (page !== null) {
    return page;
  }

  if (!isDeepLink(text)) {
    throw th(
      `>${link}< is not an address of this app, expected: ${PROTOCOL}://open?..., ${PROTOCOL}://settings, address of the window (http://127.0.0.1:...) or a path (/?t=...)`
    );
  }

  const query = await deepLinkToQuery(text);

  return `/?${query}`;
}
