/**
 * Address bar of the window, the same on every screen (the UI: agents_md.entry.tsx, Setup / Settings:
 * settings.entry.tsx). Always visible at the top edge of the window, on its whole width:
 *
 *   [<][>]  [ agentsmd-studio://open?t=project&project=github.com:me__app.git                 ][reload][copy]
 *
 * What it shows: the page the window is on, as a link of the protocol of the app (../lib/appLink.ts) - not the
 * real address of the window (http://127.0.0.1:<random port>/...), which works nowhere else. The link does:
 * terminal (open "agentsmd-studio://..."), another launch of the app, this bar.
 *
 * Behaviour, the one of the address bar of a browser:
 *   - [<] [>] back / forward in the history of the window (history.back() / forward()): gcp-css "button-group",
 *     primary, "gcp-small". Disabled when there is nowhere to go: Navigation API of the browser
 *     (navigation.canGoBack / canGoForward, event "currententrychange")
 *   - follows the page: every change of the url (tabs, filters - history.pushState / replaceState, back / forward,
 *     hash) is in the input at once. Not while it is edited: what is typed stays
 *   - first click selects the whole address, next click puts the cursor (edit). ⌘L: focus + select
 *   - Enter: goes to the typed / pasted address. Accepted: links of the app (also the "project" link
 *     of the cli), address of the window, a path ("/?t=tags"). The main process turns it into a page
 *     (POST /app/navigate, ../main/server.ts). Not understood: red input + the reason under it
 *   - Esc, or leaving the input: back to the address of the page
 *   - [reload] (icon of an arrow going round, Icons.tsx), glued between the input and [copy]: loads the page the
 *     window is on again (location.reload()). What was typed in the input and not confirmed with Enter is dropped
 *   - [copy] (icon of two sheets, Icons.tsx), glued to the input: address to the clipboard, tooltip "copied" under the button
 *     ("popover-react-tooltip" skill)
 */
import React, { useEffect, useId, useRef, useState } from "react";

import { linkOfPage } from "../lib/appLink.ts";

import { ArrowLeftIcon, ArrowRightIcon, CopyIcon, ReloadIcon } from "./Icons.tsx";

// placement of the tooltips next to their anchor ("popover-react-tooltip" skill)
import "../vendor/popover/popover.css";

import "./UrlBar.css";

/**
 * The browser has no event for history.pushState() / replaceState(): both are wrapped once, here, and announce
 * themselves with this event.
 */
const CHANGE_EVENT = "app_urlbar_change";

for (const method of ["pushState", "replaceState"] as const) {
  const original = window.history[method];

  window.history[method] = function (this: History, ...args: Parameters<History["pushState"]>) {
    original.apply(this, args);

    window.dispatchEvent(new Event(CHANGE_EVENT));
  };
}

/**
 * Navigation API (https://developer.mozilla.org/en-US/docs/Web/API/Navigation): the only way to ask whether the
 * history of the window has an entry before / after the current one. Newer than the types of the DOM.
 */
type NavigationApi = EventTarget & { canGoBack: boolean; canGoForward: boolean };

const navigation = (window as unknown as { navigation?: NavigationApi }).navigation;

// without the Navigation API: both buttons always enabled
const canGo = () => ({ back: navigation?.canGoBack ?? true, forward: navigation?.canGoForward ?? true });

const pageNow = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;

// popover shown next to the given element for a moment
function flash(popover: HTMLElement | null, source: HTMLElement, ms: number): ReturnType<typeof setTimeout> | null {
  if (!popover) {
    return null;
  }

  if (popover.matches(":popover-open")) {
    popover.hidePopover();
  }

  // "source" of showPopover() is newer than the types of the DOM
  (popover as any).showPopover({ source });

  return setTimeout(() => {
    if (popover.matches(":popover-open")) {
      popover.hidePopover();
    }
  }, ms);
}

export default function UrlBar() {
  // protocol of the links of this instance (GET /app/info), null: not known yet
  const [protocol, setProtocol] = useState<string | null>(null);

  // page the window is on: "/?t=project&project=...". Only its change matters (render), the link below is built
  // from window.location
  const [, setPage] = useState(pageNow);

  // null: not edited, the input follows the page
  const [text, setText] = useState<string | null>(null);

  // why the typed address was refused
  const [error, setError] = useState("");

  const [copyTip, setCopyTip] = useState("copied");

  // is there a page to go back / forward to
  const [can, setCan] = useState(canGo);

  const input = useRef<HTMLInputElement | null>(null);

  const copyTipEl = useRef<HTMLSpanElement | null>(null);

  const errorTipEl = useRef<HTMLSpanElement | null>(null);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // had the input focus before the press of the mouse: the first click selects, the next one edits
  const wasFocused = useRef(false);

  const id = useId();

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/app/info");

        const json = await res.json();

        setProtocol(json.protocol);
      } catch (e) {
        console.error("UrlBar.tsx error: GET /app/info failed", e);
      }
    }

    load();
  }, []);

  useEffect(() => {
    const changed = () => {
      setPage(pageNow());

      setCan(canGo());
    };

    // ⌘L: the shortcut of the address bar of browsers
    const key = (e: KeyboardEvent) => {
      if (e.metaKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "l") {
        e.preventDefault();

        input.current?.focus();

        input.current?.select();
      }
    };

    window.addEventListener(CHANGE_EVENT, changed);

    window.addEventListener("popstate", changed);

    window.addEventListener("hashchange", changed);

    window.addEventListener("keydown", key);

    // current entry of the history changed (any navigation, back / forward included)
    navigation?.addEventListener("currententrychange", changed);

    return () => {
      navigation?.removeEventListener("currententrychange", changed);

      window.removeEventListener(CHANGE_EVENT, changed);

      window.removeEventListener("popstate", changed);

      window.removeEventListener("hashchange", changed);

      window.removeEventListener("keydown", key);
    };
  }, []);

  const link =
    protocol === null
      ? ""
      : linkOfPage(protocol, {
          pathname: window.location.pathname,
          search: window.location.search,
          hash: window.location.hash,
        });

  const value = text === null ? link : text;

  function show(popover: HTMLElement | null, source: HTMLElement, ms: number) {
    if (timer.current) {
      clearTimeout(timer.current);
    }

    timer.current = flash(popover, source, ms);
  }

  async function go() {
    const el = input.current;

    if (!el) {
      return;
    }

    try {
      const res = await fetch("/app/navigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: value }),
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || `status ${res.status}`);
      }

      el.blur();

      if (json.path === pageNow()) {
        window.location.reload();
      } else {
        // only the hash differs: no load, "hashchange" (the page and this bar listen to it)
        window.location.assign(json.path);
      }
    } catch (e) {
      setError(String((e as Error)?.message || e));

      show(errorTipEl.current, el, 8000);
    }
  }

  async function copy(button: HTMLButtonElement) {
    try {
      await navigator.clipboard.writeText(value);

      setCopyTip("copied");

      show(copyTipEl.current, button, 1200);
    } catch (e) {
      setCopyTip(`can't copy: ${(e as Error).message}`);

      show(copyTipEl.current, button, 6000);
    }
  }

  return (
    <div className="app_urlbar" data-testid="app-urlbar">
      {/* gcp-css: "button-group" of two primary buttons, "gcp-small". Icon only: the name is in aria-label */}
      <div className="gcp-css gcp-small button-group app_urlbar_history">
        <button
          type="button"
          disabled={!can.back}
          onClick={() => window.history.back()}
          aria-label="back"
          data-testid="app-urlbar-back"
        >
          <ArrowLeftIcon />
        </button>
        <button
          type="button"
          disabled={!can.forward}
          onClick={() => window.history.forward()}
          aria-label="forward"
          data-testid="app-urlbar-forward"
        >
          <ArrowRightIcon />
        </button>
      </div>
      <input
        ref={input}
        type="text"
        value={value}
        spellCheck={false}
        autoComplete="off"
        aria-label="address of this page"
        aria-invalid={error === "" ? undefined : true}
        data-testid="app-urlbar-input"
        onChange={(e) => {
          setText(e.target.value);

          setError("");
        }}
        onMouseDown={(e) => {
          wasFocused.current = document.activeElement === e.currentTarget;
        }}
        onClick={(e) => {
          const el = e.currentTarget;

          // first click and nothing was selected by dragging: the whole address. Next click: the cursor stays
          if (!wasFocused.current && el.selectionStart === el.selectionEnd) {
            el.select();
          }
        }}
        onFocus={() => setText(link)}
        onBlur={() => {
          setText(null);

          setError("");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();

            go();
          }

          if (e.key === "Escape") {
            e.currentTarget.blur();
          }
        }}
      />
      {/* icon only: the name of the button is in aria-label */}
      <button
        type="button"
        className="app_urlbar_reload"
        onClick={() => window.location.reload()}
        aria-label="reload this page"
        data-testid="app-urlbar-reload"
      >
        <ReloadIcon />
      </button>
      {/* icon only: the name of the button is in aria-label */}
      <button
        type="button"
        onClick={(e) => copy(e.currentTarget)}
        aria-label="copy the address"
        data-testid="app-urlbar-copy"
      >
        <CopyIcon />
      </button>
      <span
        id={`${id}copy`}
        ref={copyTipEl}
        data-popover
        className="bottom-right app_urlbar_tip"
        data-testid="app-urlbar-copy-tip"
        {...{ popover: "hint" }}
      >
        {copyTip}
      </span>
      <span
        id={`${id}error`}
        ref={errorTipEl}
        data-popover
        className="bottom-left app_urlbar_tip app_urlbar_tip_error"
        data-testid="app-urlbar-error"
        {...{ popover: "hint" }}
      >
        {error}
      </span>
    </div>
  );
}
