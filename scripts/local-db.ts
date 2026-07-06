// Local dev Postgres via embedded-postgres (real PG 17 binaries from
// node_modules, no Docker/Homebrew needed). Data persists in .localdb/.
//
//   pnpm db:local          # start (initialises on first run), Ctrl-C to stop
//
// Point DATABASE_URL at it in .env.local:
//   postgresql://postgres:postgres@127.0.0.1:54322/sales_saas_dev
//
// Why: the shared Supabase dev DB lives in ap-southeast-1 (~450ms/query from
// here), which floors every page render at ~0.5s. Local PG makes dev renders
// near-instant. Remote stays the source of truth for staging data.

import EmbeddedPostgres from "embedded-postgres";
import { existsSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const DATA_DIR = resolve(import.meta.dirname, "..", ".localdb");
const PORT = 54322;
const DB_NAME = "sales_saas_dev";

// npm tarballs strip symlinks, so the darwin binary package ships
// libicudata.68.2.dylib but the binaries link against libicudata.68.dylib.
// Upstream fixes this in a postinstall hook, but pnpm blocks dependency
// build scripts by default — recreate the symlinks ourselves. Both packages
// gate `./package.json` behind `exports`, so resolve main entries instead.
function fixDylibSymlinks(): void {
  if (process.platform !== "darwin") return;
  const require_ = createRequire(import.meta.url);
  const platformRequire = createRequire(require_.resolve("embedded-postgres"));
  const platformMain = platformRequire.resolve(`@embedded-postgres/darwin-${process.arch}`);
  const libDir = join(dirname(platformMain), "..", "native", "lib");
  if (!existsSync(libDir)) return;

  for (const file of readdirSync(libDir)) {
    const m = file.match(/^(lib.+?)\.(\d+)(?:\.\d+)*\.dylib$/);
    if (!m) continue;
    // Both alias forms are referenced by the binaries: libfoo.N.dylib and libfoo.dylib.
    for (const alias of [`${m[1]}.${m[2]}.dylib`, `${m[1]}.dylib`]) {
      const aliasPath = join(libDir, alias);
      if (alias !== file && !existsSync(aliasPath)) {
        symlinkSync(file, aliasPath);
        console.error(`linked ${alias} -> ${file}`);
      }
    }
  }
}

async function main(): Promise<void> {
  fixDylibSymlinks();

  // A cluster is only valid once initdb finished (PG_VERSION exists). A
  // partially-initialised directory from a crashed first run must be removed
  // or initdb refuses to run.
  const initialised = existsSync(join(DATA_DIR, "PG_VERSION"));
  if (!initialised && existsSync(DATA_DIR)) {
    rmSync(DATA_DIR, { recursive: true, force: true });
  }
  const firstRun = !initialised;

  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: "postgres",
    password: "postgres",
    port: PORT,
    persistent: true,
    onLog: () => {}, // keep stdout quiet; errors still surface below
    onError: (msg) => console.error(msg),
  });

  if (firstRun) {
    console.error(`Initialising local Postgres in ${DATA_DIR} …`);
    await pg.initialise();
  }

  await pg.start();
  if (firstRun) {
    await pg.createDatabase(DB_NAME);
  }

  console.error(
    `✓ Local Postgres ready: postgresql://postgres:postgres@127.0.0.1:${PORT}/${DB_NAME}`,
  );

  const stop = async (): Promise<void> => {
    console.error("Stopping local Postgres …");
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
}

main().catch((err) => {
  console.error("local-db failed:", err);
  process.exit(1);
});
