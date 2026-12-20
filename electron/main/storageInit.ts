/**
 * First use of a directory as the storage of the app (AGENTS_MD_STORAGE): what has to be in it is created, so
 * the user can point the settings to an empty directory (usually a fresh "git init") and press Save, instead of
 * reading errors "snippets doesn't exist", "config.json can't be read" and making them by hand.
 *
 * Called by saveEnv() of ./env.ts, only on Save of the settings - never when the app just starts: a storage
 * which lost its files while the app was not looking should be reported, not silently made empty again.
 *
 *   const created = initStorage("/Users/me/agents-md-store");
 *   // ["/Users/me/agents-md-store/snippets", "/Users/me/agents-md-store/config.json"]   - what was missing
 *   // []                                                                                 - nothing to do
 *
 * - the directory itself has to exist: it is not created (a typo in the path would make a directory somewhere)
 * - snippets/: created when missing
 * - config.json: created with DEFAULT_CONFIG when missing. An existing file is never touched, also a broken one
 * - projects/ and reports/ are created by the check of the env vars (../express/lib/envCheck.ts), as always
 * - nothing is thrown: what could not be created is reported by that check right after
 */
import fs from "node:fs";
import path from "node:path";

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

export function initStorage(storage: string): string[] {
  const created: string[] = [];

  try {
    if (!path.isAbsolute(storage) || !fs.statSync(storage).isDirectory()) {
      return created;
    }

    const snippets = path.join(storage, "snippets");

    if (!fs.existsSync(snippets)) {
      fs.mkdirSync(snippets);

      created.push(snippets);
    }

    const config = path.join(storage, "config.json");

    if (!fs.existsSync(config)) {
      // "wx": never over an existing file
      fs.writeFileSync(config, `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`, { flag: "wx" });

      created.push(config);
    }
  } catch (e) {}

  return created;
}
