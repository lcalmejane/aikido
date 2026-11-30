import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  chmodSync, closeSync, constants as C, existsSync,
  lstatSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync,
  symlinkSync, writeFileSync, writeSync, utimesSync,
} from 'node:fs';
import net from 'node:net';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { createBackup, MEMBERS } from '../../.aikido/hard_points/system/maj/scripts/create-backup.mjs';

const engine = fileURLToPath(new URL('../../.aikido/hard_points/system/maj/scripts/create-backup.mjs', import.meta.url));
const plan = fileURLToPath(new URL('../../.aikido/hard_points/system/maj/plans/plan-beginning.md', import.meta.url));

function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'aikido-maj-backup-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function source(t) {
  const root = fixture(t);
  const project = join(root, 'source with spaces');
  mkdirSync(project);
  writeFileSync(join(project, 'README.md'), 'fixture payload\n', { mode: 0o640 });
  return { root, project };
}

function guarded(t) {
  assert.ok(Number(process.versions.node.split('.')[0]) >= 24, 'Node.js 24+ required');
  assert.ok(['darwin', 'linux'].includes(process.platform), 'macOS or Linux required');
  assert.notEqual(C.O_NOFOLLOW, undefined, 'O_NOFOLLOW required');
  return true;
}

function run(entry, args, cwd, env = process.env) {
  const result = spawnSync(process.execPath, [entry, ...args], {
    cwd, env, encoding: 'utf8', timeout: 15000,
  });
  assert.ifError(result.error);
  return result;
}

function tar(args, path) {
  return tarRun([...args, path]);
}

function tarRun(args) {
  const result = spawnSync('tar', args, { encoding: 'utf8', timeout: 15000 });
  if (result.error?.code === 'ENOENT') return null;
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function tarHeaders(archive) {
  const bytes = gunzipSync(readFileSync(archive));
  const entries = [];
  for (let offset = 0; offset + 512 <= bytes.length; ) {
    const header = bytes.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const rawSize = header.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim();
    const size = rawSize ? Number.parseInt(rawSize, 8) : 0;
    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const prefix = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    entries.push({ header, name: prefix ? `${prefix}/${name}` : name });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return entries;
}

function tarNumber(header, offset, width) {
  const value = header.subarray(offset, offset + width).toString('ascii').replace(/\0.*$/, '').trim();
  return BigInt(`0o${value || '0'}`);
}

test('Node-only writer creates a tar-compatible tgz with long Unicode paths and preserved links/modes', async (t) => {
  if (!guarded(t)) return;
  const { root, project } = source(t);
  mkdirSync(join(project, '.claude'));
  const component = 'segment-'.repeat(13);
  const deep = join(project, '.claude', component, component, component);
  mkdirSync(deep, { recursive: true });
  const requestedName = 'déjà-世界-📦.txt';
  const unicodeName = requestedName.normalize('NFD');
  writeFileSync(join(deep, unicodeName), 'long-path fixture'); // same bytes on every file system
  chmodSync(join(deep, unicodeName), 0o604);
  const outside = join(root, 'outside-secret');
  writeFileSync(outside, 'must not be dereferenced');
  symlinkSync('README.md', join(project, 'AGENTS.md'));
  symlinkSync(outside, join(project, '.claude', 'external-link'));

  const diagnostics = [];
  const archive = await createBackup(project, 'aikido-verif-backup', {
    diagnostic: (message) => diagnostics.push(message),
  });
  assert.equal(dirname(archive), join(project, 'backups'));
  assert.equal(lstatSync(archive).mode & 0o777, 0o600);
  assert.ok(readFileSync(archive).subarray(0, 2).equals(Buffer.from([0x1f, 0x8b])));
  assert.ok(lstatSync(join(project, 'AGENTS.md')).isSymbolicLink());
  assert.ok(lstatSync(join(project, '.claude', 'external-link')).isSymbolicLink());
  assert.equal(readFileSync(outside, 'utf8'), 'must not be dereferenced');
  assert.equal(diagnostics.filter((message) => message.startsWith('Skipping')).length, MEMBERS.length - 3);

  const listed = tar(['-tzf'], archive);
  if (listed === null) return t.skip('Local tar unavailable for compatibility check');
  assert.equal(tarRun(['-xOzf', archive, 'README.md']), 'fixture payload\n');
  assert.match(listed, new RegExp(`\\.claude/${component}/${component}/${component}/${unicodeName}`));
  assert.match(listed, /README\.md/);
  assert.match(listed, /\.claude\/external-link/);
  assert.doesNotMatch(listed, /backups/);
  const verbose = tar(['-tvzf'], archive);
  assert.match(verbose, /-rw-r-----.*README\.md/);
  assert.match(verbose, /lrwx.*AGENTS\.md.*README\.md/);
  assert.match(verbose, /lrwx.*external-link/);
  assert.ok(verbose.includes('-rw----r--'));
  assert.ok(verbose.normalize('NFD').includes(unicodeName));

  const headers = tarHeaders(archive);
  for (const [member, sourcePath] of [
    ['README.md', join(project, 'README.md')],
    ['AGENTS.md', join(project, 'AGENTS.md')],
  ]) {
    const entry = headers.find(({ name }) => name === member);
    const stat = lstatSync(sourcePath, { bigint: true });
    assert.ok(entry, `tar entry missing: ${member}`);
    assert.equal(tarNumber(entry.header, 108, 8), stat.uid);
    assert.equal(tarNumber(entry.header, 116, 8), stat.gid);
  }
});

test('high numeric uid/gid values use PAX and remain readable without ownership extraction', async (t) => {
  if (!guarded(t)) return;
  const { project } = source(t);
  mkdirSync(join(project, '.claude'));
  const file = join(project, '.claude', 'owner');
  const link = join(project, '.claude', 'owner-link');
  writeFileSync(file, 'owner fixture\n');
  symlinkSync('owner', link);
  const uid = 2_097_152n;
  const gid = 2_097_153n;
  const highOwner = (path, stat) => path === file || path === link
    ? { uid, gid }
    : stat;
  const archive = await createBackup(project, undefined, {
    diagnostic() {}, ownerOverride: highOwner,
  });
  const tarBytes = gunzipSync(readFileSync(archive));
  const paxText = tarBytes.toString('utf8');
  assert.equal(paxText.match(/uid=2097152\n/g)?.length, 2);
  assert.equal(paxText.match(/gid=2097153\n/g)?.length, 2);
  for (const name of ['.claude/owner', '.claude/owner-link']) {
    const entry = tarHeaders(archive).find((candidate) => candidate.name === name);
    assert.ok(entry, `tar entry missing: ${name}`);
    assert.equal(tarNumber(entry.header, 108, 8), 0n);
    assert.equal(tarNumber(entry.header, 116, 8), 0n);
  }
  const listing = tar(['-tzf'], archive);
  if (listing === null) return t.skip('Local tar unavailable for PAX ownership check');
  assert.match(listing, /\.claude\/owner(?:\n|$)/);
  assert.match(listing, /\.claude\/owner-link(?:\n|$)/);
  assert.equal(tarRun(['-xOzf', archive, '.claude/owner']), 'owner fixture\n');
});
test('exclusive collision handling preserves files and symlinks and retries unique names', async (t) => {
  if (!guarded(t)) return;
  const { root, project } = source(t);
  const backups = join(project, 'backups');
  mkdirSync(backups);
  const sentinel = join(root, 'sentinel');
  writeFileSync(sentinel, 'untouched');
  writeFileSync(join(backups, 'aikido-backup-collision.tgz'), 'existing');
  symlinkSync(sentinel, join(backups, 'aikido-backup-link.tgz'));
  const suffixes = ['collision', 'link', 'unique'];
  const path = await createBackup(project, undefined, {
    diagnostic() {}, suffix: () => suffixes.shift(),
  });
  assert.equal(path, join(backups, 'aikido-backup-unique.tgz'));
  await assert.rejects(createBackup(project, undefined, {
    diagnostic() {}, suffix: () => 'collision',
  }), /collisions exhausted/);
  assert.equal(readFileSync(sentinel, 'utf8'), 'untouched');
  assert.equal(readFileSync(join(backups, 'aikido-backup-collision.tgz'), 'utf8'), 'existing');
  assert.ok(lstatSync(join(backups, 'aikido-backup-link.tgz')).isSymbolicLink());
});

test('concurrent same-name attempts never overwrite each other', async (t) => {
  if (!guarded(t)) return;
  const { project } = source(t);
  const results = await Promise.all(['one', 'two'].map((next) => {
    let attempt = 0;
    return createBackup(project, undefined, {
      diagnostic() {}, suffix: () => attempt++ ? next : 'shared',
    });
  }));
  assert.equal(new Set(results).size, 2);
  for (const path of results) assert.ok(lstatSync(path).size > 0);
});

test('private Task Store data in SOURCE or selected members is refused before backup creation', async (t) => {
  if (!guarded(t)) return;
  const { project } = source(t);
  const privateRoot = join(project, 'user-session-data');
  mkdirSync(join(privateRoot, 'journal'), { recursive: true });
  mkdirSync(join(privateRoot, 'boards', 'default', 'unassigned', 'backlog'), { recursive: true });
  writeFileSync(join(privateRoot, 'README.md'), 'private session data fixture\n');
  writeFileSync(join(privateRoot, 'store.json'), '{"schemaVersion":"task-store/1"}');
  writeFileSync(join(privateRoot, 'journal', 'events.jsonl'), '{"text":"PRIVATE_TASK_CANARY"}\n');
  writeFileSync(join(privateRoot, 'boards', 'default', 'unassigned', 'backlog', 'canary.json'),
    '{"title":"PRIVATE_TASK_CANARY"}');
  await assert.rejects(createBackup(privateRoot, 'private-check', { diagnostic() {} }),
    /Private Task Store data.*refusing to export/);
  assert.equal(existsSync(join(privateRoot, 'backups')), false);
});

test('private Task Store nested inside selected prompts member is refused', async (t) => {
  if (!guarded(t)) return;
  const { project } = source(t);
  const privateRoot = join(project, '.aikido', '.private');
  mkdirSync(join(privateRoot, 'boards', 'default', 'unassigned', 'backlog'), { recursive: true });
  writeFileSync(join(privateRoot, 'store.json'), '{"schemaVersion":"task-store/1"}');
  writeFileSync(join(privateRoot, 'boards', 'default', 'unassigned', 'backlog', 'private.json'),
    '{"title":"PRIVATE_NESTED_CANARY"}');
  await assert.rejects(createBackup(project, undefined, { diagnostic() {} }),
    /Private Task Store data.*refusing to export/);
  assert.equal(existsSync(join(project, 'backups')), false);
});

test('empty/missing SOURCE and unsafe prefixes/paths produce no archive', async (t) => {
  if (!guarded(t)) return;
  const root = fixture(t);
  await assert.rejects(createBackup(root, undefined, { diagnostic() {} }), /No backup members/);
  await assert.rejects(createBackup(join(root, 'absent')), /ENOENT/);
  const { root: other, project } = source(t);
  for (const prefix of ['../escape', '/absolute', 'bad\nname', '..', '-option', 'x/y', 'x\\y']) {
    await assert.rejects(createBackup(project, prefix), /Unsafe backup prefix/);
  }
  for (const path of ['/', `${project}/../other`, `${project}\n`, `${project}\0`, `${project}\\x`]) {
    await assert.rejects(createBackup(path), /Unsafe SOURCE/);
  }
  assert.equal(existsSync(join(root, 'backups')), false);
  assert.equal(existsSync(join(project, 'backups')), false);
  assert.equal(existsSync(join(other, 'escape')), false);
});

test('backup destination and SOURCE ancestors reject files and symlinks', async (t) => {
  if (!guarded(t)) return;
  for (const type of ['file', 'link', 'dangling']) {
    const { root, project } = source(t);
    const destination = join(root, 'destination');
    mkdirSync(destination);
    writeFileSync(join(destination, 'sentinel'), 'safe');
    const backup = join(project, 'backups');
    if (type === 'file') writeFileSync(backup, 'safe file');
    else symlinkSync(type === 'dangling' ? join(root, 'missing') : destination, backup);
    await assert.rejects(createBackup(project, undefined, { diagnostic() {} }));
    assert.equal(readFileSync(join(destination, 'sentinel'), 'utf8'), 'safe');
    assert.deepEqual(readdirSync(destination), ['sentinel']);
    if (type === 'file') assert.equal(readFileSync(backup, 'utf8'), 'safe file');
    else assert.ok(lstatSync(backup).isSymbolicLink());
    const linked = join(root, 'linked-parent');
    symlinkSync(root, linked);
    await assert.rejects(createBackup(join(linked, 'source with spaces'), undefined, { diagnostic() {} }));
  }
});

test('CLI reports unsupported source types as failure without stdout or success artifact', async (t) => {
  if (!guarded(t)) return;
  const { root, project } = source(t);
  mkdirSync(join(project, '.claude'));
  const socket = join(project, '.claude', 'unsupported.sock');
  const server = net.createServer();
  // Relative: socket paths are limited to about 100 bytes and CI temporary folders are long.
  const previous = process.cwd();
  process.chdir(join(project, '.claude'));
  try { server.listen('unsupported.sock'); await once(server, 'listening'); } finally { process.chdir(previous); }
  try {
    const result = run(engine, [project], root);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Unsupported backup entry type/);
    assert.match(result.stderr, /Unverified artifact retained/);
    assert.equal(readdirSync(join(project, 'backups')).length, 1);
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('CLI writes one absolute path only after successful creation and ignores ambient archive options', async (t) => {
  if (!guarded(t)) return;
  const { root, project } = source(t);
  const env = {
    ...process.env,
    TAR_OPTIONS: '--remove-files --dereference --checkpoint-action=exec=false',
    TAR_READER_OPTIONS: 'malicious',
    TAR_WRITER_OPTIONS: 'malicious',
    GZIP: '--invalid',
    GZIP_OPT: '--invalid',
  };
  const result = run(engine, [project, 'prefix with spaces'], root, env);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.split('\n').length, 2);
  const archive = result.stdout.slice(0, -1);
  assert.equal(dirname(archive), join(project, 'backups'));
  assert.ok(existsSync(archive));
  assert.match(result.stderr, /Creating backup:/);
  assert.equal(readFileSync(join(project, 'README.md'), 'utf8'), 'fixture payload\n');
  const listing = tar(['-tzf'], archive);
  if (listing !== null) assert.ok(listing.includes('README.md'));
});

test('CLI SIGTERM interrupts an active archive process and never reports success', async (t) => {
  if (!guarded(t)) return;
  const { root, project } = source(t);
  writeFileSync(join(project, 'README.md'), randomBytes(64 * 1024 * 1024));
  const child = spawn(process.execPath, [engine, project], { cwd: root });
  let stdout = '';
  let stderr = '';
  let archiveHadBytes = false;
  let requested = false;
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const monitor = setInterval(() => {
    if (requested || !stderr.includes('Creating backup:')) return;
    const backups = join(project, 'backups');
    if (!existsSync(backups)) return;
    for (const name of readdirSync(backups)) {
      if (lstatSync(join(backups, name)).size > 0) {
        archiveHadBytes = true;
        requested = true;
        child.kill('SIGTERM');
        break;
      }
    }
  }, 2);
  const timeout = setTimeout(() => child.kill('SIGKILL'), 20000);
  t.after(() => {
    clearInterval(monitor);
    clearTimeout(timeout);
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  });
  const [code] = await once(child, 'close');
  clearInterval(monitor);
  clearTimeout(timeout);
  assert.equal(requested, true, 'SIGTERM was sent only after archive bytes were written');
  assert.equal(archiveHadBytes, true);
  assert.equal(code, 1, stderr);
  assert.equal(stdout, '');
  assert.match(stderr, /Backup interrupted/);
  assert.equal(readdirSync(join(project, 'backups')).length, 1);
});

test('symlinked Node CLI entry still executes', async (t) => {
  if (!guarded(t)) return;
  const { root, project } = source(t);
  const entry = join(root, 'linked-create-backup.mjs');
  symlinkSync(engine, entry);
  const result = run(entry, [project], root);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(dirname(result.stdout.trimEnd()), join(project, 'backups'));
  assert.ok(existsSync(result.stdout.trimEnd()));
});

test('archive writer failures remain blocking; artifacts are not accepted', async (t) => {
  if (!guarded(t)) return;
  const { project } = source(t);
  const diagnostics = [];
  await assert.rejects(createBackup(project, undefined, {
    suffix: () => 'partial',
    diagnostic: (message) => diagnostics.push(message),
    archiveWriter(_root, _members, fd) {
      writeSync(fd, Buffer.from('partial bytes'));
      throw new Error('injected writer failure');
    },
  }), /injected writer failure/);
  assert.match(diagnostics.join('\n'), /Unverified artifact retained/);
  const partial = join(project, 'backups', 'aikido-backup-partial.tgz');
  assert.equal(readFileSync(partial, 'utf8'), 'partial bytes');
});

test('same-size content changes during reading are detected through mtime/ctime', async (t) => {
  if (!guarded(t)) return;
  const { project } = source(t);
  const file = join(project, 'README.md');
  const size = 32 * 1024 * 1024;
  writeFileSync(file, randomBytes(size));
  const fd = openSync(file, C.O_WRONLY);
  let byte = 0;
  const mutation = setInterval(() => {
    writeSync(fd, Buffer.from([byte++ & 0xff]), 0, 1, 0);
    const fixedTime = new Date(1_600_000_000_000);
    utimesSync(file, fixedTime, fixedTime);
  }, 2);
  try {
    await assert.rejects(createBackup(project, undefined, { diagnostic() {} }),
      /Backup source changed (?:before|while) reading/);
    assert.equal(lstatSync(file).size, size);
  } finally {
    clearInterval(mutation);
    closeSync(fd);
  }
});

test('pre-aborted operation never creates a backup directory', async (t) => {
  if (!guarded(t)) return;
  const { project } = source(t);
  await assert.rejects(createBackup(project, undefined, {
    signal: AbortSignal.abort(), diagnostic() {},
  }), /interrupted/);
  assert.equal(existsSync(join(project, 'backups')), false);
});

test('unwritable target fails without replacing existing entries', async (t) => {
  if (!guarded(t)) return;
  const { project } = source(t);
  const backups = join(project, 'backups');
  mkdirSync(backups);
  const sentinel = join(backups, 'existing.tgz');
  writeFileSync(sentinel, 'untouched fixture');
  chmodSync(backups, 0o500);
  try {
    const probe = join(backups, 'permission-probe');
    try {
      const fd = openSync(probe, C.O_WRONLY | C.O_CREAT | C.O_EXCL, 0o600);
      closeSync(fd);
      rmSync(probe);
      t.skip('Current user bypasses directory permissions');
      return;
    } catch (error) {
      assert.equal(error.code, 'EACCES');
    }
    await assert.rejects(createBackup(project, undefined, { diagnostic() {} }), /EACCES/);
    assert.deepEqual(readdirSync(backups), ['existing.tgz']);
    assert.equal(readFileSync(sentinel, 'utf8'), 'untouched fixture');
  } finally {
    chmodSync(backups, 0o700);
  }
});

test('directory replacement during archive writing cannot redirect writes or report success', async (t) => {
  if (!guarded(t)) return;
  const { root, project } = source(t);
  const destination = join(root, 'other destination');
  mkdirSync(destination);
  writeFileSync(join(destination, 'sentinel'), 'untouched');
  const old = join(project, 'old-backups');
  await assert.rejects(createBackup(project, undefined, {
    diagnostic() {},
    archiveWriter(_source, _members, fd) {
      renameSync(join(project, 'backups'), old);
      symlinkSync(destination, join(project, 'backups'));
      writeSync(fd, Buffer.from('not a valid archive'));
    },
  }), /target changed/);
  assert.deepEqual(readdirSync(destination), ['sentinel']);
  assert.equal(readFileSync(join(destination, 'sentinel'), 'utf8'), 'untouched');
  assert.equal(readdirSync(old).length, 1);
});

test('SOURCE replacement after archive writing is a blocking error', async (t) => {
  if (!guarded(t)) return;
  const { root, project } = source(t);
  const old = join(root, 'old source');
  const replacement = join(root, 'replacement');
  mkdirSync(replacement);
  writeFileSync(join(replacement, 'README.md'), 'replacement fixture');
  await assert.rejects(createBackup(project, undefined, {
    diagnostic() {},
    archiveWriter(_source, _members, fd) {
      renameSync(project, old);
      symlinkSync(replacement, project);
      writeSync(fd, Buffer.from('not a valid archive'));
    },
  }), /target changed/);
  assert.equal(existsSync(join(replacement, 'backups')), false);
  assert.equal(readFileSync(join(replacement, 'README.md'), 'utf8'), 'replacement fixture');
  assert.equal(readdirSync(join(old, 'backups')).length, 1);
});

test('beginning plan treats exact direct Node backup output as blocking evidence', (t) => {
  if (!guarded(t)) return;
  const content = readFileSync(plan, 'utf8');
  assert.match(content, /create-backup\.mjs/);
  assert.match(content, /Any unexpected output or nonzero exit is blocking/);
  assert.doesNotMatch(content, /```(?:bash|sh|shell|zsh)/);
  assert.match(content, /PAX tar archive and gzip stream directly by\s+Node\.js/);
  assert.match(content, /without invoking a system archive executable/);
});

test('production backup modules do not spawn an external tar executable', (t) => {
  if (!guarded(t)) return;
  const source = readFileSync(engine, 'utf8');
  assert.doesNotMatch(source, /node:child_process|spawn\(/);
  assert.doesNotMatch(source, /tar failed|TAR_OPTIONS/);
});
