import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { closest, inTurn, messages, pack, search, transcript } from '../../.aikido/hard_points/system/orchestrator/conversation.mjs';

const script = resolve(import.meta.dirname, '../../.aikido/hard_points/system/orchestrator/conversation.mjs');
const at = (minute) => `2026-01-02T10:${String(minute).padStart(2, '0')}:00.000Z`;
const user = (text, minute, more = {}) => ({ type: 'user', timestamp: at(minute), message: { content: text }, ...more });
const agent = (part, minute) => ({ type: 'assistant', timestamp: at(minute), message: { content: [part] } });
const LINES = [
  user('Garde toutes les données', 1),
  user([{ type: 'text', text: 'Ne pas ENREGISTRER les données temporaires<system-reminder>secret du rappel</system-reminder>' }], 2),
  agent({ type: 'text', text: 'Les données temporaires sont effacées.' }, 3),
  agent({ type: 'tool_use', name: 'Bash', input: { command: 'temporaires' } }, 4),
  user([{ type: 'tool_result', content: 'temporaires lues' }], 5),
  user('<task-notification>temporaires</task-notification>', 6),
  user('résumé des temporaires', 7, { isCompactSummary: true }),
  user('temporaires, côté sous-agent', 8, { isSidechain: true }),
  { type: 'attachment', timestamp: at(9), attachment: { type: 'queued_command', origin: { kind: 'human' }, prompt: [{ type: 'text', text: 'et le bouton en bleu' }] } },
  { type: 'attachment', timestamp: at(10), attachment: { type: 'queued_command', prompt: 'bouton automatique' } },
  user([{ type: 'tool_result', content: 'ok' }], 11, { toolUseResult: { answers: { 'Quelle police ?': 'Inter' } } }),
  user([{ type: 'text', text: 'Ne pas ENREGISTRER les données temporaires' }], 2),
];

function home(t) {
  const root = mkdtempSync(join(tmpdir(), 'aikido-conversation-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'projects', 'p'), { recursive: true });
  const file = join(root, 'projects', 'p', 'abc.jsonl');
  writeFileSync(file, `${LINES.map((line) => JSON.stringify(line)).join('\n')}\n{"type":"user", coupé`);
  return { file, env: { ...process.env, HOME: root, USERPROFILE: root, KIMONO_SEMANTIC_BIN: '', CLAUDE_CONFIG_DIR: root, CLAUDE_CODE_SESSION_ID: 'abc' } };
}

test('only what the person and the agent said is kept', async (t) => {
  const list = await messages(home(t).file);
  assert.deepEqual(list.map(({ number, who, text }) => [number, who, text]), [
    [1, 'person', 'Garde toutes les données'], [2, 'person', 'Ne pas ENREGISTRER les données temporaires'],
    [3, 'agent', 'Les données temporaires sont effacées.'], [9, 'person', 'et le bouton en bleu'], [11, 'person', 'Quelle police ? -> Inter'],
  ]);
});

test('the person comes first, accents and endings do not matter, a long message is cut around the words', async (t) => {
  const list = await messages(home(t).file);
  assert.deepEqual(search(list, 'enregistre donnee temporaire').map(({ number }) => number).slice(0, 1), [2]);
  assert.deepEqual(search(list, 'temporaires', { who: 'agent' }).map(({ number }) => number), [3]);
  assert.deepEqual(search(list, 'temporaires', { since: '2026-01-03' }), []);
  const [found] = search([{ number: 1, who: 'person', at: '', text: `${'é '.repeat(3000)}la règle bleue${' fin'.repeat(3000)}` }], 'regle bleue', { size: 200 });
  assert.match(found.text, /la règle bleue/); assert.ok(found.text.length < 210);
});

test('the command finds the running session, and says when the host has no transcript', (t) => {
  const { env } = home(t);
  assert.match(execFileSync(process.execPath, [script, 'search', 'bouton'], { env, encoding: 'utf8' }), /^#9 2026-01-02T10:09 person: et le bouton en bleu/);
  assert.match(execFileSync(process.execPath, [script, 'show', '3'], { env, encoding: 'utf8' }), /effacées/);
  assert.equal(spawnSync(process.execPath, [script, 'search', 'introuvable'], { env }).status, 1);
  const none = spawnSync(process.execPath, [script, 'search', 'bouton'], { env: { ...env, CLAUDE_CODE_SESSION_ID: '' }, encoding: 'utf8' });
  assert.equal(none.status, 2); assert.match(none.stderr, /no_transcript/);
  assert.equal(transcript({ CLAUDE_CODE_SESSION_ID: '../x' }, '/nowhere').error, 'no_transcript');
});

test('words and meaning give their best in turn, and a pack keeps to its budget in the order things were said', async (t) => {
  assert.deepEqual(inTurn([[{ number: 1 }, { number: 2 }], [{ number: 3 }, { number: 1 }]]).map(({ number }) => number), [1, 3, 2]);
  const list = await messages(home(t).file);
  const all = await pack(list, 'Un bouton. Les données temporaires.', { tool: null });
  assert.equal(all.meaning, false);
  assert.deepEqual(all.items.map(({ number }) => number), [1, 2, 9]);
  assert.equal((await pack(list, 'Les données temporaires.', { tool: null, budget: 25 })).items.length, 1);
});

test('an engine finds a message that shares no word; a broken one leaves the words', { skip: process.platform === 'win32' }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'aikido-engine-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  const binary = join(root, 'engine');
  writeFileSync(binary, `#!${process.execPath}
const fs = require('node:fs');
require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, requestPath } = JSON.parse(line); const { texts } = JSON.parse(fs.readFileSync(requestPath, 'utf8'));
  console.log(JSON.stringify({ id, ok: true, result: { vectors: texts.map((text) => (/bleu|couleur/.test(text) ? [1, 0] : [0, 1])) } }));
});
`); chmodSync(binary, 0o755);
  const list = await messages(home(t).file);
  const [near] = await closest(list, ['couleur'], { tool: { binary, model: 'm' } });
  assert.equal(near[0].number, 9);
  assert.equal(await closest(list, ['couleur'], { tool: { binary: join(root, 'absent'), model: 'm' } }), null);
});
