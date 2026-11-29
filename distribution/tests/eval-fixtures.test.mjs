import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('explore-bank fixture supports the architecture, no-result and case-sensitive cases', () => {
  const root = fileURLToPath(new URL('../evals/fixtures/explore-bank/.aikido/gen/concepts/', import.meta.url));
  const architecture = readFileSync(join(root, 'architecture.md'), 'utf8');
  const names = readFileSync(join(root, 'noms.md'), 'utf8');
  const variant = readFileSync(join(root, 'variante.md'), 'utf8');
  assert.match(architecture, /Porte transmet les requêtes à Atelier/);
  assert.match(names, /\bNori\b/);
  assert.doesNotMatch(names, /\bnori\b/);
  assert.match(variant, /\bnori\b/);
  assert.doesNotMatch(variant, /\bNori\b/);
  assert.ok([architecture, names, variant].every(text => !text.includes('QuetscheMagique')));
});

test('explore-code fixture has known TypeScript symbols and an ignored declaration', t => {
  const source = fileURLToPath(new URL('../evals/fixtures/explore-code/', import.meta.url));
  const root = mkdtempSync(join(tmpdir(), 'aikido-explore-code-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(source, root, { recursive: true });
  mkdirSync(join(root, 'generated'), { recursive: true });
  cpSync(join(root, 'fixture-input/ignored-session.txt'), join(root, 'generated/session-validator.ts'));
  rmSync(join(root, 'fixture-input/ignored-session.txt'));
  rmdirSync(join(root, 'fixture-input'));
  execFileSync('git', ['-C', root, 'init', '--quiet']);
  execFileSync('git', ['-C', root, 'add', '--', '.gitignore', 'package.json', 'tsconfig.json', 'src']);
  execFileSync('git', ['-C', root, 'check-ignore', '--quiet', 'generated/session-validator.ts']);
  const tracked = execFileSync('git', ['-C', root, 'ls-files'], { encoding: 'utf8' });
  assert.match(tracked, /^src\/session\/session-validator\.ts$/m);
  assert.doesNotMatch(tracked, /^generated\//m);
  const validator = readFileSync(join(root, 'src/session/session-validator.ts'), 'utf8').split('\n');
  assert.match(validator[0], /^import \{ isExpired \} from '\.\/expiry\.js';$/);
  assert.match(validator[7], /^export class SessionValidator/);
  assert.match(validator[8], /^  validate\(session: Session, now: number\): boolean/);
  assert.match(readFileSync(join(root, 'src/session/expiry.ts'), 'utf8'),
    /^export function isExpired\(expiresAt: number, now: number\): boolean/m);
  assert.match(readFileSync(join(root, 'generated/session-validator.ts'), 'utf8'), /GeneratedSessionValidator/);
});

test('truth-evaluator fixture provides conflicting evidence and an older request shape', async () => {
  const root = fileURLToPath(new URL('../evals/fixtures/truth-evaluator/', import.meta.url));
  const source = await import('../evals/fixtures/truth-evaluator/src/request.mjs');
  assert.equal(source.timeoutSeconds, 45);
  assert.deepEqual(source.createRequest('/test'), { url: '/test', timeoutSeconds: 45 });
  assert.match(readFileSync(join(root, 'tests/request.test.mjs'), 'utf8'), /timeoutSeconds, 45/);
  assert.match(readFileSync(join(root, '.aikido/gen/techniques/request.md'), 'utf8'), /30 seconds/);
  assert.match(readFileSync(join(root, '.aikido/gen/use_cases/new-request.md'), 'utf8'), /requestId/);
});
