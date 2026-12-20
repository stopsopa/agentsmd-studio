// github edit  : https://github.com/stopsopa/xx/edit/main/templates/xx.ts

// in order to run any xx command with custom export env var:
// (shopt -s expand_aliases; export ENVFILE=.env.ci; xx "docker up")

// 🚀 -
// ✅ -
// ⚙️  -
// 🗑️  -
// 🛑 -
// to call other xx commands from inside any xx command use:
//    shopt -s expand_aliases && source ~/.bashrc
// after that just do:
//   xx <command_name>
const S = "\\";
const GRAY = "\x1b[38;5;244m",
  BLACK = "\x1b[30m",
  RED = "\x1b[31m",
  GREEN = "\x1b[32m",
  YELLOW = "\x1b[33m",
  BLUE = "\x1b[34m",
  MAGENTA = "\x1b[35m",
  CYAN = "\x1b[36m",
  WHITE = "\x1b[37m",
  BOLD = "\x1b[1m",
  REVERSE = "\x1b[7m",
  RESET = "\x1b[0m";

const enter = `printf '\n${GREEN}Press Enter to continue (any other key exits)...${RESET}\n';old=$(stty -g);stty -icanon -echo
IFS= read -r -n1 k 2>/dev/null||IFS= read -r k;stty "$old"
[ -n "$k" ]&&exit 0;`;

const esc = `printf '\n${GREEN}Press any key to continue (Esc to exit)...${RESET}\n';old=$(stty -g);stty -icanon -echo
IFS= read -r -n1 k 2>/dev/null||IFS= read -r k;stty "$old"
[ "$k" = "$(printf '\\033')" ]&&exit 0;`;

type Command = {
  // required. Shell script, written to xx_generated.sh and executed with /bin/bash
  command: string;
  // default: name of the command. Shown under the menu for the selected row
  description?: string;
  // default: false = run straight away
  // true = ask "Run command?" first (XX_CONFIRM=false skips the question)
  confirm?: boolean;
  // default: false = executed with /bin/bash as a separate process
  // true = sourced in the current shell (cd, export, source venv/bin/activate stay after it ends)
  source?: boolean;
  // default: 0. Lower goes first: negative = top, positive = bottom
  // commands with the same order stay in the order of this file
  order?: number;
};

type Commands = Record<string, Command>;

type Ctx = {
  // arguments given after the name of the command: xx <name> [args]
  args: string[];
  // directory xx was called in. The script of the command is executed there,
  // also when this file lives somewhere else (xx --config <path>, XX_CONFIG)
  cwd: string;
  // absolute path of this file
  configPath: string;
  // absolute path of the directory of this file, to reach files living next to it:
  //   command: `/bin/bash "${ctx.configDir}/xx/tool.sh" "\${@}"`
  configDir: string;
};

/**
 * Commands of this repository (AgentsMD Studio: electron app + rust matcher, see PLAN.md and docs/CONTEXT.md).
 * Every command works on the repository of this file (cd to it first), no matter where xx was called.
 *
 * TypeScript is executed directly by node / electron (native type stripping), the only thing which is built
 * is the bundle of the UI (scripts/build.ts) and the rust binary (electron/matcher/compile.sh).
 */
export default (setup: Commands, ctx: Ctx): Commands => {
  return {
    [`help`]: {
      command: `
set -e

cat <<EEE

  🐙 GitHub: $(git ls-remote --get-url origin | awk '{\$1=\$1};1' | tr -d '\\n' | sed -E 's/git@github\\.com:([^/]+)\\/(.+)\\.git/https:\\/\\/github.com\\/\\1\\/\\2/g')

  AgentsMD Studio - electron app (mac arm64) around the agents_md tool: library of snippets for AGENTS.md / CLAUDE.md

  plan of the migration:   PLAN.md
  what the tool is:        docs/CONTEXT.md
  endpoints:               docs/ENDPOINTS.md
  matcher (rust):          docs/MATCHER.md
  ui:                      docs/UI.md

  first time:   xx install && xx doctor && xx dev
  settings of the installed app:   ~/.config/agentsmd-studio/.env   (written by the app, screen Settings)
  settings of "xx dev":            var/dev.env                      (its own file: own matcher process)

EEE
`,
      description: `what this project is, where the docs are`,
    },
    [`server`]: {
      command: `
PORT="\${1:-4286}"
TARGET="${ctx.configDir}"

# port taken by something else (other project with the same default): take the next free one
while lsof -nP -iTCP:"\${PORT}" -sTCP:LISTEN > /dev/null 2>&1; do
    echo "port \${PORT} already in use, trying \$((PORT + 1))"
    PORT="\$((PORT + 1))"
done

cat <<EEE

    serving: \${TARGET}
    http://localhost:\${PORT}

EEE

# detect python version and run one or another version
cd "\${TARGET}"
if python3 -c "import http.server" > /dev/null 2>&1; then
    echo -e "\\nrunning: python3 -m http.server \${PORT}\\n"
    python3 -m http.server \${PORT}
elif python -c "import http.server" > /dev/null 2>&1; then
    echo -e "\\nrunning: python -m http.server \${PORT}\\n"
    python -m http.server \${PORT}
elif python -c "import SimpleHTTPServer" > /dev/null 2>&1; then
    echo -e "\\nrunning: python -m SimpleHTTPServer \${PORT}\\n"
    python -m SimpleHTTPServer \${PORT}
else
    echo -e "\\nPython http server module not found\\n"
    exit 1
fi
`,
      description: `simple static http server (python) of the root of the repository. Argument: port, default 4286 -> http://localhost:4286 (port in use: next free one is taken, the url is printed)`,
    },
    [`install`]: {
      command: `
set -e
cd "${ctx.configDir}"
pnpm install
cargo fetch --manifest-path electron/matcher/Cargo.toml
`,
      description: `install all dependencies: node packages (pnpm install, electron binary included) and rust crates of matcher (cargo fetch)`,
    },
    [`doctor`]: {
      command: `
set -e
cd "${ctx.configDir}"
node scripts/doctor.ts "\${@}"
`,
      description: `is this machine ready for development: node vs .nvmrc / .tool-versions, pnpm, cargo + target aarch64-apple-darwin, node_modules, matcher binary, bundle of the UI  [scripts/doctor.ts]`,
    },
    [`compile`]: {
      command: `
set -e
cd "${ctx.configDir}"
/bin/bash electron/matcher/compile.sh
`,
      description: `compile matcher (rust, release) -> electron/matcher/target/release/matcher  [electron/matcher/compile.sh]`,
    },
    [`build`]: {
      command: `
set -e
cd "${ctx.configDir}"
/bin/bash electron/matcher/compile.sh
node scripts/build.ts
`,
      description: `everything which has to be built: matcher (rust) + bundle of the UI (esbuild -> electron/ui/dist). The main process is not built, electron runs its *.ts directly  [scripts/build.ts]`,
    },
    [`dev`]: {
      command: `
set -e
cd "${ctx.configDir}"
/bin/bash electron/matcher/compile.sh
node scripts/build.ts
mkdir -p var
export AGENTSMD_STUDIO_ENV_FILE="${ctx.configDir}/var/dev.env"
node_modules/.bin/electron . "\${@}"
`,
      description: `build everything and start the app from the sources for manual testing. Its settings: var/dev.env (not the file of the installed app), protocol agentsmd-studio-dev://. Argument: deep link to open, e.g. "agentsmd-studio-dev://project?git=git@github.com:me/app.git&cwd=/Users/me/Workspace/app"`,
    },
    [`test`]: {
      command: `
set -e
cd "${ctx.configDir}"
cargo test --manifest-path electron/matcher/Cargo.toml
/bin/bash electron/matcher/test.sh
node --test "electron/**/*.test.ts"
`,
      description: `all tests: rust unit tests (cargo test), bash tests of the matcher binary (electron/matcher/test.sh), node tests (node --test electron/**/*.test.ts)`,
    },
    [`test link cli`]: {
      command: `
set -e
mkdir -p ~/.config/agentsmd-studio
ln -sfn "${ctx.configDir}/electron/cli/agentsmd" ~/.config/agentsmd-studio/agentsmd
ls -la ~/.config/agentsmd-studio/agentsmd
`,
      description: `link the command "agentsmd" to the script of this repository: ~/.config/agentsmd-studio/agentsmd -> electron/cli/agentsmd (instead of the one inside of the installed app). Back: button "Install" of the app, Settings, tab "Advanced"`,
    },
    [`type`]: {
      command: `
set -e
cd "${ctx.configDir}"
node_modules/.bin/tsc --noEmit -p tsconfig.json
`,
      description: `typescript check of the whole codebase (tsconfig.json: __linked, node_modules, bundles and vendored builds are excluded). Nothing is emitted`,
    },
    [`icon`]: {
      command: `
set -e
cd "${ctx.configDir}"
/bin/bash scripts/icon.sh
`,
      description: `generate the icon of the app from fav/01-document-match.svg -> electron/resources/icon.icns (packaged app) + icon.png (Dock of xx dev). Only after the svg was changed, results are committed  [scripts/icon.sh]`,
    },
    [`dist`]: {
      command: `
set -e
cd "${ctx.configDir}"
/bin/bash electron/matcher/compile.sh
node scripts/build.ts
node_modules/.bin/electron-builder --mac --arm64 --publish never
ls -la release
`,
      description: `build everything and package the mac app (arm64, ad-hoc signed) -> release/*.dmg + *.zip  [electron-builder.yml]`,
    },
    [`hardlinks`]: {
      command: `
set -e
cd "${ctx.configDir}"
/bin/bash bash/hardlink/hardlink.sh hardlink.md "\${@}"
`,
      description: `keep path B linked to path A for every pair of hardlink.md (hardlinks / symlinks). Arguments are passed on: --unlink, --aggressive, --delete, --gitignore <file>  [bash/hardlink/hardlink.sh, see: --help]`,
    },
    ...setup,
  };
};
