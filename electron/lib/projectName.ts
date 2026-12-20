/**
 * Name of a project of agents_md: git url of a repository normalised to a form which can be a file name
 * (project is stored as ${AGENTS_MD_STORAGE}/projects/${name}.json, see docs/ENDPOINTS.md "Projects").
 *
 * Pure functions, no node / browser api: used by express (../express/project/) and by the ui (../ui/ProjectsTab.tsx).
 *
 *   normaliseGitUrl("git@github.com:stopsopa/select-component.git")     -> "github.com:stopsopa__select-component.git"
 *   normaliseGitUrl("https://github.com/stopsopa/select-component.git") -> "github.com:stopsopa__select-component.git"
 *   normaliseGitUrl("https://github.com/stopsopa/select-component")     -> "github.com:stopsopa__select-component.git"
 *   normaliseGitUrl("github.com:stopsopa__select-component.git")        -> throws (not a git url)
 *
 * A remote which is a directory of this machine (git clone /path/to/repo - demos, tests, a bare repository on
 * a shared disk) is a git url too. It gets a made up host: "home" when it is written from "~/", "local" otherwise:
 *
 *   normaliseGitUrl("~/origins/app")                  -> "home:origins__app.git"
 *   normaliseGitUrl("/srv/git/app")                   -> "local:srv__git__app.git"
 *   normaliseGitUrl("file:///srv/git/app")            -> the same
 *   denormaliseGitUrl("home:origins__app.git")        -> "~/origins/app"     (both forms, no ".git":
 *   denormaliseGitUrl("local:srv__git__app.git")      -> "/srv/git/app"       git finds "app" and "app.git" from that)
 *
 * A directory inside of the home directory is ALWAYS written from "~/": the name of the project then doesn't
 * carry the name of the user, the same storage works for another user / on another machine. This module doesn't
 * know what home is (pure functions), so whoever takes a url from outside passes it through tildeHome() first:
 *
 *   tildeHome("/Users/me/origins/app", "/Users/me")          -> "~/origins/app"
 *   tildeHome("file:///Users/me/origins/app", "/Users/me")   -> "~/origins/app"
 *   tildeHome("/srv/git/app", "/Users/me")                   -> "/srv/git/app"            (not in home: unchanged)
 *   tildeHome("git@github.com:me/app.git", "/Users/me")      -> the same                  (not a path: unchanged)
 *
 * Callers: ../cli/agentsmd (bash, ${HOME}), ../main/deepLink.ts and ../express/project/post.ts (os.homedir()),
 * the form of a project (../ui/homeDir.ts), repository_id() of the matcher (env var HOME).
 *
 *   denormaliseGitUrl("github.com:stopsopa__select-component.git")          -> "git@github.com:stopsopa/select-component.git"
 *   denormaliseGitUrl("github.com:stopsopa__select-component.git", "ssh")   -> the same
 *   denormaliseGitUrl("github.com:stopsopa__select-component.git", "https") -> "https://github.com/stopsopa/select-component.git"
 *
 *   isProjectName("github.com:stopsopa__select-component.git") -> true
 *   isProjectName("../etc/passwd")                             -> false
 *
 * Steps of normaliseGitUrl():
 *   1. "git@" or "http(s)://" is removed from the beginning
 *   2. host and path are separated with ":" (already the case in the ssh form)
 *   3. "/" at the end is removed, ".git" is added when missing (so both forms of one repository give one name)
 *   4. in every segment of the path each "_" which is NOT a single "_" between two other characters is replaced
 *      with "~" ("~" can't be in a git url segment): after that no segment contains "__" or starts / ends with "_"
 *        __claude -> ~~claude,   a__b -> a~~b,   a_ -> a~,   my_repo -> my_repo (unchanged)
 *   5. segments are joined with "__" (instead of "/")
 *
 *   normaliseGitUrl("git@github.com:stopsopa/__claude.git")              -> "github.com:stopsopa__~~claude.git"
 *
 * Way back (denormaliseGitUrl()): split by "__" -> "/", then "~" -> "_". Unambiguous thanks to step 4.
 * Urls without such "_" (the common case) give exactly the same name as before step 4 existed.
 *
 * LOCAL_HOST ("local") and HOME_HOST ("home") are known also to repository_id() of ../matcher/src/propagate.rs and ../cli/matcher.sh.
 *
 * normaliseGitUrl() has a copy in bash: agents_md_project_name() of ../cli/lib.sh (scripts of "ai agents_md").
 * The way back has copies too: ../cli/matcher.sh (GIT_PATH) and repository_id() of ../matcher/src/propagate.rs.
 * KEEP ALL IN SYNC.
 */

export type GitUrlForm = "ssh" | "https";

const HOST = /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/;

const SEGMENT = /^[A-Za-z0-9._-]+$/;

const NAME = /^[A-Za-z0-9.-]+:[A-Za-z0-9._~-]+\.git$/;

// made up hosts of a repository which is a directory of this machine: anywhere / inside of the home directory
export const LOCAL_HOST = "local";

export const HOME_HOST = "home";

// a path inside of the directory `home` -> the same written from "~/", anything else is returned as it came
export function tildeHome(url: string, home: string): string {
  const trimmed = String(url ?? "").trim();

  const base = String(home ?? "").replace(/\/+$/, "");

  const file = trimmed.replace(/^file:\/\/(?=\/)/, "");

  if (base !== "" && file.startsWith(`${base}/`)) {
    return `~${file.slice(base.length)}`;
  }

  return trimmed;
}

export function normaliseGitUrl(url: string): string {
  const trimmed = String(url ?? "").trim();

  // directory of this machine: ~/path, /abs/path or file:///abs/path
  const home = trimmed.match(/^~\/+([^/].*)$/);

  const local = home ?? trimmed.match(/^(?:file:\/\/)?\/+([^/].*)$/);

  // ssh: git@host:path, https: http(s)://host/path
  const match =
    local === null
      ? (trimmed.match(/^git@([^:/]+):(.+)$/) ?? trimmed.match(/^https?:\/\/([^:/]+)\/(.+)$/))
      : [trimmed, home === null ? LOCAL_HOST : HOME_HOST, local[1]];

  if (match === null) {
    throw new Error(
      `>${trimmed}< is not a git url, expected git@github.com:owner/repo.git, https://github.com/owner/repo.git or a path of a repository of this machine (/abs/path, ~/path)`
    );
  }

  const host = match[1];

  if (!HOST.test(host)) {
    throw new Error(`git url >${trimmed}<: not allowed characters in the host >${host}<`);
  }

  let path = match[2].replace(/\/+$/, "");

  if (!path.endsWith(".git")) {
    path += ".git";
  }

  const segments = path.split("/");

  for (const segment of segments) {
    if (!SEGMENT.test(segment) || segment === "." || segment === "..") {
      throw new Error(`git url >${trimmed}<: not allowed segment >${segment}< (allowed characters: A-Z a-z 0-9 . _ -)`);
    }
  }

  return `${host}:${segments.map(encodeSegment).join("__")}`;
}

// every "_" except a single one between two other characters -> "~" (step 4 above)
function encodeSegment(segment: string): string {
  return segment.replace(/_+/g, (run, offset: number) => {
    if (run.length === 1 && offset > 0 && offset + 1 < segment.length) {
      return run;
    }

    return "~".repeat(run.length);
  });
}

// is it something normaliseGitUrl() returns - safe to be used as a file name (no "/", never "." or "..")
export function isProjectName(name: unknown): name is string {
  return typeof name === "string" && NAME.test(name);
}

export function denormaliseGitUrl(name: string, form: GitUrlForm = "ssh"): string {
  if (!isProjectName(name)) {
    throw new Error(`>${name}< is not a name of a project, expected form: github.com:owner__repo.git`);
  }

  const cut = name.indexOf(":");

  const host = name.slice(0, cut);

  const path = name
    .slice(cut + 1)
    .split("__")
    .join("/")
    .replace(/~/g, "_");

  if (host === LOCAL_HOST) {
    return `/${path.replace(/\.git$/, "")}`;
  }

  if (host === HOME_HOST) {
    return `~/${path.replace(/\.git$/, "")}`;
  }

  if (form === "https") {
    return `https://${host}/${path}`;
  }

  return `git@${host}:${path}`;
}
