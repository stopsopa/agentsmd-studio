/**
 * Tests of appLink.ts, native node.js test runner. From the root of the project:
 *
 *   node --test electron/lib/appLink.test.ts
 */
import { describe, it } from "node:test";

import assert from "node:assert";

import { linkOfPage, pageOfLink, PROTOCOL, PROTOCOL_DEV } from "./appLink.ts";

describe("linkOfPage", () => {
  it("main page", () => {
    assert.strictEqual(
      linkOfPage(PROTOCOL, { pathname: "/", search: "?t=project&project=a__b.git", hash: "" }),
      "agentsmd-studio://open?t=project&project=a__b.git"
    );

    assert.strictEqual(linkOfPage(PROTOCOL, { pathname: "/", search: "", hash: "" }), "agentsmd-studio://open");
  });

  it("settings", () => {
    assert.strictEqual(
      linkOfPage(PROTOCOL_DEV, { pathname: "/settings.html", search: "", hash: "#advanced" }),
      "agentsmd-studio-dev://settings#advanced"
    );
  });

  it("other page", () => {
    assert.strictEqual(
      linkOfPage(PROTOCOL, { pathname: "/other/page", search: "?x=1", hash: "#y" }),
      "agentsmd-studio://open/other/page?x=1#y"
    );
  });
});

describe("pageOfLink", () => {
  it("round trip", () => {
    const pages = [
      { pathname: "/", search: "", hash: "" },
      { pathname: "/", search: "?t=project&project=github.com%3Ame__app.git", hash: "" },
      { pathname: "/settings.html", search: "", hash: "#advanced" },
      { pathname: "/other/page", search: "?x=1", hash: "#y" },
    ];

    for (const page of pages) {
      const link = linkOfPage(PROTOCOL, page);

      assert.strictEqual(pageOfLink(link), `${page.pathname}${page.search}${page.hash}`);
    }
  });

  it("both protocols, spaces around", () => {
    assert.strictEqual(pageOfLink("  agentsmd-studio-dev://open?t=tags \n"), "/?t=tags");

    assert.strictEqual(pageOfLink("agentsmd-studio://settings"), "/settings.html");
  });

  it("address of the window, any port", () => {
    assert.strictEqual(pageOfLink("http://127.0.0.1:51234/?t=tags"), "/?t=tags");

    assert.strictEqual(pageOfLink("http://localhost:1/settings.html#advanced"), "/settings.html#advanced");
  });

  it("path and query alone", () => {
    assert.strictEqual(pageOfLink("/settings.html#advanced"), "/settings.html#advanced");

    assert.strictEqual(pageOfLink("?t=tags"), "/?t=tags");
  });

  it("not an address of a page", () => {
    assert.strictEqual(pageOfLink("agentsmd-studio://project?git=x"), null);

    assert.strictEqual(pageOfLink("agentsmd-studio://open_project?git=x"), null);

    assert.strictEqual(pageOfLink("https://github.com/stopsopa/agentsmd-studio"), null);

    assert.strictEqual(pageOfLink("//evil.com/x"), null);

    assert.strictEqual(pageOfLink("some text"), null);

    assert.strictEqual(pageOfLink(""), null);
  });
});
