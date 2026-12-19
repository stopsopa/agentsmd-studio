/**
 * Screen "404": the address leads nowhere. The address bar (UrlBar.tsx) lets the user type anything, and a link
 * may come from an older version of the app - so "nothing here" needs a screen of its own, with the ways out.
 *
 * Two cases, the same look:
 *   1. no such page:  /something, agentsmd-studio://open/something
 *      -> ../main/server.ts answers 404 with notfound.html, rendered by notfound.entry.tsx:   <NotFound />
 *   2. no such tab of the main page:  /?t=something, agentsmd-studio://open?t=something
 *      -> agents_md.entry.tsx renders it in the place of the tabs:   <NotFound reason='there is no tab "something"' />
 *
 * The address bar above stays as it is: it shows the address which was not found, ready to be corrected.
 */
import React from "react";

import tractor from "./NotFound.svg";

import "./NotFound.css";

type Props = {
  // why nothing is here, default: there is no such page
  reason?: string;
};

export default function NotFound({ reason = "there is no such page in this app" }: Props) {
  return (
    <div className="not_found gcp-css" data-testid="not-found">
      {/*
        tractor sinking in the mud next to a sign "404" (NotFound.svg, animated with SMIL - works as <img>).
        Bundled as a data url: the screen needs no other request
      */}
      <img className="not_found_picture" src={tractor} alt="404: tractor stuck in the mud" data-testid="not-found-picture" />
      <p className="not_found_title">Nothing at this address</p>
      <code className="not_found_address" data-testid="not-found-address">
        {`${window.location.pathname}${window.location.search}${window.location.hash}`}
      </code>
      <p data-testid="not-found-reason">{reason}</p>
      <p>Correct the address in the bar above and press Enter, or:</p>
      <div className="not_found_buttons">
        <a className="gcp-css" href="/" data-testid="not-found-home">
          main page
        </a>
        <button type="button" className="secondary" onClick={() => window.history.back()} data-testid="not-found-back">
          back
        </button>
        <a className="gcp-css secondary" href="/settings.html" data-testid="not-found-settings">
          settings
        </a>
      </div>
    </div>
  );
}
