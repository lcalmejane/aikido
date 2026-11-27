// Compilation et harmonisation (K1, capacites § 7) : sans dépendance, copié avec le moteur portable.
// Découper → classer → générer un script `.mjs` par étape déterministe → harmoniser (empreinte) → réécrire la
// définition → vérifier (équivalence des scripts, part automatisée) → monter la version (patch).
import { createHash } from "node:crypto";
import { markdownAutomation, markdownSteps, classifyStep } from "./automation-score.mjs";

export const LIBRARY_DIR = ".aikido/scripts/lib";
const command = /`((?:node|npx|npm|pnpm|bash|sh|git|rtk|aikido|docker|python3?|make|jq|grep|sed)\s[^`]+)`/;

const normalize = text => String(text).trim().replace(/\s+/g, " ");
export const fingerprint = text => createHash("sha256").update(normalize(text)).digest("hex").slice(0, 12);
const slug = text => normalize(text).split(" ").slice(0, 2).join("-").replace(/[^\w-]+/g, "").toLowerCase() || "step";

/** Script généré : rejoue la commande d'origine (arguments supplémentaires ajoutés), `--print` l'affiche sans l'exécuter. */
export function scriptSource(cmd) {
  return `#!/usr/bin/env node
// Généré par la compilation AI-KIDO (K1). Empreinte ${fingerprint(cmd)}. Ne pas modifier à la main : recompiler.
import { spawnSync } from "node:child_process";
export const command = ${JSON.stringify(normalize(cmd))};
const args = process.argv.slice(2);
if (args[0] === "--print") { process.stdout.write(command + "\\n"); process.exit(0); }
const quoted = args.map(arg => "'" + arg.replace(/'/g, "'\\\\''") + "'").join(" ");
const run = spawnSync(quoted ? command + " " + quoted : command, { shell: true, stdio: "inherit" });
process.exit(run.status ?? 1);
`;
}

export function scriptTest(path, cmd) {
  return `import assert from "node:assert/strict";
import { test } from "node:test";
import { command } from "./${path.split("/").pop()}";
test("${path} rejoue la commande d'origine", () => assert.equal(command, ${JSON.stringify(normalize(cmd))}));
`;
}

function bumpVersion(text) {
  const match = /^---\n[\s\S]*?^version:\s*["']?(\d+)\.(\d+)\.(\d+)["']?\s*$/m.exec(text);
  if (!match) return { text, from: null, to: null };
  const from = `${match[1]}.${match[2]}.${match[3]}`, to = `${match[1]}.${match[2]}.${Number(match[3]) + 1}`;
  return { text: text.replace(/^(version:\s*["']?)\d+\.\d+\.\d+/m, `$1${to}`), from, to };
}

/**
 * Compile une ou plusieurs définitions Markdown. `items` : [{ id, text }]. `library` : empreinte → chemin des scripts
 * partagés déjà présents. `propose(step)` (facultatif, LLM sous schéma) renvoie une commande pour une étape ouverte.
 * Résultat par élément : avant/après, scripts, définition réécrite, version, `accepted` et `reason`.
 */
export async function compileDefinitions(items, { tools = [], library = {}, propose } = {}) {
  const uses = new Map(); // empreinte → commande, éléments
  const plans = [];
  for (const item of items) {
    const before = markdownAutomation(item.text, { tools });
    const steps = [];
    for (const [index, step] of markdownSteps(item.text).entries()) {
      const found = classifyStep(step, tools);
      let cmd = command.exec(step)?.[1];
      if (!cmd && found.class === "open" && propose) cmd = (await propose(step)) || undefined;
      if (!cmd || /^node\s+\S+\.mjs\b/.test(cmd) && cmd.includes(LIBRARY_DIR)) { steps.push({ index, class: found.class }); continue; }
      const fp = fingerprint(cmd);
      if (!uses.has(fp)) uses.set(fp, { cmd: normalize(cmd), items: new Set() });
      uses.get(fp).items.add(item.id);
      steps.push({ index, class: "deterministic", cmd, fp, proposed: found.class !== "deterministic" });
    }
    plans.push({ item, before, steps });
  }
  const pathOf = fp => library[fp] ?? `${LIBRARY_DIR}/${slug(uses.get(fp).cmd)}-${fp}.mjs`;
  const scripts = [...uses].map(([fp, use]) => ({
    path: pathOf(fp), fingerprint: fp, command: use.cmd, shared: use.items.size > 1 || fp in library,
    existing: fp in library, users: [...use.items].sort(),
    source: scriptSource(use.cmd), test: scriptTest(pathOf(fp), use.cmd),
  }));
  const results = plans.map(({ item, before, steps }) => {
    let text = item.text;
    const sources = markdownSteps(item.text);
    for (const step of steps.filter(entry => entry.fp)) {
      const call = `\`node ${pathOf(step.fp)}\``;
      text = step.proposed ? text.replace(sources[step.index].split("\n")[0], `${sources[step.index].split("\n")[0]} — ${call}`)
        : text.replace(`\`${step.cmd}\``, call);
    }
    const compiled = steps.some(step => step.fp);
    const version = compiled ? bumpVersion(text) : { text, from: null, to: null };
    const after = markdownAutomation(version.text, { tools });
    const own = scripts.filter(script => script.users.includes(item.id));
    // Vérification : même nombre d'étapes, chaque script rejoue exactement la commande remplacée, part non dégradée.
    const equivalent = own.every(script => normalize(script.command) === script.command);
    const accepted = compiled && after.steps.length === before.steps.length && equivalent && after.score >= before.score;
    const reason = !compiled ? "aucune étape déterministe à compiler"
      : !accepted ? "qualité mesurée en baisse : compilation refusée" : "compilée";
    return { id: item.id, before: before.score, after: after.score, steps: after.steps, scripts: own.map(script => script.path),
      definition: accepted ? version.text : item.text, version: accepted ? { from: version.from, to: version.to } : null, accepted, reason };
  });
  return { schemaVersion: "compile/1", results, scripts, harmonized: scripts.filter(script => script.shared).length };
}
