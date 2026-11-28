#!/usr/bin/env node
// learned-budget/1 — keeps the always-read learned.md under its rules budget (T8).
// Beyond MAX_LINES rule lines, the least severe then oldest rules move to techniques/learned/<scope>.md and are
// listed under "## Scoped files" with their rule ids. Preview by default; --write applies.
//   node learned-budget.mjs [--file prompts/gen/learned.md] [--max 40] [--write]
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_LINES = 40;
export const SCOPED_DIR = 'techniques/learned'; // relative to learned.md, as /learn documents
const RULE = /^### (L-([a-z0-9]+)-\d+)\b/;

export function parseLearned(text) {
  const lines = text.split('\n');
  const start = lines.indexOf('## Rules');
  const end = lines.findIndex((line, index) => index > start && /^## /.test(line));
  if (start < 0 || end < 0) throw new Error('learned.md needs "## Rules" followed by another "## " section');
  const rules = [];
  for (let index = start + 1; index < end; index += 1) {
    const match = lines[index].match(RULE);
    if (match) rules.push({ id: match[1], scope: match[2], lines: [] });
    if (rules.length) rules.at(-1).lines.push(lines[index]);
  }
  for (const rule of rules) while (rule.lines.at(-1) === '') rule.lines.pop();
  return { lines, start, end, rules };
}

const ruleLines = rules => rules.reduce((sum, rule) => sum + rule.lines.length, 0);

// As /learn documents: least severe first, then oldest (Meta first=); critical rules stay always-read.
const SEVERITY = { minor: 0, major: 1 };
const meta = (rule, key) => rule.lines.join('\n').match(new RegExp(`\\b${key}=([^ |\\n]+)`))?.[1];

export function planBudget(text, max = MAX_LINES) {
  const { rules } = parseLearned(text);
  const candidates = rules.filter(rule => meta(rule, 'severity') !== 'critical')
    .map((rule, index) => ({ rule, index, rank: SEVERITY[meta(rule, 'severity')] ?? 1, first: meta(rule, 'first') ?? '9999' }))
    .sort((x, y) => x.rank - y.rank || x.first.localeCompare(y.first) || x.index - y.index);
  const out = new Set();
  for (const { rule } of candidates) {
    if (ruleLines(rules.filter(item => !out.has(item))) <= max) break;
    out.add(rule);
  }
  const kept = rules.filter(rule => !out.has(rule));
  const moved = [];
  for (const rule of rules.filter(item => out.has(item))) {
    const group = moved.find(item => item.scope === rule.scope) ?? moved[moved.push({ scope: rule.scope, ids: [], rules: [] }) - 1];
    group.ids.push(rule.id); group.rules.push(rule);
  }
  return { ruleLines: ruleLines(rules), keptLines: ruleLines(kept), max, kept, moved };
}

export function applyBudget(text, plan, readScoped = () => null) {
  const { lines, start, end } = parseLearned(text);
  const body = plan.kept.length ? plan.kept.flatMap(rule => [...rule.lines, '']) : ['_No rule learned yet._', ''];
  let rest = lines.slice(end);
  const files = {};
  for (const { scope, ids, rules } of plan.moved) {
    const path = `${SCOPED_DIR}/${scope}.md`;
    const previous = readScoped(path) ?? `# Learned rules — ${scope}\n\n> Scoped file of [learned.md](../../learned.md), read when its trigger matches.\n`;
    const fresh = rules.filter(rule => !previous.includes(`### ${rule.id} `) && !previous.includes(`### ${rule.id}\n`));
    files[path] = `${previous.replace(/\n*$/, '\n')}${fresh.map(rule => `\n${rule.lines.join('\n')}\n`).join('')}`;
    const entry = `- [\`${path}\`](${path}) — **trigger**: ${scope} (${ids.join(', ')}).`;
    const at = rest.indexOf('## Scoped files');
    if (at < 0) rest = ['## Scoped files', '', entry, '', ...rest];
    else {
      let index = at + 1;
      while (index < rest.length && !/^## |^---$/.test(rest[index])) index += 1;
      const section = rest.slice(at + 1, index).filter(line => line !== '_None yet._' && !line.includes(`(${path})`));
      while (section.at(-1) === '') section.pop();
      rest = [...rest.slice(0, at + 1), ...(section.length ? section : ['']), entry, '', ...rest.slice(index)];
    }
  }
  return { learned: [...lines.slice(0, start + 1), '', ...body, ...rest].join('\n'), files };
}

function cli(argv) {
  const arg = (name, fallback) => { const index = argv.indexOf(name); return index >= 0 ? argv[index + 1] : fallback; };
  const file = resolve(arg('--file', 'prompts/gen/learned.md'));
  const max = Number(arg('--max', MAX_LINES));
  if (!Number.isSafeInteger(max) || max < 1) throw new Error('Invalid --max');
  const text = readFileSync(file, 'utf8');
  const plan = planBudget(text, max);
  const summary = { ruleLines: plan.ruleLines, keptLines: plan.keptLines, max, overBudget: plan.ruleLines > max,
    moved: plan.moved.map(({ scope, ids }) => ({ scope, ids })) };
  if (!argv.includes('--write') || !plan.moved.length) return { ...summary, written: false };
  const base = dirname(file);
  const result = applyBudget(text, plan, path => (existsSync(join(base, path)) ? readFileSync(join(base, path), 'utf8') : null));
  for (const [path, content] of Object.entries(result.files)) {
    mkdirSync(dirname(join(base, path)), { recursive: true });
    writeFileSync(join(base, path), content);
  }
  writeFileSync(file, result.learned);
  return { ...summary, written: true, files: Object.keys(result.files) };
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === fileURLToPath(import.meta.url)) {
  try { process.stdout.write(`${JSON.stringify(cli(process.argv.slice(2)))}\n`); }
  catch (error) { process.stderr.write(`learned-budget: ${error.message}\n`); process.exitCode = 1; }
}
