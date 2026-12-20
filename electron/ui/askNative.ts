/**
 * Question with two buttons in a native dialog of the system (sheet of the window), asked from the UI - in the
 * place of window.confirm():
 *
 *   if (askNative({ message: "AGENTS.md has changes which are not saved", detail: "Leave anyway?", ok: "Leave", cancel: "Stay" })) {
 *     ... the user pressed "Leave"
 *   }
 *
 * Why not confirm(): in a browser it is the box "<host> says ... [Cancel] [OK]". Electron has its own, poorer
 * version of it: no title of the app in it, buttons can't be named, and it looks different than the dialog the
 * main process shows when a page with not saved changes is left (main.ts "will-prevent-unload"). Here all of
 * them are one dialog (main.ts ask()): the same look, buttons named after what they do, "Stay" as the default.
 *
 * Synchronous on purpose, as confirm() is: the places which ask (event "navigate" of the Navigation API in
 * MdFileEditor.tsx) have to answer before they return - preventDefault() later is too late. So: synchronous
 * XMLHttpRequest to POST /app/ask (../main/server.ts), which answers when the user presses a button. The page
 * is frozen in the meantime, exactly as with confirm().
 *
 * Can't ask (request failed): falls back to window.confirm(), a question is never skipped.
 */
export type Question = {
  // bold line of the dialog: what happened
  message: string;
  // smaller text under it: the question
  detail?: string;
  // label of the button which agrees, default "OK"
  ok?: string;
  // label of the button which refuses (also Esc), default "Cancel"
  cancel?: string;
};

export function askNative(question: Question): boolean {
  try {
    const request = new XMLHttpRequest();

    // false: synchronous
    request.open("POST", "/app/ask", false);

    request.setRequestHeader("Content-Type", "application/json");

    request.send(JSON.stringify(question));

    if (request.status === 200) {
      return JSON.parse(request.responseText).ok === true;
    }

    console.error(`askNative.ts error: POST /app/ask answered ${request.status}`, request.responseText);
  } catch (e) {
    console.error("askNative.ts error: POST /app/ask failed", e);
  }

  return window.confirm([question.message, question.detail].filter(Boolean).join("\n\n"));
}
