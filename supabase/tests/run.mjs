// npm run test:db — runs every supabase/tests/*.test.mjs.
// Each test file default-exports `async (setup) => failures`.

import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { setup } from "./harness.mjs";

const dir = dirname(fileURLToPath(import.meta.url));
const only = process.argv[2];
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".test.mjs") && (!only || f.includes(only)))
  .sort();

let failures = 0;
for (const f of files) {
  console.log(`\n${f}`);
  const { default: run } = await import(pathToFileURL(join(dir, f)).href);
  try {
    failures += await run(setup);
  } catch (e) {
    console.log(`  FAIL  crashed: ${e.message}`);
    failures++;
  }
}

console.log(failures ? `\n${failures} check(s) FAILED` : `\nAll checks passed (${files.length} files)`);
process.exit(failures ? 1 : 0);
