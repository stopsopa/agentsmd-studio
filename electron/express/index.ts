/**
 * Router with all agents_md endpoints, mounted by ../main/server.ts under /agents_md:
 *
 *   app.use("/agents_md", agentsMdRouter);
 *
 * All endpoints work on snippets from env var AGENTS_MD_STORAGE/snippets (see lib/snippetsDir.ts).
 *
 * Endpoints are documented in docs/ENDPOINTS.md
 *
 * Env vars: every AGENTS_MD_* has to exist and make sense (lib/envCheck.ts, docs/CONTEXT.md "Env vars"). This module
 * doesn't load nor check them - the main process of the app does it before this router is mounted
 * (../main/env.ts: env file ~/.config/agentsmd-studio/.env, written by the Setup / Settings screen). With problems
 * the router is not mounted at all and the window shows the Setup screen instead of the UI.
 */
import express from "express";

import matcher from "./matcher.ts";
import matcherStatus from "./matcherStatus.ts";
import matcherStop from "./matcherStop.ts";
import matcherCompare from "./matcherCompare.ts";
import config from "./config.ts";
import prettierFormat from "./prettier.ts";
import snippet from "./snippet/index.ts";
import project from "./project/index.ts";
import git from "./git/index.ts";

const router = express.Router({ caseSensitive: true, strict: true });

// run matcher against one *.md file, see matcher.ts
router.get("/matcher", matcher);
router.post("/matcher", matcher);

// is the matcher process running in the background, see matcherStatus.ts
router.get("/matcher/status", matcherStatus);

// stop the matcher process now (it ends with exit 1), see matcherStop.ts
router.post("/matcher/stop", matcherStop);

// how much a text changed (old vs new), scored by the algorithm of matcher, see matcherCompare.ts
router.post("/matcher/compare", matcherCompare);

// config.json of agents_md (the file of AGENTS_MD_STORAGE/config.json) for the browser, see config.ts
router.get("/config", config);

// format a text with prettier of this repository (prettier.config.cjs), nothing is written, see prettier.ts
router.post("/prettier", prettierFormat);

// CRUD of snippets from AGENTS_MD_STORAGE/snippets (no way out of that directory): GET, POST, PUT, DELETE /snippet,
// see snippet/index.ts
router.use(snippet);

// CRUD of projects (json files in AGENTS_MD_STORAGE/projects): GET /project/list, GET, POST, PUT, DELETE /project,
// and their fuzzy search: POST /project/search, see project/index.ts
router.use(project);

// git of the AGENTS_MD_STORAGE repository: GET /git/status, GET /git/diff, POST /git/stage, /git/unstage,
// /git/commit, /git/fetch, /git/pull, /git/push, GET /git/history, see git/index.ts
router.use(git);

export default router;
