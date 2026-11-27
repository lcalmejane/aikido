import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { compileDefinitions, fingerprint, LIBRARY_DIR, scriptSource } from "./compile.mjs";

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

test("compiled commands preserve literal arguments without a shell", t => {
  const root = mkdtempSync(join(tmpdir(), "aikido-compile-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const target = join(root, "args.mjs");
  const script = join(root, "compiled.mjs");
  writeFileSync(target, "process.stdout.write(JSON.stringify(process.argv.slice(2)));");
  writeFileSync(script, scriptSource(`node "${target}" "a  b"`));
  const run = spawnSync(process.execPath, [script, "extra arg"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), ["a  b", "extra arg"]);
  assert.equal(fingerprint("npm  test"), fingerprint("npm test"));
  assert.notEqual(fingerprint('node script.mjs "a  b"'), fingerprint('node script.mjs "a b"'));
});

test("shell syntax stays in the original definition with a warning", async () => {
  const text = "## Steps\n\n1. Run `git status | grep main`\n";
  const result = await compileDefinitions([{ id: "a", text }]);
  assert.equal(result.results[0].accepted, false);
  assert.equal(result.results[0].definition, text);
  assert.match(result.results[0].reason, /syntaxe shell/);
  assert.equal(result.scripts.length, 0);
  assert.throws(() => scriptSource("sh -c 'echo ok'"), /shell interpreter/);
});
