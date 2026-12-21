#!/usr/bin/env node
// Deterministic splitter for the analyse skill: inputs above the token limit are cut into
// line ranges (never content) at headings, then blank lines, then any line.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const BYTES_PER_TOKEN = 4;
export const DEFAULT_MAX_TOKENS = 10000;
const tokens = text => Math.ceil(Buffer.byteLength(text, 'utf8') / BYTES_PER_TOKEN);

/** Split text into 1-based inclusive line ranges, each ≤ maxTokens unless one line alone exceeds it. */
export function splitText(text, maxTokens = DEFAULT_MAX_TOKENS) {
  if (typeof text !== 'string') throw new TypeError('text must be a string');
  if (!Number.isInteger(maxTokens) || maxTokens < 1) throw new RangeError('maxTokens must be a positive integer');
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  const cost = lines.map(line => Buffer.byteLength(line + '\n', 'utf8') / BYTES_PER_TOKEN);
  const total = tokens(text);
  const chunks = [];
  let start = 0;
  while (start < lines.length) {
    let sum = 0;
    let end = start;
    while (end < lines.length && sum + cost[end] <= maxTokens) sum += cost[end++];
    if (end === start) end = start + 1; // a single oversized line stays whole
    else if (end < lines.length) {
      const cut = (test) => { for (let i = end; i > start + Math.floor((end - start) / 2); i--) if (test(lines[i])) return i; return -1; };
      const at = [line => /^#{1,6} /.test(line), line => line.trim() === ''].map(cut).find(i => i > start);
      if (at !== undefined) end = at;
    }
    const slice = lines.slice(start, end).join('\n');
    chunks.push({ index: chunks.length, startLine: start + 1, endLine: end, estimatedTokens: tokens(slice) });
    start = end;
  }
  return { schemaVersion: 'aikido-analyse-split/1', method: 'utf8-bytes/4-estimate', maxTokens,
    estimatedTokens: total, split: chunks.length > 1, chunks };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, flag, value] = process.argv.slice(2);
  if (!file) { console.error('usage: split.mjs <file|-> [--max-tokens N]'); process.exit(2); }
  const max = flag === '--max-tokens' ? Number(value) : DEFAULT_MAX_TOKENS;
  const result = splitText(readFileSync(file === '-' ? 0 : file, 'utf8'), max);
  console.log(JSON.stringify(file === '-' ? result : { path: file, ...result }));
}
