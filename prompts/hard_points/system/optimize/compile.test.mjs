import assert from "node:assert/strict";
import { test } from "node:test";
import { compileDefinitions, fingerprint, LIBRARY_DIR } from "./compile.mjs";

test("compiles and shares a deterministic step while retaining open steps", async () => {
  const text = "---\nname: example\nversion: 1.2.3\n---\n## Steps\n\n1. Run `npm test`\n2. Think\n";
  const result = await compileDefinitions([{ id: "a", text }, { id: "b", text }]);
  assert.equal(result.scripts.length, 1);
  assert.equal(result.scripts[0].path, `${LIBRARY_DIR}/npm-test-${fingerprint("npm test")}.mjs`);
  assert.deepEqual(result.scripts[0].users, ["a", "b"]);
  assert.ok(result.results.every(entry => entry.accepted && entry.after >= entry.before));
  assert.ok(result.results.every(entry => entry.version.to === "1.2.4"));
});

test("keeps the original definition when there is nothing to compile", async () => {
  const text = "## Steps\n\n1. Think\n";
  const result = await compileDefinitions([{ id: "a", text }]);
  assert.equal(result.results[0].accepted, false);
  assert.equal(result.results[0].definition, text);
});
