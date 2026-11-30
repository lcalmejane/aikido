// Part automatisée statique (A1, capacites-agents § 8) : lecture de la définition d'un skill, d'une commande, d'un agent
// ou d'un workflow `workflow/2`. score = Σ poids(étapes déterministes) / Σ poids(étapes) ; une étape assistée compte 0,5,
// une étape ouverte 0. Aucun appel LLM, aucune estimation de coût : même entrée → même sortie.
// CLI : `node scripts/automation-score.mjs <fichier.md|fichier.workflow.md|definition.json>` → JSON sur la sortie standard.

import { readFileSync, existsSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const WEIGHT = { deterministic: 1, assisted: 0.5, open: 0 };
const round = value => Math.round(value * 100) / 100;
const scriptFile = /(?:^|[\s`'"(/])[\w./-]*[\w-]\.(?:mjs|cjs|js|ts|sh|py)\b/;
const shellCommand = /`(?:node|npx|npm|pnpm|bash|sh|git|rtk|aikido|docker|python3?|make|jq|grep|sed)\s[^`]+`/;
const schemaOutput = /\b(?:json|schema|schéma|task-result\/\d|task-request\/\d)\b/i;
const validated = /\b(?:valid|vérifi|conform|strict|return|renvoi|retourne|sortie|output)/i;
const stepHeading = /^#{2,4}\s+.*\b(?:steps?|étapes?|workflow|process(?:us)?|procédure|instructions|exécution|execution|déroulé)\b/i;

/** Classe d'une étape écrite en prompt, avec la raison (toujours renseignée). */
export function classifyStep(text, tools = []) {
  const step = String(text);
  if (scriptFile.test(step) || shellCommand.test(step)) return { class: "deterministic", reason: "appel de script ou de commande" };
  for (const name of tools) {
    if (new RegExp(`\`${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[({][^\`]*[)}]\``).test(step)) {
      return { class: "deterministic", reason: `outil ${name} à arguments fixes` };
    }
  }
  if (schemaOutput.test(step) && validated.test(step)) return { class: "assisted", reason: "LLM sous schéma de sortie validé" };
  return { class: "open", reason: "étape en prompt" };
}

function summarize(steps, extra = {}) {
  const total = steps.reduce((sum, step) => sum + step.weight, 0);
  const done = steps.reduce((sum, step) => sum + step.weight * WEIGHT[step.class], 0);
  return { score: total ? round(done / total) : 0, method: "static", steps, ...extra };
}

/** Étapes d'une définition Markdown : liste numérotée de premier niveau, sinon puces sous un titre d'étapes, sinon les
 *  phrases du texte (hors titres, commentaires et blocs de code). Les blocs de code ne sont pas découpés. */
export function markdownSteps(text) {
  const lines = String(text).replace(/\r\n/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, "").split("\n");
  const numbered = [], bullets = [];
  let fence = false, underSteps = false, current;
  for (const line of lines) {
    if (/^\s*```/.test(line)) { fence = !fence; if (current) current.text += `\n${line}`; continue; }
    if (fence) { if (current) current.text += `\n${line}`; continue; }
    if (/^#{1,6}\s/.test(line)) { underSteps = stepHeading.test(line); current = undefined; continue; }
    const number = line.match(/^ ?\d+[.)]\s+(.*)$/);
    const bullet = line.match(/^ ?[-*]\s+(.*)$/);
    if (number) { current = { text: number[1] }; numbered.push(current); }
    else if (bullet && underSteps) { current = { text: bullet[1] }; bullets.push(current); }
    else if (current && /^\s{2,}\S/.test(line)) current.text += `\n${line.trim()}`;
    else if (!line.trim()) continue;
    else current = undefined;
  }
  const found = numbered.length ? numbered : bullets;
  if (found.length) return found.map(item => item.text);
  let prose = "", inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
    if (!inFence && !/^#{1,6}\s|^\s*<!--|^\s*>/.test(line)) prose += ` ${line.trim()}`;
  }
  // Phrase : se termine par . ! ? suivi d'un espace ; un point dans du code (`a.mjs`) ne coupe pas.
  return prose.replace(/`[^`]*`/g, code => code.replace(/[.!?]/g, "\u0000")).split(/(?<=[.!?])\s+/)
    .map(sentence => sentence.replace(/\u0000/g, ".").trim()).filter(sentence => /[A-Za-zÀ-ÿ]{3}/.test(sentence));
}

export function markdownAutomation(text, { tools = [] } = {}) {
  const found = markdownSteps(text);
  if (!found.length) return summarize([{ id: "prompt", label: "Définition entière", class: "open", weight: 1, reason: "aucune étape listée" }]);
  return summarize(found.map((step, index) => {
    const label = step.split("\n")[0].replace(/\*\*/g, "").slice(0, 120);
    return { id: `step-${index + 1}`, label, weight: 1, ...classifyStep(step, tools) };
  }));
}

/** Classe d'un état `workflow/2` : un état Auto scripté vaut 1, l'exécution du moteur (choix déterministe, parallèle,
 *  attente) est déterministe, un agent sous schéma de sortie est assisté, un prompt libre ou une approbation est ouvert. */
function stateStep(state) {
  const manual = state.mode === "manual";
  const label = typeof state.label === "object" ? state.label?.fr ?? state.label?.en ?? state.id : state.label ?? state.id;
  const step = (cls, reason) => ({ id: state.id, label, class: manual && cls !== "open" ? "open" : cls, weight: 1,
    reason: manual && cls !== "open" ? "état manuel (action humaine)" : reason });
  switch (state.type) {
    case "task":
      if (state.script && !state.agent && !state.prompt) return step("deterministic", "script");
      if (state.output?.schema) return step("assisted", "agent sous schéma de sortie validé");
      return step("open", "agent en prompt");
    case "choice": return state.decide ? step("assisted", "décision d'agent parmi des options énumérées") : step("deterministic", "choix déterministe");
    case "parallel": case "wait": return step("deterministic", "exécuté par le moteur");
    case "approval": return { id: state.id, label, class: "open", weight: 1, reason: "décision humaine" };
    default: return undefined;
  }
}
function hookSteps(state) {
  return ["pre", "post"].flatMap(phase => (state.hooks?.[phase] ?? []).map(hook => ({
    id: `${state.id}.${hook.id}`, label: `${phase} ${hook.id}`, weight: 1,
    ...(hook.script && !hook.agent ? { class: "deterministic", reason: "hook scripté" }
      : hook.output ? { class: "assisted", reason: "hook d'agent sous sortie nommée" } : { class: "open", reason: "hook d'agent en prompt" }),
  })));
}
export function workflowAutomation(definition) {
  const steps = (definition?.states ?? []).flatMap(state => { const own = stateStep(state); return own ? [own, ...hookSteps(state)] : []; });
  return summarize(steps.length ? steps : [{ id: "empty", label: "Aucun état", class: "open", weight: 1, reason: "workflow vide" }]);
}

/** Agrégat d'un agent : moyenne de sa propre définition et des skills ou commandes qu'il appelle (poids égal). */
export function aggregateAutomation(own, parts) {
  const scored = parts.filter(part => part && typeof part.score === "number");
  if (!scored.length) return own;
  const score = round((own.score + scored.reduce((sum, part) => sum + part.score, 0)) / (scored.length + 1));
  return { ...own, score, aggregates: scored.map(({ kind, id, score: value }) => ({ kind, id, score: value })) };
}

/** Point d'entrée unique : définition Markdown, fichier `.workflow.md` (bloc JSON) ou objet `workflow/2`. */
export function automationScore(input, options = {}) {
  if (input && typeof input === "object") return workflowAutomation(input);
  const text = String(input ?? "");
  const block = text.match(/\n```json\n([\s\S]*?)\n```/);
  if (block) {
    try { const definition = JSON.parse(block[1]); if (definition?.schemaVersion === "workflow/2") return workflowAutomation(definition); } catch { /* Markdown ordinaire */ }
  }
  return markdownAutomation(text, options);
}


/**
 * Part mesurée (A2) : repliée depuis le flux d'événements EV (D26) d'une ou plusieurs exécutions réelles.
 * Unités = états et hooks exécutés (`step.done`) ; un script compte 1, un worker agent 0. Jetons consommés = somme des
 * `worker.result` ; jetons évités = unités scriptées × moyenne par worker de ces exécutions (estimation, jamais une
 * facture ; `null` sans worker mesuré). `null` tant qu'aucune unité n'a été exécutée.
 */
export function measuredAutomation(events) {
  const list = Array.isArray(events) ? events : [];
  const done = list.filter(event => event?.type === "step.done");
  const units = done.flatMap(event => [{ id: event.state, by: event.by },
    ...(event.hooks ?? []).map(hook => ({ id: `${event.state}.${hook.id}`, by: hook.by }))]).filter(unit => unit.by === "script" || unit.by === "agent");
  if (!units.length) return null;
  const scripted = units.filter(unit => unit.by === "script").length;
  const results = list.filter(event => event?.type === "worker.result" && event.tokens);
  const used = results.reduce((sum, event) => sum + (event.tokens.input ?? 0) + (event.tokens.output ?? 0), 0);
  return {
    score: round(scripted / units.length), method: "measured", at: done.at(-1).at ?? null, workflows: [...new Set(done.map(event => event.workflow))],
    steps: units.map(unit => ({ id: unit.id, label: unit.id, class: unit.by === "script" ? "deterministic" : "open", weight: 1,
      reason: unit.by === "script" ? "exécuté par script, sans appel LLM" : "exécuté par un worker agent" })),
    tokens: { used, avoided: results.length ? Math.round(used / results.length * scripted) : null, basis: "estimate" },
  };
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    if (process.argv.length !== 3) throw new Error("Usage: automation-score.mjs <definition.md|definition.json>");
    const path = process.argv[2];
    const text = readFileSync(path, "utf8");
    const input = path.endsWith(".json") ? JSON.parse(text) : text;
    process.stdout.write(`${JSON.stringify(automationScore(input))}\n`);
  } catch (error) {
    process.stderr.write(`automation-score: ${error.message}\n`);
    process.exitCode = 1;
  }
}
