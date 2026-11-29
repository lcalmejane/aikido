import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { migrateLegacyDir, rewriteLinks } from '../../.aikido/hard_points/system/maj/scripts/migrate-aikido-dir.mjs';

function project(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'aikido-dir-migration-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, text) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), text); };
  put('prompts/index.md', '# KB\nSee [gen](gen/index.md) and `prompts/spec/`.\n');
  put('prompts/gen/index.md', '# Gen\n');
  put('CLAUDE.md', '@AGENTS.md\n@prompts/gen/learned.md\n');
  put('AGENTS.md', 'Entry: [`/prompts/index.md`](prompts/index.md)\n');
  put('.github/prompts/init-aikido.prompt.md', 'Read prompts/index.md, keep .github/prompts/ as is.\n');
  put('.aikido/state/features.json', '{}\n');
  return { root, put };
}

test('links point at .aikido/ while host prompt directories keep their name', () => {
  assert.equal(rewriteLinks('@prompts/gen/x.md and /prompts/index.md'), '@.aikido/gen/x.md and /.aikido/index.md');
  assert.equal(rewriteLinks('.github/prompts/a.md .codex/prompts/b.md system-prompts/c'), '.github/prompts/a.md .codex/prompts/b.md system-prompts/c');
});

test('dry run plans the move and the link updates without writing', t => {
  const { root } = project(t);
  const plan = migrateLegacyDir(root, { dryRun: true });
  assert.equal(plan.status, 'planned');
  assert.deepEqual(plan.moved, ['prompts/gen -> .aikido/gen', 'prompts/index.md -> .aikido/index.md']);
  assert.deepEqual(plan.links.sort(), ['.aikido/index.md', '.github/prompts/init-aikido.prompt.md', 'AGENTS.md', 'CLAUDE.md']);
  assert.ok(existsSync(join(root, 'prompts/index.md')));
});

test('migration merges into an existing .aikido/ state and rewrites links', t => {
  const { root } = project(t);
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'legacy'], { cwd: root });
  const result = migrateLegacyDir(root);
  assert.equal(result.status, 'migrated');
  assert.equal(existsSync(join(root, 'prompts')), false);
  assert.ok(existsSync(join(root, '.aikido/state/features.json')));
  assert.equal(readFileSync(join(root, 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n@.aikido/gen/learned.md\n');
  assert.match(readFileSync(join(root, '.aikido/index.md'), 'utf8'), /`\.aikido\/spec\/`/);
  assert.equal(readFileSync(join(root, '.github/prompts/init-aikido.prompt.md'), 'utf8'), 'Read .aikido/index.md, keep .github/prompts/ as is.\n');
  const status = execFileSync('git', ['status', '--porcelain'], { cwd: root }).toString();
  assert.match(status, /^R {2}prompts\/gen\/index\.md -> \.aikido\/gen\/index\.md$/m);
  assert.equal(migrateLegacyDir(root).status, 'none');
});

test('a name clash or a symlinked legacy directory moves nothing', t => {
  const { root, put } = project(t);
  put('.aikido/gen/other.md', 'x');
  assert.throws(() => migrateLegacyDir(root), /Name clash in \.aikido\/: gen \(nothing moved\)/);
  assert.ok(existsSync(join(root, 'prompts/index.md')));
  rmSync(join(root, 'prompts'), { recursive: true });
  symlinkSync(join(root, '.aikido'), join(root, 'prompts'));
  assert.throws(() => migrateLegacyDir(root), /not a plain directory/);
});
