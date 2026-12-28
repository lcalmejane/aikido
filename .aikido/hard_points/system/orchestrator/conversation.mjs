#!/usr/bin/env node
// Finds, in the transcript of the current conversation, what the person said and what was answered.
// Read-only. Prints short dated excerpts, never the transcript. Words first; meaning too when Kimono's engine is installed.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const USAGE = `Usage:
  conversation.mjs search "<words>" [--limit 5] [--who person|agent] [--since 2026-01-31] [--file transcript.jsonl]
  conversation.mjs pack "<text of the card>" [--budget 900] [--who person|agent] [--since 2026-01-31] [--file transcript.jsonl]
  conversation.mjs show <number> [--file transcript.jsonl]`;

export const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const words = (text) => fold(text).match(/[\p{L}\p{N}_]{3,}/gu) ?? [];
const stem = (word) => (word.length > 4 ? word.slice(0, Math.max(4, word.length - 2)) : word);

/** Transcript of the running session, or the reason why there is none. */
export function transcript(env = process.env, home = homedir()) {
  const id = env.CLAUDE_CODE_SESSION_ID;
  if (!id) return { error: 'no_transcript', message: 'This host does not say where its conversation is kept. Ask the coordinator for the missing rule, or pass --file.' };
  const root = join(env.CLAUDE_CONFIG_DIR || join(home, '.claude'), 'projects');
  const folders = existsSync(root) ? readdirSync(root) : [];
  const file = folders.map((folder) => join(root, folder, `${id}.jsonl`)).find((path) => existsSync(path));
  return file ? { file } : { error: 'no_transcript', message: `No transcript of session ${id} under ${root}. Ask the coordinator for the missing rule, or pass --file.` };
}

const clean = (text) => text
  .replace(/<system-reminder[^>]*>[\s\S]*?<\/system-reminder[^>]*>/g, ' ')
  .replace(/<ide_[a-z_]+>[\s\S]*?<\/ide_[a-z_]+>/g, ' ')
  .trim();
const automatic = (text) => /^(<(task-notification|agent-message|local-command|command-name|bash-)|\[Request interrupted|\[SYSTEM NOTIFICATION|Another Claude session|This session is being continued)/.test(text);
const texts = (content) => (typeof content === 'string' ? content
  : Array.isArray(content) ? content.filter((part) => part?.type === 'text').map((part) => part.text).join('\n') : '');

/** Message of one transcript line: { who, text, at }, or null for anything else (tools, thinking, reminders). */
export function message(line) {
  if (!/"type":\s*"(user|assistant|queued_command)"/.test(line)) return null;
  let entry;
  try { entry = JSON.parse(line); } catch { return null; }
  if (entry.isMeta || entry.isSidechain || entry.isCompactSummary) return null;
  let who; let text;
  if (entry.type === 'assistant') { who = 'agent'; text = texts(entry.message?.content); }
  else if (entry.type === 'user') {
    who = 'person';
    const answers = entry.toolUseResult?.answers;
    text = answers && typeof answers === 'object'
      ? Object.entries(answers).map(([question, answer]) => `${question} -> ${answer}`).join('\n')
      : texts(entry.message?.content);
  } else if (entry.type === 'attachment' && entry.attachment?.type === 'queued_command' && entry.attachment.origin?.kind === 'human') {
    who = 'person'; text = texts(entry.attachment.prompt);
  } else return null;
  text = clean(text);
  if (!text || (who === 'person' && automatic(text))) return null;
  return { who, text, at: (entry.timestamp ?? '').slice(0, 16) };
}

export async function messages(file) {
  const found = []; let number = 0; const seen = new Set();
  for await (const line of createInterface({ input: createReadStream(file), crlfDelay: Infinity })) {
    number += 1;
    const item = message(line);
    if (!item) continue;
    // A resumed session copies its earlier lines.
    const key = `${item.who}|${item.at}|${item.text}`;
    if (seen.has(key)) continue;
    seen.add(key); found.push({ number, ...item });
  }
  return found;
}

function excerpt(text, stems, size) {
  if (text.length <= size) return text;
  // Same length as the text, so that positions stay true.
  const plain = Array.from(text, (char) => { const one = fold(char); return one.length === char.length ? one : ' '.repeat(char.length); }).join('');
  const hits = stems.flatMap((word) => { const at = plain.indexOf(word); return at < 0 ? [] : [at]; }).sort((a, b) => a - b);
  let start = 0; let best = 0;
  for (const at of hits) {
    const count = hits.filter((other) => other >= at && other < at + size - 80).length;
    if (count > best) { best = count; start = Math.max(0, at - 80); }
  }
  return `${start ? '… ' : ''}${text.slice(start, start + size)}${start + size < text.length ? ' …' : ''}`;
}

/** Best messages for the words: rare words weigh more, the person's words come first. */
export function search(list, query, { limit = 5, who, since, size = 300 } = {}) {
  const stems = [...new Set(words(query).map(stem))];
  if (!stems.length) return [];
  const pool = list.filter((item) => (!who || item.who === who) && (!since || item.at >= since))
    .map((item) => { const starts = new Set(); for (const word of words(item.text)) for (const one of stems) if (word.startsWith(one)) starts.add(one); return { item, starts }; });
  const weight = new Map(stems.map((one) => [one, Math.log(1 + pool.length / (1 + pool.filter(({ starts }) => starts.has(one)).length))]));
  const ranked = pool.filter(({ starts }) => starts.size)
    .map(({ item, starts }) => ({ item, score: [...starts].reduce((sum, one) => sum + weight.get(one), 0) / (1 + Math.log10(1 + item.text.length / 400)) }))
    .sort((a, b) => b.score - a.score || b.item.number - a.item.number);
  return ['person', 'agent'].flatMap((name) => ranked.filter(({ item }) => item.who === name).slice(0, limit))
    .map(({ item }) => ({ ...item, text: excerpt(item.text, stems, size) }));
}

/** Kimono's embedding engine and its multilingual model on this machine, or null. */
export function engine(env = process.env, home = homedir()) {
  const inside = (folder, name) => (existsSync(folder) ? readdirSync(folder).filter((entry) => entry.startsWith(name)).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map((entry) => join(folder, entry)) : []);
  const binary = [env.KIMONO_SEMANTIC_BIN, ...inside(join(home, '.vscode', 'extensions'), 'ai-kido.kimono-rag-mcp-')
    .flatMap((folder) => ['kimono-semantic', 'kimono-semantic.exe'].map((name) => join(folder, 'native', 'bin', name)))].find((path) => path && existsSync(path));
  const model = [env.KIMONO_MODELS_DIR, ...[['Library', 'Application Support'], ['.config'], ['AppData', 'Roaming']]
    .map((parts) => join(home, ...parts, 'Code', 'User', 'globalStorage', 'ai-kido.kimono-rag-mcp', 'models'))]
    .flatMap((folder) => (folder ? inside(folder, 'multilingual-fast-') : [])).find((path) => existsSync(join(path, 'model.safetensors')));
  return binary && model ? { binary, model } : null;
}

/** Vectors of the texts, 32 per request, from an engine started for this call and stopped after it. */
async function embed({ binary, model }, groups) {
  const folder = mkdtempSync(join(tmpdir(), 'aikido-conversation-'));
  const child = spawn(binary, ['--worker', model], { stdio: ['pipe', 'pipe', 'ignore'] });
  try {
    const batches = groups.flatMap(({ usage, texts }) => Array.from({ length: Math.ceil(texts.length / 32) }, (_, i) => ({ usage, texts: texts.slice(i * 32, i * 32 + 32) })));
    const vectors = await new Promise((done, fail) => {
      const found = new Map(); let rest = '';
      const timer = setTimeout(() => fail(new Error('timeout')), 15_000);
      child.on('error', fail); child.on('exit', () => fail(new Error('stopped'))); child.stdin.on('error', fail);
      child.stdout.setEncoding('utf8').on('data', (data) => {
        const lines = (rest + data).split('\n'); rest = lines.pop();
        for (const line of lines) {
          let reply; try { reply = JSON.parse(line); } catch { continue; }
          if (!reply.ok || !Array.isArray(reply.result?.vectors)) { fail(new Error(reply.error ?? 'no vectors')); return; }
          found.set(Number(reply.id), reply.result.vectors);
        }
        if (found.size === batches.length) { clearTimeout(timer); done(batches.flatMap((_, i) => found.get(i))); }
      });
      batches.forEach((batch, i) => {
        const path = join(folder, `${i}.json`);
        writeFileSync(path, JSON.stringify({ operation: 'embed', model, ...batch }), { mode: 0o600 });
        child.stdin.write(`${JSON.stringify({ version: 1, id: String(i), operation: 'request', requestPath: path, priority: 'query' })}\n`);
      });
    });
    return vectors;
  } finally { child.removeAllListeners('exit'); child.kill(); rmSync(folder, { recursive: true, force: true }); }
}

function passages(text, size = 750) {
  const parts = []; let current = '';
  for (const piece of text.split(/(?<=[.!?\n])\s+/).flatMap((one) => one.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g')) ?? [])) {
    if (current && current.length + piece.length > size) { parts.push(current); current = ''; }
    current += (current ? ' ' : '') + piece;
  }
  return current.trim() ? [...parts, current] : parts;
}

/** For each query, the messages closest in meaning, each with the passage that answers; null without an engine. */
export async function closest(list, queries, { who, since, size = 300, tool = engine() } = {}) {
  const pool = list.filter((item) => (!who || item.who === who) && (!since || item.at >= since));
  const parts = pool.flatMap((item) => passages(item.text).map((text) => ({ item, text })));
  if (!tool || !parts.length || !queries.length) return null;
  let vectors;
  try { vectors = await embed(tool, [{ usage: 'query', texts: queries }, { usage: 'document', texts: parts.map(({ text }) => text) }]); } catch { return null; }
  return queries.map((_, at) => {
    const best = new Map();
    parts.forEach(({ item, text }, i) => {
      const vector = vectors[queries.length + i];
      const score = vectors[at].reduce((sum, value, k) => sum + value * vector[k], 0);
      if (score > (best.get(item)?.score ?? -Infinity)) best.set(item, { score, text });
    });
    return [...best].sort((a, b) => b[1].score - a[1].score).map(([item, { text }]) => ({ ...item, text: text.length > size ? `${text.slice(0, size)} …` : text }));
  });
}

/** One list out of several, each giving its next best in turn: words and meaning miss different messages. */
export function inTurn(lists) {
  const taken = new Map();
  for (let i = 0; i < Math.max(0, ...lists.map((one) => one.length)); i += 1) for (const one of lists) if (one[i] && !taken.has(one[i].number)) taken.set(one[i].number, one[i]);
  return [...taken.values()];
}

/** What to join to a brief: the best messages for each sentence of the card, within the budget, in the order they were said. */
export async function pack(list, card, { budget = 900, who = 'person', since, tool, size = 300 } = {}) {
  const queries = [card, ...card.split(/(?<=[.!?;\n])\s+/).filter((one) => words(one).length > 2)].filter((one, i, all) => all.indexOf(one) === i).slice(0, 32);
  const near = await closest(list, queries, { who, since, size, ...(tool === undefined ? {} : { tool }) });
  const ranked = inTurn(queries.flatMap((query, i) => [search(list, query, { limit: 20, who, since, size }), (near?.[i] ?? []).slice(0, 20)]));
  const chosen = []; let left = budget * 4;
  for (const item of ranked) { left -= item.text.length + 40; if (left < 0) break; chosen.push(item); }
  return { items: chosen.sort((a, b) => a.number - b.number), meaning: Boolean(near) };
}

async function main(args) {
  const [command, subject, ...rest] = args;
  const options = {};
  for (let i = 0; i < rest.length; i += 2) {
    if (!/^--(limit|who|since|file|budget)$/.test(rest[i]) || rest[i + 1] === undefined) throw new Error(USAGE);
    options[rest[i].slice(2)] = rest[i + 1];
  }
  const limit = Number(options.limit ?? 5); const budget = Number(options.budget ?? 900);
  if (!['search', 'pack', 'show'].includes(command) || !subject?.trim() || !(limit > 0) || !(budget > 0) || (options.who && !['person', 'agent'].includes(options.who))) throw new Error(USAGE);
  const source = options.file ? { file: options.file } : transcript();
  if (source.error) { console.error(`${source.error}: ${source.message}`); return 2; }
  const list = await messages(source.file);
  let found; let meaning = false;
  if (command === 'show') found = list.filter((item) => item.number === Number(subject));
  else if (command === 'pack') ({ items: found, meaning } = await pack(list, subject, { ...options, budget }));
  else {
    const near = (await closest(list, [subject], options))?.[0];
    meaning = Boolean(near);
    found = ['person', 'agent'].flatMap((who) => inTurn([search(list, subject, { ...options, limit }), near ?? []].map((one) => one.filter((item) => item.who === who))).slice(0, who === 'person' || options.who ? limit : Math.ceil(limit / 2)));
  }
  if (!found.length) { console.log('Nothing found. Try other words the person would use.'); return 1; }
  for (const { number, who, at, text } of found) console.log(`#${number} ${at} ${who}: ${text}\n`);
  if (command !== 'show') console.log(`Found by ${meaning ? 'words and meaning' : 'words only'}. Whole message: show <number>. The latest word of the person wins.`);
  return 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => { console.error(error.message); process.exitCode = 1; });
}
