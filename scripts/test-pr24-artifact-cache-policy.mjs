import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");

const fragment = read("docs/ci-pendiente/pr24-artifact-cache-opt-in.yml");
const policy = read("docs/ci-pendiente/pr24-artifact-cache-opt-in.md");
const localWorkflow = read(".github/workflows/build-android-debug-local-pr24.yml");
const fullWorkflow = read(".github/workflows/build-android-debug-pr24.yml");
const active = `${localWorkflow}\n${fullWorkflow}`;

assert.match(fragment, /if:\s*\$\{\{\s*vars\.AWP_PR24_DEBUG_APK_ARTIFACT_OPT_IN\s*==\s*'true'\s*\}\}/);
assert.match(fragment, /actions\/upload-artifact@[0-9a-f]{40}/);
assert.match(fragment, /path:\s*expo\/android\/app\/build\/outputs\/apk\/debug\/app-debug\.apk/);
assert.match(fragment, /if-no-files-found:\s*error/);
assert.match(fragment, /retention-days:\s*1\b/);
assert.doesNotMatch(fragment, /secrets\.|gh release|release create|contents:\s*write/i);

assert.match(policy, /500 MB/);
assert.match(policy, /10 GB/);
assert.match(policy, /7 días/);
assert.match(policy, /no se habilita|no activé ninguna caché/i);
assert.match(policy, /52166108449/);

assert.doesNotMatch(active, /actions\/upload-artifact@|actions\/cache@|gradle\/actions\/setup-gradle@/);
assert.match(localWorkflow, /cancel-in-progress:\s*false/);
assert.match(localWorkflow, /replit\/update-infrastructure/);

console.log("OK: upload requires explicit opt-in and 1-day retention; active PR24 workflows still have no artifact or cache step.");
