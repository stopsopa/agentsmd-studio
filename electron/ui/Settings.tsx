/**
 * Screen Setup / Settings of the app: the form of the env vars of the tool (AGENTS_MD_*, docs/CONTEXT.md "Env vars").
 * The same component for both - it is "Setup" when the app can't work yet (first run, wrong values: the server
 * shows this page instead of the UI), "Settings" when opened later from the menu / the footer.
 *
 * The values live in ONE file, written by the app and never asked to be edited by hand:
 *
 *   ~/.config/agentsmd-studio/.env
 *
 * and this screen says so all the time: the full path of the file is above the form (with [copy] and
 * [open in finder]) and again in the confirmation after a save.
 *
 * Flow (endpoints of ../main/server.ts, logic of ../main/env.ts):
 *   1. GET /app/settings: values + where each came from + problems. Fields are filled, problems listed
 *   2. "Save": PUT /app/settings { values }. The server validates:
 *        problems -> 422, NOTHING is written, problems are shown, the form stays as typed
 *        ok       -> the file is written, the matcher process stopped (it was started with the old values)
 *   3. confirmation: "Saved to <path>" + the values which were written. Only "Continue" leaves the screen
 *      and opens the UI ("/") - the user has seen where the settings went before anything else happens
 *
 * A variable which the app got from its environment (not from the file - e.g. started from a terminal with
 * exported variables) is read only, with a note: saving the file wouldn't change what the app uses.
 *
 * "Browse": directory picker of the system (POST /app/settings/pick-directory) - a page can't read absolute paths.
 *
 * Two tabs ("vanilla-tabs" skill, React mode), one form and one "Save" for both - "group" of the variable
 * (../main/env.ts ENV_VARS) says where it goes:
 *   Settings - what the tool needs to work (directories, matcher process)
 *   Advanced - behaviour of the app itself, all with good defaults (checkboxes: kind "boolean", "true" / "false")
 * A problem of a field in the tab which is not open would not be seen: the label of such tab gets " (!)".
 * "Advanced" has also the installer of the command line tool (CliInstall.tsx) - not a field, not saved with "Save".
 */
import React, { useEffect, useState } from "react";

import { Tabs, Tab } from "../vendor/tabs/Tabs.tsx";

import "../vendor/tabs/vanilla-tabs.css";

import CliInstall from "./CliInstall.tsx";

import "./Settings.css";

type EnvVar = {
  name: string;
  label: string;
  description: string;
  kind: "directory" | "file" | "number" | "boolean";
  group: "general" | "advanced";
  default?: string;
  value: string;
  // absolute path the app really uses when "value" is a relative path (socket, lock, log), otherwise the same
  resolved: string;
  source: "environment" | "file" | "default" | "missing";
};

type EnvState = {
  file: string;
  fileExists: boolean;
  vars: EnvVar[];
  problems: string[];
  // answer of save only: what was created in the storage because it was missing
  created?: string[];
};

// problems which mention the variable (messages of envCheck.ts name it)
function problemsOf(problems: string[], name: string): string[] {
  return problems.filter((problem) => problem.includes(name));
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {}
}

function EnvFile({ file }: { file: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await copyText(file);

    setCopied(true);

    setTimeout(() => setCopied(false), 1500);
  }

  async function open() {
    await fetch("/app/settings/reveal", { method: "POST" });
  }

  return (
    <div className="settings_file" data-testid="settings-file">
      <code data-testid="settings-file-path">{file}</code>
      <button type="button" className="secondary" onClick={copy} data-testid="settings-file-copy">
        {copied ? "copied" : "copy"}
      </button>
      <button type="button" className="secondary" onClick={open} data-testid="settings-file-reveal">
        open in finder
      </button>
    </div>
  );
}

export default function Settings() {
  const [state, setState] = useState<EnvState | null>(null);

  const [values, setValues] = useState<Record<string, string>>({});

  // problems of the last save (422) or of the loaded state
  const [problems, setProblems] = useState<string[]>([]);

  const [error, setError] = useState("");

  const [saving, setSaving] = useState(false);

  // the last "Save" was refused by the server: the error under the buttons says so
  const [notSaved, setNotSaved] = useState(false);

  // state returned by a successful save: the confirmation is shown instead of the form
  const [saved, setSaved] = useState<EnvState | null>(null);

  // was the app usable when this screen was opened: false = "Setup", true = "Settings"
  const [wasReady, setWasReady] = useState(false);

  // opened tab: 0 "Settings", 1 "Advanced". #advanced in the url opens the second one - also when the hash comes
  // while the screen is already open (the menu loads the same page with the hash: no reload, only "hashchange")
  const [tab, setTab] = useState(location.hash === "#advanced" ? 1 : 0);

  useEffect(() => {
    function onHash() {
      if (location.hash === "#advanced") {
        setTab(1);
      }
    }

    window.addEventListener("hashchange", onHash);

    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function fill(json: EnvState) {
    setState(json);

    const next: Record<string, string> = {};

    for (const { name, value } of json.vars) {
      next[name] = value;
    }

    setValues(next);
  }

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/app/settings");

        const json: EnvState = await res.json();

        fill(json);

        setProblems(json.problems);

        setWasReady(json.problems.length === 0);
      } catch (e) {
        setError(String((e as Error)?.message || e));
      }
    }

    load();
  }, []);

  async function browse(name: string) {
    try {
      const res = await fetch("/app/settings/pick-directory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current: values[name] ?? "" }),
      });

      const json = await res.json();

      if (typeof json.directory === "string") {
        setValues((current) => ({ ...current, [name]: json.directory }));
      }
    } catch (e) {
      setError(String((e as Error)?.message || e));
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();

    setSaving(true);

    setError("");

    try {
      const res = await fetch("/app/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values }),
      });

      const json = await res.json();

      if (json.saved === true) {
        setProblems([]);

        setNotSaved(false);

        setSaved(json);
      } else {
        setProblems(json.problems ?? [json.error ?? `unexpected answer (status ${res.status})`]);

        setNotSaved(true);

      }
    } catch (e) {
      setError(String((e as Error)?.message || e));
    }

    setSaving(false);
  }

  if (state === null) {
    return (
      <div className="settings gcp-css" data-testid="settings">
        {error === "" ? "loading ..." : <div className="settings_error">{error}</div>}
      </div>
    );
  }

  if (saved !== null) {
    return (
      <div className="settings gcp-css" data-testid="settings-saved">
        <h2>Settings saved</h2>
        <p>The values below were written to this file. The app reads them from there on every start:</p>
        <EnvFile file={saved.file} />
        <table className="settings_values">
          <tbody>
            {saved.vars.map(({ name, value, resolved, source }) => (
              <tr key={name}>
                <td>{name}</td>
                <td>
                  <code>{value}</code>
                  {resolved !== value && <span className="settings_note"> = {resolved}</span>}
                  {source === "environment" && (
                    <span className="settings_note"> (from the environment of the app, not written to the file)</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {/* a new storage: what Save made in it (../main/storageInit.ts) */}
        {(saved.created ?? []).length > 0 && (
          <div data-testid="settings-created">
            <p>The storage was not complete. Created in it:</p>
            <ul className="settings_created">
              {(saved.created ?? []).map((item) => (
                <li key={item}>
                  <code>{item}</code>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p>You can change them any time: menu "Settings..." (Cmd + ,) or the link in the footer of the window.</p>
        <button
          type="button"
          onClick={() => {
            location.href = "/";
          }}
          data-testid="settings-continue"
        >
          Continue
        </button>
      </div>
    );
  }

  // problems which don't name any variable of the form: shown under the buttons
  const general = problems.filter((problem) => !state.vars.some(({ name }) => problem.includes(name)));

  const vars = state.vars;

  // label of a tab, marked when a field inside of it has a problem (it may be the tab which is not open)
  function tabLabel(label: string, group: EnvVar["group"]): string {
    const wrong = vars.some((spec) => spec.group === group && problemsOf(problems, spec.name).length > 0);

    return wrong ? `${label} (!)` : label;
  }

  function field(spec: EnvVar) {
    const own = problemsOf(problems, spec.name);

    const fromEnvironment = spec.source === "environment";

    const environmentNote = fromEnvironment && (
      <span className="settings_note">
        Read only: the app got this value from its environment (it was started with {spec.name} exported). It wins
        with the file, so it can't be changed here.
      </span>
    );

    if (spec.kind === "boolean") {
      // gcp-css "option-row": two divs, the control alone in the first one, texts in the second
      return (
        <div className="option-row" key={spec.name} data-error={own.length > 0 ? "" : undefined}>
          <div>
            <input
              type="checkbox"
              id={`settings-${spec.name}`}
              checked={values[spec.name] === "true"}
              onChange={(e) => setValues({ ...values, [spec.name]: e.target.checked ? "true" : "false" })}
              disabled={saving || fromEnvironment}
              aria-invalid={own.length > 0 ? true : undefined}
              aria-describedby={
                own.length > 0
                  ? `settings-${spec.name}-helper settings-${spec.name}-error`
                  : `settings-${spec.name}-helper`
              }
              data-testid={`settings-input-${spec.name}`}
            />
          </div>
          <div>
            <label htmlFor={`settings-${spec.name}`}>
              {spec.label} ({spec.name})
            </label>
            <div className="helper-text" id={`settings-${spec.name}-helper`}>
              <span>{spec.description}</span> {environmentNote}
            </div>
            <div className="error" id={`settings-${spec.name}-error`} data-testid={`settings-problem-${spec.name}`}>
              {own.map((problem) => (
                <div key={problem}>{problem}</div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="settings_field" key={spec.name}>
        <div className="settings_row">
          {/*
            gcp-css: control first, label directly after it, placeholder must not be empty.
            Error state of gcp-css: data-error on the wrapper shows .error (always in the html, hidden without
            the attribute) and turns the field red, aria-invalid + the id of the error on the control
          */}
          <div className="input-wrapper" data-error={own.length > 0 ? "" : undefined}>
            <input
              type="text"
              id={`settings-${spec.name}`}
              value={values[spec.name] ?? ""}
              onChange={(e) => setValues({ ...values, [spec.name]: e.target.value })}
              placeholder=" "
              disabled={saving || fromEnvironment}
              aria-invalid={own.length > 0 ? true : undefined}
              aria-describedby={
                own.length > 0
                  ? `settings-${spec.name}-helper settings-${spec.name}-error`
                  : `settings-${spec.name}-helper`
              }
              spellCheck={false}
              data-testid={`settings-input-${spec.name}`}
            />
            <label htmlFor={`settings-${spec.name}`}>
              {spec.label} ({spec.name})
            </label>
            <div className="error" id={`settings-${spec.name}-error`} data-testid={`settings-problem-${spec.name}`}>
              {own.map((problem) => (
                <div key={problem}>{problem}</div>
              ))}
            </div>
            <div className="helper-text" id={`settings-${spec.name}-helper`}>
              <span>{spec.description}</span>
              {/* relative path (socket / lock / log, Storage relative to Workdir) as it was saved: what it means */}
              {spec.resolved !== (values[spec.name] ?? "") && values[spec.name] === spec.value && (
                <span data-testid={`settings-resolved-${spec.name}`}>resolved: {spec.resolved}</span>
              )}
              {environmentNote}
            </div>
          </div>
          {spec.kind === "directory" && (
            <button
              type="button"
              className="secondary"
              onClick={() => browse(spec.name)}
              disabled={saving || fromEnvironment}
              data-testid={`settings-browse-${spec.name}`}
            >
              Browse
            </button>
          )}
          {spec.default !== undefined && (
            <button
              type="button"
              className="secondary"
              onClick={() => setValues({ ...values, [spec.name]: spec.default as string })}
              disabled={saving || fromEnvironment || values[spec.name] === spec.default}
              data-testid={`settings-default-${spec.name}`}
            >
              Default
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form className="settings gcp-css" onSubmit={save} data-testid="settings">
      <h2>{wasReady ? "Settings" : "Setup"}</h2>
      {!wasReady && (
        <p>
          AgentsMD Studio needs to know where your projects and its data are before it can start. Fill the form and
          press "Save".
        </p>
      )}
      <div className="settings_where">
        <p>
          These settings are stored in the file below ({state.fileExists ? "it exists" : "it doesn't exist yet"}).
          "Save" writes them there, nowhere else:
        </p>
        <EnvFile file={state.file} />
      </div>
      {error !== "" && <div className="settings_error">{error}</div>}
      {/* #advanced in the url (menu "Install command line tool..." of ../main/main.ts): the second tab is open */}
      <Tabs className="settings_tabs" index={tab} onChange={setTab} data-testid="settings-tabs">
        <Tab label={tabLabel("Settings", "general")} buttonProps={{ "data-testid": "settings-tab-general" }}>
          {state.vars.filter(({ group }) => group === "general").map(field)}
        </Tab>
        <Tab label={tabLabel("Advanced", "advanced")} buttonProps={{ "data-testid": "settings-tab-advanced" }}>
          {state.vars.filter(({ group }) => group === "advanced").map(field)}
          <CliInstall />
        </Tab>
      </Tabs>
      {/*
        gcp-css button group as a form field: data-error turns the buttons red and shows .error under them -
        a refused save must never look like "nothing happened". Problems of single fields are under the fields,
        here the fact that nothing was written + problems which name no field
      */}
      <div className="button-group settings_buttons" data-error={problems.length > 0 ? "" : undefined}>
        <button type="submit" disabled={saving} data-testid="settings-save">
          {saving ? "Saving ..." : "Save"}
        </button>
        {wasReady && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              location.href = "/";
            }}
            disabled={saving}
            data-testid="settings-cancel"
          >
            Cancel
          </button>
        )}
        <div className="error" data-testid="settings-problems">
          <div>
            {notSaved
              ? "Not saved - nothing was written to the file. Fix the fields marked red and save again."
              : "Fix the fields marked red and save."}
          </div>
          {general.map((problem) => (
            <div key={problem}>{problem}</div>
          ))}
        </div>
      </div>
      {/*
        "alert-webcomponent" skill, loaded in settings.html. createElement: no need to teach typescript the tag.
        Only on "Setup": app downloaded from the internet carries the quarantine attribute of macOS, which can stop
        it from starting its own parts - then "Save" is not able to move the app forward
      */}
      {!wasReady &&
        React.createElement(
          "alert-box",
          {
            type: "warning",
            alert: '"Save" doesn\'t move the app forward?',
            "data-testid": "settings-setup-xattr-alert",
          },
          <p>
            On macOS it might be the quarantine of an app downloaded from the internet. Quit the app, run this in the
            terminal and start the app again:
          </p>,
          <pre>
            <code data-testid="settings-setup-xattr-command">xattr -cr "/Applications/AgentsMD Studio.app"</code>
          </pre>,
        )}
    </form>
  );
}
