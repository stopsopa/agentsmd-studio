/**
 * Address of a page of the app: what the address bar at the top of the window (../ui/UrlBar.tsx) shows, copies
 * and accepts.
 *
 * The window is a page of a local server: http://127.0.0.1:<port>/?t=project&project=... - but that address is
 * worth nothing outside of the running app (the port is random on every start, the server refuses everybody but
 * the window). So a page is presented as a link of the protocol of the app, which works from anywhere (terminal:
 * open "agentsmd-studio://...", another launch of the app, a note):
 *
 *   page of the window                           link
 *   /?t=project&project=github.com:me__app.git   agentsmd-studio://open?t=project&project=github.com:me__app.git
 *   /settings.html#advanced                      agentsmd-studio://settings#advanced
 *   /other/page?x=1                              agentsmd-studio://open/other/page?x=1
 *
 *   linkOfPage("agentsmd-studio", { pathname: "/settings.html", search: "", hash: "#advanced" });
 *   // "agentsmd-studio://settings#advanced"
 *
 *   pageOfLink("agentsmd-studio://settings#advanced");      // "/settings.html#advanced"
 *   pageOfLink("http://127.0.0.1:51234/?t=tags");           // "/?t=tags"   (address of the window, any port)
 *   pageOfLink("?t=tags");                                  // "/?t=tags"
 *   pageOfLink("agentsmd-studio://open_project?git=...");   // null: not an address of a page, needs
 *                                                           //       ../main/deepLink.ts (matcher, env vars)
 *
 * Pure functions, nothing of node or of the browser: used by the UI (bundled) and by the main process.
 */
export const PROTOCOL = "agentsmd-studio";

// the instance started from the sources (xx dev) answers to its own protocol, not to the one of the installed app
export const PROTOCOL_DEV = "agentsmd-studio-dev";

const SETTINGS_PAGE = "/settings.html";

export type Page = {
  // "/settings.html"
  pathname: string;
  // "" or "?t=project"
  search: string;
  // "" or "#advanced"
  hash: string;
};

export function linkOfPage(protocol: string, page: Page): string {
  const tail = `${page.search}${page.hash}`;

  if (page.pathname === SETTINGS_PAGE) {
    return `${protocol}://settings${tail}`;
  }

  const pathname = page.pathname === "/" ? "" : page.pathname;

  return `${protocol}://open${pathname}${tail}`;
}

// what was typed / pasted -> page of the window ("/..."), null when it is not an address of a page
export function pageOfLink(input: string): string | null {
  const text = input.trim();

  if (text.startsWith("/") && !text.startsWith("//")) {
    return text;
  }

  if (text.startsWith("?")) {
    return `/${text}`;
  }

  let url: URL;

  try {
    url = new URL(text);
  } catch (e) {
    return null;
  }

  const tail = `${url.search}${url.hash}`;

  // address of the window itself, also of an earlier launch (other port)
  if (url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost")) {
    return `${url.pathname}${tail}`;
  }

  if (url.protocol === `${PROTOCOL}:` || url.protocol === `${PROTOCOL_DEV}:`) {
    if (url.host === "open") {
      return `${url.pathname === "" ? "/" : url.pathname}${tail}`;
    }

    if (url.host === "settings") {
      return `${SETTINGS_PAGE}${tail}`;
    }
  }

  return null;
}
