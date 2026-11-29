import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { automationScore, measuredAutomation } from "./automation-score.mjs";

test("scores deterministic, assisted and open steps", () => {
  const result = automationScore("## Steps\n\n1. Run `node check.mjs`\n2. Return validated JSON\n3. Think\n");
  assert.deepEqual(result.steps.map(step => step.class), ["deterministic", "assisted", "open"]);
  assert.equal(result.score, 0.5);
  assert.equal(measuredAutomation([]), null);
});

test("CLI scores a definition and reports missing files", () => {
  const script = fileURLToPath(new URL("./automation-score.mjs", import.meta.url));
  const input = fileURLToPath(new URL("./SKILL.md", import.meta.url));
  const run = spawnSync(process.execPath, [script, input], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(JSON.parse(run.stdout).method, "static");
  const missing = spawnSync(process.execPath, [script, `${input}.missing`], { encoding: "utf8" });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /automation-score:/);
});
