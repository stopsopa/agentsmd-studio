/**
 * First use of a directory as the storage of the app (AGENTS_MD_STORAGE): what has to be in it is created, so
 * the user can point the settings to an empty directory (usually a fresh "git init") and press Save, instead of
 * reading errors "snippets doesn't exist", "config.json can't be read" and making them by hand.
 *
 * Called by saveEnv() of ./env.ts, only on Save of the settings - never when the app just starts: a storage
 * which lost its files while the app was not looking should be reported, not silently made empty again.
 * What was created is returned, the screen "Settings saved" lists it (../ui/Settings.tsx).
 *
 *   const created = initStorage("/Users/me/agents-md-store");
 *   // ["/Users/me/agents-md-store/snippets/", "/Users/me/agents-md-store/config.json", ...]   - what was missing
 *   // []                                                                                       - nothing to do
 *
 * Layout of a storage, everything made only when missing - an existing file is never touched, also a broken one:
 *
 *   config.json             DEFAULT_CONFIG below
 *   snippets/               library of snippets
 *   projects/               one json per registered project
 *   reports/                one directory per propagated change of a snippet, each with its update.sh
 *   scripts/coordinate.sh   run by the app before a snippet is changed / deleted (../express/lib/coordinate.ts):
 *   scripts/run.sh            they run update.sh of every waiting report, oldest first. Copies of
 *   scripts/lib.sh            ../templates/storage/scripts/ - they live in the storage because they belong to the
 *                             data: the user runs them by hand too, and may change them
 *
 * - the directory itself has to exist: it is not created (a typo in the path would make a directory somewhere)
 * - nothing is thrown: what could not be created is reported by the check of the env vars right after
 *   (../express/lib/envCheck.ts)
 */
import fs from "node:fs";
import path from "node:path";

import { fileURLToPath } from "node:url";

// config.json of a new storage (docs/CONTEXT.md "config.json"). The command opens Visual Studio Code installed
// in the standard place, to be changed in the file when the editor lives somewhere else
export const DEFAULT_CONFIG = {
  similarity_threshold_percentage: 50,
  min_section_coverage: 50,
  open_in_ide_command: [
    `"/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" \\`,
    `      --folder-uri "file://$AGENTS_MD_WORKDIR/$project_dir" \\`,
    `      --goto "$ABSOLUTE_PATH_TO_FILE:$LINE:$COLUMN"`,
  ].join("\n"),
};

export const STORAGE_DIRECTORIES = ["snippets", "projects", "reports", "scripts"];

// files of ../templates/storage copied to the same place of the storage
export const STORAGE_FILES = ["scripts/coordinate.sh", "scripts/lib.sh", "scripts/run.sh"];

const templates = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "templates", "storage");

export function initStorage(storage: string): string[] {
  const created: string[] = [];

  try {
    if (!path.isAbsolute(storage) || !fs.statSync(storage).isDirectory()) {
      return created;
    }
  } catch (e) {
    return created;
  }

  // one thing failing doesn't stop the others
  function attempt(target: string, label: string, make: () => void) {
    if (fs.existsSync(target)) {
      return;
    }

    try {
      make();

      created.push(label);
    } catch (e) {}
  }

  for (const name of STORAGE_DIRECTORIES) {
    const dir = path.join(storage, name);

    attempt(dir, `${dir}/`, () => fs.mkdirSync(dir));
  }

  const config = path.join(storage, "config.json");

  // "wx": never over an existing file
  attempt(config, config, () => fs.writeFileSync(config, `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`, { flag: "wx" }));

  for (const name of STORAGE_FILES) {
    const file = path.join(storage, name);

    attempt(file, file, () => fs.copyFileSync(path.join(templates, name), file, fs.constants.COPYFILE_EXCL));
  }

  return created;
}
