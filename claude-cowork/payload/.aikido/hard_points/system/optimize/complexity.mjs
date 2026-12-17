// Complexité déterministe (CX-1) d'une tâche, d'une commande, d'un skill, d'un agent ou d'un workflow `workflow/2`.
// Aucun appel LLM : mêmes entrées → même niveau, mêmes points, mêmes raisons. Le niveau sert à apparier la tâche avec
// le niveau déclaré d'un fournisseur (low < medium < high en coût), à la place d'une grille de prix.
// CLI : `node complexity.mjs <fichier.md|fichier.workflow.md|definition.json>` → JSON sur la sortie standard.

import { createHash } from "node:crypto";
import { readFileSync, existsSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { automationScore } from "./automation-score.mjs";

export const LEVELS = ["low", "medium", "high"];
/** Valeurs acceptées dans un en-tête ou un formulaire ; `auto` demande le calcul. */
export const DECLARED = [...LEVELS, "auto"];

/** Poids et seuils : seule source, lue par le Core Agent et par `/optimize`. */
export const COMPLEXITY_RULES = {
  thresholds: { medium: 4, high: 7 },
  openShare: 4,
  states: [[8, 2], [4, 1]],
  branching: { each: 1, max: 2 },
  words: [[600, 2], [150, 1]],
  criteria: [[3, 1]],
  files: [[10, 2], [3, 1]],
  consents: [[2, 1]],
  hooks: 1,
  risk: { points: 1, words: ["migration", "sécurité", "securite", "security", "architecture", "refonte", "refactor", "refactoring",
    "authentification", "authentication", "chiffrement", "encryption", "concurrence", "concurrency", "production", "schéma", "schema"] },
  /** Plancher par classe de tâche (contrat de l'orchestrateur). */
  classFloor: { critical: "high", implementation: "medium" },
};

const step = (value, table) => { for (const [above, points] of table) if (value > above) return points; return 0; };
const rank = level => LEVELS.indexOf(level);
const words = text => (String(text ?? "").match(/[\p{L}\p{N}]+/gu) ?? []).length;
const stripFrontmatter = text => String(text ?? "").replace(/^---\n[\s\S]*?\n---\n/, "");

/** Niveau déclaré dans un en-tête YAML (`complexity: medium`), ou `undefined`. */
export function declaredLevel(text) {
  const head = String(text ?? "").match(/^---\n([\s\S]*?)\n---/);
  const value = head?.[1].match(/^complexity:\s*["']?([a-z]+)["']?\s*$/m)?.[1];
  return DECLARED.includes(value) ? value : undefined;
}

/** Niveau correspondant à un nombre de points, avec le plancher de la classe éventuelle. */
export function levelOf(points, taskClass, rules = COMPLEXITY_RULES) {
  const computed = points >= rules.thresholds.high ? "high" : points >= rules.thresholds.medium ? "medium" : "low";
  const floor = rules.classFloor[taskClass];
  return floor && rank(floor) > rank(computed) ? floor : computed;
}

/**
 * Complexité d'un élément. `input` : texte Markdown (commande, skill, agent, `.workflow.md`) ou objet `workflow/2`.
 * `context` : ce que la tâche déclare en plus de sa définition (demande, critères, fichiers, capacités, classe, niveau).
 */
export function complexity(input, context = {}, rules = COMPLEXITY_RULES) {
  const definition = input && typeof input === "object" ? input : undefined;
  const text = definition ? "" : String(input ?? "");
  const automation = context.automation ?? (input === undefined || input === "" ? undefined : automationScore(input));
  const states = definition?.states ?? workflowStates(text);
  const reasons = [];
  let points = 0;
  const add = (value, reason) => { if (value > 0) { points += value; reasons.push(`+${value} ${reason}`); } };

  if (automation) add(Math.round((1 - automation.score) * rules.openShare), `part non automatisée ${Math.round((1 - automation.score) * 100)} %`);
  const open = states.filter(state => state.type !== "terminal").length;
  add(step(open, rules.states), `${open} états`);
  const branching = states.filter(state => state.type === "choice" || state.type === "parallel").length;
  add(Math.min(branching * rules.branching.each, rules.branching.max), `${branching} embranchements`);
  const request = words(context.prompt) + words(stripFrontmatter(text));
  add(step(request, rules.words), `${request} mots`);
  const criteria = (context.criteria ?? []).length;
  add(step(criteria, rules.criteria), `${criteria} critères`);
  const files = (context.files ?? []).length;
  add(step(files, rules.files), `${files} fichiers`);
  const consents = (context.consents ?? []).length;
  add(step(consents, rules.consents), `${consents} capacités à consentement`);
  const hooks = (definition?.hooks?.length ?? 0) + states.reduce((sum, state) => sum + (state.hooks ? 1 : 0), 0);
  if (hooks) add(rules.hooks, "hooks d'hôte");
  const haystack = `${context.title ?? ""} ${context.prompt ?? ""} ${stripFrontmatter(text)}`.toLowerCase();
  const risk = rules.risk.words.find(word => new RegExp(`(^|[^\\p{L}])${word}([^\\p{L}]|$)`, "u").test(haystack));
  if (risk) add(rules.risk.points, `mot-clé de risque « ${risk} »`);

  const computed = levelOf(points, context.taskClass, rules);
  const declared = context.declared ?? declaredLevel(text);
  const fixed = declared && declared !== "auto";
  const basis = `sha256:${createHash("sha256").update(JSON.stringify({ input: definition ?? text, context: { ...context, automation: undefined } })).digest("hex")}`;
  return { level: fixed ? declared : computed, computed, points, source: fixed ? "declared" : "computed", reasons,
    automation: automation ? automation.score : null, basis };
}

/** États d'un `.workflow.md` (bloc JSON `workflow/2`), sinon aucun. */
function workflowStates(text) {
  const block = text.match(/\n```json\n([\s\S]*?)\n```/);
  if (!block) return [];
  try { const definition = JSON.parse(block[1]); return definition?.schemaVersion === "workflow/2" ? definition.states ?? [] : []; } catch { return []; }
}

/** En-tête à écrire : `complexity`, `automation`, `complexity_basis`. Une valeur déclarée n'est jamais remplacée. */
export function complexityHeader(text) {
  const result = complexity(text);
  return { complexity: result.level, automation: result.automation, complexity_basis: result.basis };
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const file = process.argv[2];
  if (!file) { console.error("usage: complexity.mjs <fichier>"); process.exit(2); }
  const raw = readFileSync(resolve(file), "utf8");
  const input = file.endsWith(".json") ? JSON.parse(raw) : raw;
  process.stdout.write(`${JSON.stringify(complexity(input), null, 2)}\n`);
}
