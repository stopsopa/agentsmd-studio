# URL bar

The address bar at the top of the window of AgentsMD Studio: an input on the whole width with two buttons glued
to its right edge: reload and copy. It shows where the window is, follows every navigation, and takes a typed or pasted address
and goes there on Enter - the way the address bar of a browser does.

```
┌───────────────────────────────────────────────────────────────────────────────────────┬────┬────┐
│ agentsmd-studio://open?t=project&project=github.com:me__app.git                       │ ↻  │ ⧉  │
└───────────────────────────────────────────────────────────────────────────────────────┴────┴────┘
  ^ on the left of the input: [←][→] back / forward
  AgentsMD Studio  [copy] [open in IDE]  git  ● matcher                                    settings
```

It is "simulated": Electron has no address bar. The window is a Chromium page without any browser chrome, so the
bar is a React component of the page itself.

## What it shows: a link, not the real url

The window really is on `http://127.0.0.1:<port>/?t=project&project=...` - a page of the local express server the
main process starts. That url is useless outside of the running app: the port is random on every start, and the
server answers 403 to everybody but the window (header `Host` + a cookie with the token of the launch).

So the bar translates the page into a link of the protocol of the app, which the system can open from anywhere
(terminal `open "agentsmd-studio://..."`, a note, another launch of the app):

| page of the window | shown in the bar |
| --- | --- |
| `/` | `agentsmd-studio://open` |
| `/?t=project&project=github.com:me__app.git` | `agentsmd-studio://open?t=project&project=github.com:me__app.git` |
| `/settings.html#advanced` | `agentsmd-studio://settings#advanced` |
| `/other/page?x=1` | `agentsmd-studio://open/other/page?x=1` |

Query and hash are copied as they are, so everything the UI keeps in the url (tab, project, filters) is in the
link. An instance started from the sources (`xx dev`) shows `agentsmd-studio-dev://...`: it has its own protocol,
so its links don't open the installed app.

## Behaviour

| action | result |
| --- | --- |
| navigating the app (tabs, filters, back / forward, links) | the input changes at once |
| `←` / `→` buttons on the left | back / forward in the history of the window. Disabled (dimmed) when there is no page in that direction |
| first click into the input | the whole address is selected |
| next click | the cursor is placed, the address can be edited |
| dragging with the mouse on the first click | that selection stays (it is not replaced by "select all") |
| `⌘L` | focus + select all |
| typing | the input stops following the page until it is left |
| `Enter` | goes to the typed address. The same address as the current one: reload |
| address not understood | red input, the reason in a red tooltip under it (8 s), nothing is loaded |
| `Esc`, or leaving the input | back to the address of the page |
| reload button (on the left of copy) | the page the window is on is loaded again (`location.reload()`), as `⌘R` of a browser. An address typed and not confirmed with Enter is dropped: the input goes back to the address of the page |
| copy button | what the input shows goes to the clipboard, dark tooltip "copied" under the button for 1.2 s. Clipboard refused: the tooltip says why |

Accepted on Enter:

| typed | goes to |
| --- | --- |
| `agentsmd-studio://open?t=tags`, `agentsmd-studio://settings#advanced` (also `agentsmd-studio-dev://`) | that page |
| `agentsmd-studio://project?git=...&cwd=...` (link of the cli `agentsmd`; `new_project` / `open_project` of older versions too) | tab "Project" of that repository, or the form "New project" when it is not a project yet |
| `http://127.0.0.1:51234/?t=tags`, `http://localhost:...` (address of the window, any port - also of an earlier launch) | `/?t=tags` |
| `/settings.html#advanced`, `?t=tags` | that path |
| anything else (`https://github.com/...`, plain text) | refused |

A well formed address of something which doesn't exist is not refused: see "404" below.

## Files

| file | role |
| --- | --- |
| `electron/lib/appLink.ts` | pure functions `linkOfPage()` (page -> link) and `pageOfLink()` (link -> page), names of both protocols. Used by the UI (bundled by esbuild) and by the main process. Tests: `appLink.test.ts` |
| `electron/ui/UrlBar.tsx` + `UrlBar.css` | the component and its look |
| `electron/ui/Icons.tsx` | `ReloadIcon` (arrow going round), `CopyIcon` (two sheets), the same one the path lines of the UI use (`FileLine.tsx`) |
| `electron/ui/shell.css` | `--app-urlbar-height: 38px` and `padding-top` of `body`, so the fixed bar covers nothing |
| `electron/ui/index.html`, `settings.html` | `<div id="app_urlbar"></div>`, first element of `<body>` |
| `electron/ui/agents_md.entry.tsx`, `settings.entry.tsx` | `createRoot(document.getElementById("app_urlbar")!).render(<UrlBar />)` - a React root of its own, next to the ones of the app and of the footer |
| `electron/main/deepLink.ts` | `deepLinkToPath()`: any accepted address -> page. Used by the endpoint below and by links coming from the system |
| `electron/main/server.ts` | `POST /app/navigate`, `protocol` in `GET /app/info`, the 404 fallback |
| `electron/ui/NotFound.tsx`, `notfound.html`, `notfound.entry.tsx` | screen "404", see below |
| `electron/main/main.ts` | gives the protocol to the server, opens `open` / `settings` links coming from the system (`open-url`, second instance) |

## How it is built

### Layout

`.app_urlbar` is `position: fixed; top: 0; left: 0; right: 0`, a flex row: the `<input>` has `flex: 1`, the
`<button>` keeps its size. "Glued" is two details: the input has no right border and only its left corners round
(`border-radius: 4px 0 0 4px`), the last button (copy) has the opposite ones (`0 4px 4px 0`). The reload button sits between them: class
`app_urlbar_reload`, no round corners and no right border (the left border of copy separates them). Plain CSS of the component, not
a gcp-css field (those have a floating label and a bigger height).

### Back and forward

Two buttons before the input, in the markup of gcp-css: a `button-group` (segmented look, only the outer corners
round) of two primary buttons, made smaller with `gcp-small`. Icon only (`ArrowLeftIcon` / `ArrowRightIcon` of
`Icons.tsx`), names in `aria-label`.

```tsx
<div className="gcp-css gcp-small button-group app_urlbar_history">
  <button type="button" disabled={!can.back} onClick={() => window.history.back()} aria-label="back">
    <ArrowLeftIcon />
  </button>
  <button type="button" disabled={!can.forward} onClick={() => window.history.forward()} aria-label="forward">
    <ArrowRightIcon />
  </button>
</div>
```

- Going: `history.back()` / `history.forward()` - the history of the window itself, the same one `⌘[` / `⌘]`
  would walk. It holds both kinds of steps: changes of the url without a load (a tab: `pushState`) and full loads
  (Settings, a 404, Enter in the bar).
- Knowing whether there is somewhere to go: the History API can't tell (`history.length` counts all entries, not
  the position). The [Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation) of Chromium
  can: `navigation.canGoBack` / `navigation.canGoForward`, read on every change the bar already listens to and on
  its event `currententrychange`. Without that API both buttons would stay enabled.
- The look and the size are gcp-css only; `UrlBar.css` adds the position (`align-self: center`, margin to the
  input) and `svg { height: 1lh }`: a gcp-css button gets its height from `line-height` of a line of text, and an
  inline svg alone makes no such line, so the svg takes the height of the line itself (the arrow stays 16px wide). The reload and copy buttons are styled with `.app_urlbar > button`, so those rules don't reach the group.
- The bar is 38px high (`--app-urlbar-height`) to fit a `gcp-small` button.

### Following the page

The browser has events for back / forward (`popstate`) and for the hash (`hashchange`), but none for
`history.pushState()` / `replaceState()` - and that is how the UI changes the url (tabs and filters, through
`electron/vendor/queryparams`). So `UrlBar.tsx` wraps both methods once, when the module is loaded:

```ts
for (const method of ["pushState", "replaceState"] as const) {
  const original = window.history[method];

  window.history[method] = function (this: History, ...args) {
    original.apply(this, args);

    window.dispatchEvent(new Event("app_urlbar_change"));
  };
}
```

The component listens to `app_urlbar_change`, `popstate` and `hashchange`. Each of them only triggers a render:
the link is always built from `window.location` with `linkOfPage()`, never stored.

A full page load (Enter in the bar, a link to `settings.html`) needs nothing: the new page renders its own bar.

### Value of the input

One state, `text`: `null` means "not edited, show the link of the page", a string means "being edited, show
this". `onFocus` copies the link into it, `onChange` writes what is typed, `onBlur` sets `null` again. That is the
whole "follows the page unless I am typing".

### First click selects, next click edits

```tsx
onMouseDown={(e) => {
  wasFocused.current = document.activeElement === e.currentTarget;
}}
onClick={(e) => {
  const el = e.currentTarget;

  if (!wasFocused.current && el.selectionStart === el.selectionEnd) {
    el.select();
  }
}}
```

`mousedown` comes before the input gets the focus, so it can still tell whether the input had it. `click` comes
after the browser placed the cursor: when the input was not focused before and the press selected nothing
(`selectionStart === selectionEnd`, so it was a click and not a drag), the whole text is selected. The next click
finds the input focused and does nothing - the cursor the browser placed stays. Selecting in `onFocus` instead is
the usual shortcut, but it also fights with a drag and gives no "second click edits".

### Reload button

```tsx
<button type="button" className="app_urlbar_reload" onClick={() => window.location.reload()} aria-label="reload this page">
  <ReloadIcon />
</button>
```

A full load of the address of the window, the same thing Enter does with an unchanged address. The click takes
the focus from the input first (`onBlur` -> `text` = `null`), so the reload is always of the page, never of what
was being typed. Everything the page keeps in the url (tab, project, filters) comes back; an editor with unsaved
changes asks its usual question before the page is left.

### Copy button and its tooltip

`navigator.clipboard.writeText(value)`, then the tooltip. The button is icon only, its name is `aria-label="copy
the address"`.

The tooltip is the pattern of the `popover-react-tooltip` skill, without a positioning library, coordinates or
`z-index`:

```tsx
<span id={...} ref={copyTipEl} popover="hint" data-popover className="bottom-right app_urlbar_tip">
  {copyTip}
</span>
```

- `popover="hint"`: native popover of the browser, rendered in the top layer (above everything), doesn't close
  open menus or dialogs.
- `data-popover` + class `bottom-right`: `electron/vendor/popover/popover.css` places it with CSS anchor
  positioning under its anchor, right edges aligned (the button is at the edge of the window, a centered tooltip
  would not fit).
- It is not a hover tooltip: it is shown from code, `popover.showPopover({ source: button })` - `source` makes the
  button its anchor - and hidden by a timer with `hidePopover()`.

The red tooltip of a refused address is the same thing with class `bottom-left`, anchored to the input. There is
no `title` attribute anywhere.

### Enter

```ts
const res = await fetch("/app/navigate", { method: "POST", body: JSON.stringify({ url: value }), ... });
const json = await res.json();   // 200 { path: "/?t=tags" }   |   400 { error: "..." }

if (json.path === pageNow()) window.location.reload();
else window.location.assign(json.path);
```

The page doesn't parse the address itself: the link of the cli (`project`) needs the matcher and
the env vars, which only the main process has. `location.assign()` with a path of the same origin is an ordinary
navigation inside of the window (when only the hash differs there is no load, just `hashchange`).

## Express: what it uses

The bar adds one endpoint to the server of the window (`electron/main/server.ts`, express 5 listening on
`127.0.0.1:<random port>`) and one field to an existing one.

```ts
app.post("/app/navigate", async (req, res) => {
  const url = typeof req.body?.url === "string" ? req.body.url : "";

  try {
    const page = await deepLinkToPath(url);

    res.json({ path: page });
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});
```

| piece of express | use |
| --- | --- |
| the guard, first `app.use()` of the server | runs before everything, also before this endpoint: `req.headers.host` has to be `127.0.0.1:<port>` and the cookie `agentsmd_studio_token` has to hold the token of the launch, otherwise 403. So only the window can ask where an address leads (and `new_project` may restore a deleted project) |
| `express.json()` | the body parser: `req.body.url` |
| `app.post()` with an async handler | express 5 passes a rejected promise to the error handler; here errors are caught and answered as `400 { error }`, because the text is meant for the user |
| `res.json()`, `res.status()` | the two answers |
| `GET /app/info` (was there for the footer) | new field `protocol`: `agentsmd-studio` or `agentsmd-studio-dev`, given to `startServer()` by `main.ts` as an option - `server.ts` imports nothing from `electron`, so it stays testable with plain node |

`deepLinkToPath()` (`electron/main/deepLink.ts`), in order:

1. `pageOfLink()` of `appLink.ts`: `open` / `settings` links, address of the window, a path -> the page, no I/O.
2. Not a link of the app at all: `Error` with the list of accepted forms.
3. `project` (link of the cli): `deepLinkToQuery()` - name of the project from the git url, asks the matcher
   over its unix socket (known project, deleted project to restore) -> `/?t=project&project=...` or the filled
   form "New project".

Nothing is redirected by the server: it only answers with the path and the page navigates by itself. What the
page then gets is served by what was there before - `GET /` (redirect to `/settings.html` when the env vars are
not ready), the static files of `/dist` and `/vendor`.

## 404: addresses which lead nowhere

The bar accepts anything which has the form of an address, so an address can be well formed and still point at
nothing. That is not the "refused" case above (red input, nothing loaded): the window goes there and shows the
screen "404", with the bar still holding the address, ready to be corrected.

```
┌──────────────────────────────────────────────────────────────────────────────┬────┐
│ agentsmd-studio://open/some/page?x=1                                         │ ⧉  │
└──────────────────────────────────────────────────────────────────────────────┴────┘
                                      404
                            Nothing at this address
                               /some/page?x=1
                       there is no such page in this app
               Correct the address in the bar above and press Enter, or:
                        [main page]  [back]  [settings]
```

| address | who notices | result |
| --- | --- | --- |
| no such page: `/some/page`, `agentsmd-studio://open/some/page` | the server: no route matched | status 404 + `notfound.html` |
| no such tab: `/?t=bogus`, `agentsmd-studio://open?t=bogus` | the page: `agents_md.entry.tsx`, before rendering the tabs | the same screen in the place of the tabs, reason: `there is no tab "bogus", known: matcher, projects, ...` |
| not an address at all: `https://github.com/...`, plain text | `POST /app/navigate` | 400, red input + tooltip, the window stays where it was |
| a project which doesn't exist: `?t=project&project=nope` | the tab "Project" itself | its own "not found" inside of the tab (it is a page which exists, with nothing to show) |

Without the check of the tab the default tab ("Matcher") would be shown under an address which says something
else - a quiet lie, worse than a 404.

Files: `electron/ui/NotFound.svg` (the illustration in the middle: tractor sinking in the mud next to a sign
"404", animated with SMIL, imported by the component and bundled as a data url - loader `dataurl` of
`scripts/build.ts` - so the screen needs no other request), `electron/ui/NotFound.tsx` + `NotFound.css` (the screen: the illustration, the address, the reason, buttons "main page",
"back" = `history.back()`, "settings"), `electron/ui/notfound.html` + `notfound.entry.tsx` (a third small bundle
of `scripts/build.ts`, with the bar and the footer, as the one of Settings).

The server part is the last middleware of `electron/main/server.ts`, after every route and both
`express.static()`:

```ts
app.use((req, res) => {
  const isAsset = ["/app/", "/agents_md/", "/dist/", "/vendor/"].some((prefix) => req.path.startsWith(prefix));

  const isPage = req.method === "GET" && !isAsset && req.accepts(["html", "json"]) === "html";

  if (isPage) {
    res.status(404).sendFile(path.join(uiDir, "notfound.html"));
  } else {
    res.status(404).json({ error: `404: ${req.method} ${req.path} not found` });
  }
});
```

- A middleware without a path at the very end is how express does "nothing matched": every route and static
  handler before it called `next()`.
- `req.accepts()` (content negotiation on the header `Accept`) tells a navigation of the window (`text/html`
  first) from a `fetch()` of a script (`*/*`): only a navigation gets the html screen, a missing endpoint or file
  of `/dist` answers a short json, so a failed request in the console is readable.
- `res.status(404).sendFile()`: the real status, not a 200 with a sad page. The url of the window stays the one
  which was asked for (no redirect), so the bar shows exactly what was not found.
- `notfound.html` refers to its css and js with absolute paths (`/vendor`, `/dist`): it is served under any path.
- The guard is still the first middleware: who is not the window gets 403 before any of this.

## The same links from outside

`main.ts` passes links coming from the system (`open-url` of macOS, arguments of a second instance) through the
same `deepLinkToPath()` and loads `<origin><page>` in the main window:

```sh
open "agentsmd-studio://settings#advanced"
open "agentsmd-studio://open?t=tags"
```

So an address copied from the bar works pasted back into the bar, and opened from a terminal - also when the app
is not running (macOS starts it).

## Tested

- `electron/lib/appLink.test.ts`: both directions, round trip, both protocols, refused inputs.
- In a running instance: bar follows a tab change (`?t=tags`), back / forward go there and back and are disabled
  at the ends of the history, Enter with `agentsmd-studio://settings#advanced`
  loads Settings / Advanced, a foreign url is refused with the red tooltip, `/some/page?x=1` and `/?t=bogus` show
  the screen "404", a missing endpoint and a missing file of `/dist` answer 404 json.
