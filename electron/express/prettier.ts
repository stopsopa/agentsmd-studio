/**
 * Express handler: formats a text with prettier of this repository and returns it. Nothing is written to the disk.
 *
 *   POST /agents_md/prettier   {"content": "#  title\n\n\n* a", "filename": "AGENTS.md"}
 *     -> 200 {"content": "# title\n\n- a\n", "changed": true}
 *     -> 400 {"error": "..."}                      wrong request
 *     -> 422 {"error": "<full message of prettier>"}  prettier refused the text (syntax error, no parser ...)
 *
 * Why: md files of projects are formatted with prettier (prettier of the whole repository, editors on save), bodies
 * of snippets edited in the UI are not - so the same text differs in details (list markers, empty lines, tables)
 * and matcher reports lower similarity than it should. With this endpoint the UI can format the content of any
 * of its editors (button <PrettierButton> of ../ui/PrettierButton.tsx) the same way the files are formatted.
 *
 * How:
 *   1. prettier is the one bundled with the app (node_modules, import of the package, no global binary)
 *   2. config: ../resources/prettier.config.cjs, bundled with the app too and given to prettier by path (no search
 *      on the disk, so a config of a directory above the app can't leak in). "overrides" of the config are applied
 *      for "filename" as for a real file.
 *   3. prettier.format(content, { ...config, filepath }): parser is picked from the extension of "filename"
 *      (default "file.md"). No temporary file, so .prettierignore (which lists /var/) doesn't matter.
 *
 * Config is read on every request (useCache: false): a change of the config file works without restart.
 *
 * Details: docs/ENDPOINTS.md "POST /agents_md/prettier"
 */
import path from "node:path";

import { fileURLToPath } from "node:url";

import type { Request, Response } from "express";

import prettier from "prettier";

import { HttpError, sendError } from "./lib/snippetFile.ts";

// config of prettier shipped with the app (copy of the one of the SPECIAL_web repository): ../resources/prettier.config.cjs
const prettierConfig = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "resources", "prettier.config.cjs");

const DEFAULT_FILENAME = "file.md";

// colours of the code frame prettier adds to syntax errors: of no use in the browser
const ANSI = /\x1b\[[0-9;]*m/g;

export default async function prettierFormat(req: Request, res: Response) {
  try {
    const { content, filename = DEFAULT_FILENAME } = req.body ?? {};

    if (typeof content !== "string") {
      throw new HttpError(400, `"content" (string) is required`);
    }

    // only the name matters (extension -> parser, name -> "overrides" of the config), never a path
    if (typeof filename !== "string" || filename === "" || filename !== path.basename(filename)) {
      throw new HttpError(400, `"filename" has to be a name of a file without a directory, e.g. "${DEFAULT_FILENAME}"`);
    }

    const filepath = path.join(path.dirname(prettierConfig), filename);

    // "config": this file and no search - "overrides" of it are still applied for the name of the file
    const config = await prettier.resolveConfig(filepath, { config: prettierConfig, useCache: false });

    let formatted: string;

    try {
      // prettier 2: returns a string, prettier 3: a promise - await works with both
      formatted = await prettier.format(content, { ...config, filepath });
    } catch (e) {
      const message = String((e as Error)?.message || e);

      throw new HttpError(422, message.replace(ANSI, ""));
    }

    res.json({ content: formatted, changed: formatted !== content });
  } catch (e) {
    sendError(res, e);
  }
}
