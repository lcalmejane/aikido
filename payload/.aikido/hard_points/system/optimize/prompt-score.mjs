#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { automationScore } from './automation-score.mjs';
import { frontmatterDescription } from './markdown.mjs';

const FILE = fileURLToPath(import.meta.url);

export function scorePrompt(text) {
  const { description, status } = frontmatterDescription(text);
  const automation = automationScore(text);
  const bytes = Buffer.byteLength(text, 'utf8');
  return {
    schemaVersion: 'aikido-prompt-score/1',
    method: 'static-signals-not-behavioral-validation',
    triggering: { descriptionPresent: status !== 'missing', descriptionStatus: status,
      descriptionCharacters: description === null ? null : [...description].length,
      doNotUseClause: description === null ? null : /\bdo not use\b/i.test(description), overlap: 'not-evaluated' },
    clarity: { numberedSteps: /^\s*\d+[.)]\s+/m.test(text), typedOutput: /\bjson\b/i.test(text),
      schemaLink: /\]\([^)]*(?:schema|contract)[^)]*\)/i.test(text),
      // Task preparation: the definition makes the agent profile the task, or links the concept, before acting.
      preparation: /task[- ]preparation|task profile|profil de (?:la )?tâche/i.test(text) },
    scope: { singleRole: 'not-evaluated', coreDuplication: 'not-evaluated' },
    safety: { previewMentioned: /\b(preview|dry.run|aperçu)\b/i.test(text),
      confirmationMentioned: /\b(confirm(?:ation|er)?|approv(?:al|e)|validation humaine)\b/i.test(text),
      missingToolStopMentioned: /(?:missing|absent|unavailable|indisponible|manquant)[\s\S]{0,100}(?:stop|abort|arrêt|refus)/i.test(text) },
    cost: { bytes, estimatedTokens: Math.ceil(bytes / 4), method: 'utf8-bytes/4-estimate' },
    automation: { score: automation.score, method: automation.method },
  };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(FILE)) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: prompt-score.mjs <markdown-file>');
    process.stdout.write(`${JSON.stringify(scorePrompt(readFileSync(resolve(process.argv[2]), 'utf8')))}\n`);
  } catch (error) {
    process.stderr.write(`prompt-score: ${error.message}\n`);
    process.exitCode = 1;
  }
}
