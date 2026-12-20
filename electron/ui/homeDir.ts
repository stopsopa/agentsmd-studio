/**
 * Home directory of the user, for the browser part of the app - asked once from the main process
 * (GET /app/info, ../main/server.ts) and remembered.
 *
 * Why: a git url which is a directory inside of home is always written from "~/" (tildeHome() of
 * ../lib/projectName.ts), so the name of such a project doesn't carry the name of the user. The form of a project
 * computes the name live while the url is typed, and "/Users/me/x" has to give the same name there as on the
 * server - for that the page has to know what home is.
 *
 *   homeDir();   // "/Users/me"     "": not known (request failed) - urls are then taken as they are typed
 *
 * Synchronous on purpose (the same way as askNative.ts): the callers compute during render, the answer comes
 * from 127.0.0.1 in a millisecond, and it is asked only once.
 */
let home: string | null = null;

export function homeDir(): string {
  if (home === null) {
    home = "";

    try {
      const xhr = new XMLHttpRequest();

      xhr.open("GET", "/app/info", false);

      xhr.send();

      const json = JSON.parse(xhr.responseText);

      if (typeof json?.home === "string") {
        home = json.home;
      }
    } catch (e) {
      console.error("homeDir.ts error: GET /app/info failed", e);
    }
  }

  return home as string;
}
