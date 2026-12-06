import { test } from "node:test";
import assert from "node:assert/strict";
import { complexity, complexityHeader, declaredLevel, levelOf } from "./complexity.mjs";

const script = "---\nname: x\n---\n# Étapes\n1. Lancer `node build.mjs`\n2. Lancer `npm test`\n";

test("même entrée, même résultat ; une commande scriptée et courte est low", () => {
  const a = complexity(script), b = complexity(script);
  assert.deepEqual(a, b);
  assert.equal(a.level, "low");
  assert.equal(a.source, "computed");
  assert.match(a.basis, /^sha256:[0-9a-f]{64}$/);
});

test("signaux cumulés : demande longue, critères, fichiers, mot-clé de risque → high, avec les raisons", () => {
  const result = complexity({ schemaVersion: "workflow/2", states: [
    { id: "a", type: "task", agent: "x", prompt: "fais" }, { id: "b", type: "choice", branches: [] },
    { id: "c", type: "parallel", branches: [] }, { id: "d", type: "task", agent: "x", prompt: "fais" },
    { id: "e", type: "task", agent: "x", prompt: "fais" }, { id: "fin", type: "terminal", outcome: "success" }] },
  { prompt: "mot ".repeat(700) + "migration du schéma", criteria: ["1", "2", "3", "4"], files: ["a", "b", "c", "d"] });
  assert.equal(result.level, "high");
  assert.ok(result.reasons.some(reason => reason.includes("mots")));
  assert.ok(result.reasons.some(reason => reason.includes("risque")));
});

test("une valeur déclarée l'emporte ; auto demande le calcul", () => {
  assert.equal(declaredLevel("---\ncomplexity: high\n---\ntexte"), "high");
  assert.equal(complexity("---\ncomplexity: high\n---\n1. `node a.mjs`").level, "high");
  assert.equal(complexity("---\ncomplexity: high\n---\n1. `node a.mjs`").source, "declared");
  assert.equal(complexity("---\ncomplexity: auto\n---\n1. `node a.mjs`").source, "computed");
  assert.equal(complexity("x", { declared: "medium" }).level, "medium");
});

test("seuils et plancher de classe", () => {
  assert.equal(levelOf(3), "low");
  assert.equal(levelOf(4), "medium");
  assert.equal(levelOf(7), "high");
  assert.equal(levelOf(0, "critical"), "high");
  assert.equal(levelOf(0, "implementation"), "medium");
});

test("en-tête : niveau, score A1 et empreinte", () => {
  const header = complexityHeader(script);
  assert.deepEqual(Object.keys(header), ["complexity", "automation", "complexity_basis"]);
  assert.equal(header.automation, 1);
});
