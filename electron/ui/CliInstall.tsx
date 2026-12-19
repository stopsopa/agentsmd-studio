/**
 * Tab "Advanced" of the screen Settings: installing the command line tool "agentsmd" (../cli/agentsmd) and what
 * to add to the startup file of the shell so it is found. Logic: ../main/cliInstall.ts, endpoints of
 * ../main/server.ts:
 *
 *   GET  /app/cli           state: where the link is / would be, does it point to this app, is the line in rc files
 *   POST /app/cli/install   creates / replaces the link, answers with the new state (500 { error } when it can't)
 *   POST /app/cli/version   "Check live version": runs "agentsmd --version" the way a new terminal would (login
 *                           shell of the user) -> { command, code, output }. Shown as it came, also when the
 *                           command is not found - that is the answer then
 *
 * The link lands next to the settings file (~/.config/agentsmd-studio/agentsmd). That directory is not in PATH
 * of a shell, so one line has to be added to its startup file - shown per shell in nested tabs (zsh / bash,
 * "vanilla-tabs" skill) in read only <ace-editor> ("ace-editor-web-component" skill, loaded by settings.html)
 * with "copy". The app never edits those files itself, it only says whether the line is already there.
 *
 * Not part of the form of the settings: nothing here is saved with "Save", "Install" works right away.
 *
 *   <CliInstall />
 */
import React, { useEffect, useState } from "react";

import { Tabs, Tab } from "../vendor/tabs/Tabs.tsx";

import "./CliInstall.css";

type CliShell = {
  shell: "zsh" | "bash";
  file: string;
  found: boolean;
  // script for a terminal which appends the line to the file, once
  code: string;
};

type CliLiveVersion = {
  command: string;
  code: number | null;
  output: string;
};

type CliStatus = {
  link: string;
  target: string;
  installed: boolean;
  points_to: string | null;
  line: string;
  shells: CliShell[];
  // commands creating the link by hand: what is linked where
  link_code: string;
  old_links: string[];
};

function CopyButton({ text, testid }: { text: string; testid: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);

      setCopied(true);

      setTimeout(() => setCopied(false), 1500);
    } catch (e) {}
  }

  return (
    <button type="button" className="secondary" onClick={copy} data-testid={testid}>
      {copied ? "copied" : "copy"}
    </button>
  );
}

export default function CliInstall() {
  const [status, setStatus] = useState<CliStatus | null>(null);

  const [error, setError] = useState("");

  const [working, setWorking] = useState(false);

  // "Install" was pressed and worked: says so until the screen is left
  const [done, setDone] = useState(false);

  const [checking, setChecking] = useState(false);

  // answer of the last "Check live version"
  const [live, setLive] = useState<CliLiveVersion | null>(null);

  async function ask(method: "GET" | "POST", url: string): Promise<boolean> {
    try {
      const res = await fetch(url, { method });

      const json = await res.json();

      if (res.ok) {
        setStatus(json);

        setError("");

        return true;
      }

      setError(json.error ?? `unexpected answer (status ${res.status})`);
    } catch (e) {
      setError(String((e as Error)?.message || e));
    }

    return false;
  }

  useEffect(() => {
    ask("GET", "/app/cli");
  }, []);

  async function install() {
    setWorking(true);

    const ok = await ask("POST", "/app/cli/install");

    setDone(ok);

    setWorking(false);
  }

  async function check() {
    setChecking(true);

    try {
      const res = await fetch("/app/cli/version", { method: "POST" });

      const json = await res.json();

      if (res.ok) {
        setLive(json);
      } else {
        setLive({ command: "agentsmd --version", code: null, output: json.error ?? `unexpected answer (status ${res.status})` });
      }
    } catch (e) {
      setLive({ command: "agentsmd --version", code: null, output: String((e as Error)?.message || e) });
    }

    setChecking(false);
  }

  if (status === null) {
    return (
      <div className="cli_install" data-testid="cli-install">
        <h2>Command line tool "agentsmd"</h2>
        {error === "" ? "loading ..." : <div className="cli_install_error">{error}</div>}
      </div>
    );
  }

  return (
    <div className="cli_install" data-testid="cli-install">
      <h2>Command line tool "agentsmd"</h2>
      <p>
        Registers / opens a project from the terminal, in the directory of any git repository (<code>agentsmd new_project</code>,{" "}
        <code>agentsmd open_project</code>). It is installed as a link next to the settings file, pointing into this
        app - an update of the app updates the command (<code>agentsmd --version</code> compares the two).
      </p>
      {/*
        what is linked where, as the commands which do it: the button "Install" does exactly this, the snippet is
        for reading (and for doing it by hand). Read only <ace-editor>, the same as for the shells below
      */}
      <div className="cli_install_file">
        <span>"Install" does this:</span>
        <CopyButton text={status.link_code} testid="cli-install-link-copy" />
      </div>
      {React.createElement("ace-editor", {
        value: status.link_code.trimEnd(),
        lang: "sh",
        readonly: "",
        "min-height-lines": "2",
        "data-testid": "cli-install-link-code",
      })}
      <div className="cli_install_buttons">
        <button type="button" onClick={install} disabled={working} data-testid="cli-install-button">
          {working ? "Installing ..." : status.installed ? "Install again" : "Install"}
        </button>
        <span data-testid="cli-install-state">
          {status.installed && <span className="cli_install_ok">{done ? "link created" : "installed"}</span>}
          {!status.installed && status.points_to === null && <span className="cli_install_warn">not installed</span>}
          {!status.installed && status.points_to !== null && (
            <span className="cli_install_warn">
              the link points somewhere else: <code>{status.points_to}</code> (another copy of the app) - install again
              to point it here
            </span>
          )}
        </span>
      </div>
      {error !== "" && (
        <div className="cli_install_error" data-testid="cli-install-error">
          {error}
        </div>
      )}
      {/* what a new terminal gets for "agentsmd --version": the output as it is, whatever it is */}
      <div className="cli_install_buttons">
        <button type="button" className="secondary" onClick={check} disabled={checking} data-testid="cli-install-check">
          {checking ? "Checking ..." : "Check live version"}
        </button>
        {live !== null && (
          <span className={live.code === 0 ? "cli_install_ok" : "cli_install_warn"} data-testid="cli-install-check-code">
            exit code: {live.code === null ? "none" : live.code}
            {live.code === 127 && " - the command is not found in PATH of your shell"}
          </span>
        )}
      </div>
      {live !== null && (
        <pre className="cli_install_live" data-testid="cli-install-check-output">
          {`$ ${live.command}\n${live.output}`}
        </pre>
      )}
      <p>
        The directory of the link is not in <code>PATH</code> of a terminal by itself: one line has to be added to
        the startup file of your shell. Copy the code of your shell below and paste it into a terminal - it adds
        the line only when it is not there yet (safe to run again). Then open a <strong>new</strong> terminal and
        press "Check live version". The app doesn't change those files for you.
      </p>
      <Tabs className="cli_install_tabs" data-testid="cli-install-tabs">
        {status.shells.map(({ shell, file, found, code }) => (
          <Tab label={shell} key={shell} buttonProps={{ "data-testid": `cli-install-tab-${shell}` }}>
            <div className="cli_install_shell">
              <div className="cli_install_file">
                <span>adds to</span>
                <code data-testid={`cli-install-file-${shell}`}>{file}</code>
                <CopyButton text={code} testid={`cli-install-copy-${shell}`} />
                <span
                  className={found ? "cli_install_ok" : "cli_install_warn"}
                  data-testid={`cli-install-found-${shell}`}
                >
                  {found ? "already there: the file mentions this directory" : "not there yet"}
                </span>
              </div>
              {/* read only <ace-editor>: content through the attribute "value", high as its content.
                  The code comes ready from the server (../main/cliInstall.ts appendCode) */}
              {React.createElement("ace-editor", {
                value: code.trimEnd(),
                lang: "sh",
                readonly: "",
                "min-height-lines": "2",
                "data-testid": `cli-install-code-${shell}`,
              })}
              {shell === "bash" && (
                <p>
                  Terminal of macOS starts bash as a login shell: it reads <code>~/.bash_profile</code>, and{" "}
                  <code>~/.bashrc</code> only when that file loads it. Either of the two is fine when it is read.
                </p>
              )}
            </div>
          </Tab>
        ))}
      </Tabs>
      {status.old_links.length > 0 && (
        <div className="cli_install_old" data-testid="cli-install-old">
          <p>
            Links made by older versions of the app were found. They still work, but they are not managed here any
            more - remove them so only one <code>agentsmd</code> is left:
          </p>
          <div className="cli_install_file">
            <code>rm -f {status.old_links.map((link) => `"${link}"`).join(" ")}</code>
            <CopyButton
              text={`rm -f ${status.old_links.map((link) => `"${link}"`).join(" ")}`}
              testid="cli-install-old-copy"
            />
          </div>
        </div>
      )}
    </div>
  );
}
