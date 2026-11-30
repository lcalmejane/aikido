#!/usr/bin/env node
// The Node writer creates a PAX tar stream and gzip container. Never extract or delete.
import {
  constants as C, openSync, closeSync, fstatSync, lstatSync,
  mkdirSync, fsyncSync, realpathSync, readdirSync, readlinkSync, readSync, writeSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { relative, resolve, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import {
  isPrivateTaskStorePathWithin, isPrivateTaskStoreRoot,
} from '../_shared/structure/scripts/lib/private-task-store.mjs';

export const MEMBERS = Object.freeze([
  '.claude', '.roo', '.roomodes', 'agents_list.md', 'commands_list.md',
  'AGENTS.md', 'CLAUDE.md', 'README.md', '.aikido',
]);
const same = (a, b) => a.dev === b.dev && a.ino === b.ino;
const sameFileTimes = (a, b) => a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs;
// Portable lstat pre/post checks, NOT an atomic directory traversal.
// Requires no hostile concurrent renames/symlink swaps of these directories.
// Node has no portable openat/fchdir API. Writes stay on the exclusive file fd
// once opened, but checks cannot prevent every race while resolving paths.
function directories(path) {
  let current = sep;
  return [sep, ...path.split(sep).filter(Boolean).map((part) => {
    current = join(current, part);
    return current;
  })].map((entry) => {
    const stat = lstatSync(entry);
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error(`Unsafe backup directory or SOURCE ancestor: ${entry}`);
    }
    return { path: entry, stat };
  });
}

function validateDirectories(snapshot) {
  for (const entry of snapshot) {
    const current = lstatSync(entry.path);
    if (current.isSymbolicLink() || !current.isDirectory() || !same(current, entry.stat)) {
      throw new Error(`Backup target changed during creation: ${entry.path}`);
    }
  }
}

function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
    + `-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function containsPrivateTaskStore(root, member) {
  if (isPrivateTaskStoreRoot(root)) return true;
  const start = join(root, member);
  if (isPrivateTaskStorePathWithin(root, member)) return true;
  const info = lstatSync(start);
  if (info.isSymbolicLink() || !info.isDirectory()) return false;
  const pending = [start];
  while (pending.length) {
    const directory = pending.pop();
    const relativeDirectory = relative(root, directory).split(sep).join('/');
    if (isPrivateTaskStorePathWithin(root, relativeDirectory)) return true;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      const path = join(directory, entry.name);
      const relativePath = relative(root, path).split(sep).join('/');
      if (isPrivateTaskStorePathWithin(root, relativePath)) return true;
      if (entry.isDirectory()) pending.push(path);
    }
  }
  return false;
}

const TAR_BLOCK = 512;
const MAX_SAFE_FILE_SIZE = BigInt(Number.MAX_SAFE_INTEGER);
const MAX_TAR_OCTAL = (1n << 33n) - 1n;
const MAX_TAR_ID = (1n << 21n) - 1n;
const interrupted = () => new Error('Backup interrupted');

function assertNotInterrupted(signal) {
  if (signal?.aborted) throw interrupted();
}

function tarOctal(value, width) {
  const number = BigInt(value);
  if (number < 0n) throw new Error('Negative tar header value');
  const digits = number.toString(8);
  if (digits.length >= width) throw new Error('Tar header value exceeds ustar field');
  return `${'0'.repeat(width - digits.length - 1)}${digits}\0`;
}

function putTarText(header, value, offset, width) {
  const bytes = Buffer.from(value, 'utf8');
  if (bytes.length > width) throw new Error('Tar header text exceeds ustar field');
  bytes.copy(header, offset);
}

function splitUstarPath(value) {
  if (!/^[\x20-\x7e]*$/.test(value)) return null;
  if (Buffer.byteLength(value, 'ascii') <= 100) return { name: value, prefix: '' };
  for (let slash = value.lastIndexOf('/'); slash > 0; slash = value.lastIndexOf('/', slash - 1)) {
    const prefix = value.slice(0, slash);
    const name = value.slice(slash + 1);
    if (Buffer.byteLength(prefix, 'ascii') <= 155 && Buffer.byteLength(name, 'ascii') <= 100) {
      return { name, prefix };
    }
  }
  return null;
}

function paxRecord(key, value) {
  const body = Buffer.from(`${key}=${value}\n`, 'utf8');
  let length = body.length + 2;
  while (true) {
    const next = body.length + String(length).length + 1;
    if (next === length) break;
    length = next;
  }
  return Buffer.concat([Buffer.from(`${length} `, 'ascii'), body]);
}

function makeTarHeader({
  name, prefix = '', mode = 0o644, uid = 0n, gid = 0n,
  size = 0n, mtime = 0n, type = '0', link = '',
}) {
  const header = Buffer.alloc(TAR_BLOCK);
  putTarText(header, name, 0, 100);
  tarOctal(mode, 8).split('').forEach((byte, i) => { header[100 + i] = byte.charCodeAt(0); });
  tarOctal(uid, 8).split('').forEach((byte, i) => { header[108 + i] = byte.charCodeAt(0); });
  tarOctal(gid, 8).split('').forEach((byte, i) => { header[116 + i] = byte.charCodeAt(0); });
  tarOctal(size, 12).split('').forEach((byte, i) => { header[124 + i] = byte.charCodeAt(0); });
  tarOctal(mtime, 12).split('').forEach((byte, i) => { header[136 + i] = byte.charCodeAt(0); });
  header.fill(32, 148, 156);
  header[156] = type.charCodeAt(0);
  putTarText(header, link, 157, 100);
  header.write('ustar\0', 257, 'ascii');
  header.write('00', 263, 'ascii');
  putTarText(header, prefix, 345, 155);
  const checksum = header.reduce((sum, byte) => sum + byte, 0);
  header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148, 'ascii');
  return header;
}

function padTarBlock(data) {
  const remainder = data.length % TAR_BLOCK;
  return remainder ? Buffer.concat([data, Buffer.alloc(TAR_BLOCK - remainder)]) : data;
}

function tarMtime(stat) {
  const seconds = stat.mtimeNs / 1_000_000_000n;
  const fraction = stat.mtimeNs % 1_000_000_000n;
  let decimal = seconds.toString();
  if (fraction) {
    const negative = fraction < 0n;
    const digits = (negative ? -fraction : fraction).toString().padStart(9, '0').replace(/0+$/, '');
    decimal = `${seconds === 0n && negative ? '-0' : seconds}.${digits}`;
  }
  return {
    seconds, decimal,
    needsPax: fraction !== 0n || seconds < 0n || seconds > MAX_TAR_OCTAL,
  };
}

function* paxHeaderChunks(attributes, entryNumber) {
  const records = Object.entries(attributes).map(([key, value]) => paxRecord(key, value));
  if (!records.length) return;
  const data = Buffer.concat(records);
  yield makeTarHeader({
    name: `PaxHeaders/entry-${entryNumber}`,
    mode: 0o644, size: BigInt(data.length), type: 'x',
  });
  yield padTarBlock(data);
}

function readRegularFile(path, initialStat, signal) {
  return (async function* readChunks() {
    if (initialStat.size > MAX_SAFE_FILE_SIZE) {
      throw new Error(`File too large for safe Node.js streaming: ${path}`);
    }
    assertNotInterrupted(signal);
    let fd;
    try {
      fd = openSync(path, C.O_RDONLY | C.O_NOFOLLOW);
      const openedStat = fstatSync(fd, { bigint: true });
      if (!openedStat.isFile() || !same(openedStat, initialStat)
          || openedStat.size !== initialStat.size || !sameFileTimes(openedStat, initialStat)) {
        throw new Error(`Backup source changed before reading: ${path}`);
      }
      let total = 0n;
      while (total < initialStat.size) {
        assertNotInterrupted(signal);
        const remaining = initialStat.size - total;
        const buffer = Buffer.alloc(Number(remaining > 64n * 1024n ? 64n * 1024n : remaining));
        const bytesRead = readSync(fd, buffer, 0, buffer.length, Number(total));
        if (!bytesRead) throw new Error(`Backup source size changed while reading: ${path}`);
        total += BigInt(bytesRead);
        yield buffer.subarray(0, bytesRead);
      }
      const after = fstatSync(fd, { bigint: true });
      const current = lstatSync(path, { bigint: true });
      if (!after.isFile() || !same(after, initialStat) || after.size !== initialStat.size
          || !sameFileTimes(after, initialStat) || current.isSymbolicLink()
          || !same(current, initialStat) || !sameFileTimes(current, initialStat)) {
        throw new Error(`Backup source changed while reading: ${path}`);
      }
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  })();
}

async function* backupTarChunks(root, members, signal, ownerOverride) {
  let entryNumber = 0;
  const emit = async function* (sourcePath, archivePath) {
    assertNotInterrupted(signal);
    const stat = lstatSync(sourcePath, { bigint: true });
    const mode = Number(stat.mode & 0o7777n);
    const owner = ownerOverride ? ownerOverride(sourcePath, stat) : stat;
    const uid = BigInt(owner.uid);
    const gid = BigInt(owner.gid);
    if (uid < 0n || gid < 0n) throw new Error(`Invalid numeric owner for backup entry: ${sourcePath}`);
    const time = tarMtime(stat);
    const isDirectory = stat.isDirectory();
    const isLink = stat.isSymbolicLink();
    if (!isDirectory && !isLink && !stat.isFile()) {
      throw new Error(`Unsupported backup entry type: ${sourcePath}`);
    }
    const pathName = isDirectory && !archivePath.endsWith('/') ? `${archivePath}/` : archivePath;
    const linkTarget = isLink ? readlinkSync(sourcePath) : '';
    const pathSplit = splitUstarPath(pathName);
    const attributes = {};
    if (!pathSplit) attributes.path = pathName;
    if (isLink && (!/^[\x20-\x7e]*$/.test(linkTarget) || Buffer.byteLength(linkTarget) > 100)) {
      attributes.linkpath = linkTarget;
    }
    if (!isDirectory && !isLink && stat.isFile() && stat.size > MAX_TAR_OCTAL) {
      attributes.size = stat.size.toString();
    }
    if (uid > MAX_TAR_ID) attributes.uid = uid.toString();
    if (gid > MAX_TAR_ID) attributes.gid = gid.toString();
    if (time.needsPax) attributes.mtime = time.decimal;

    entryNumber++;
    if (Object.keys(attributes).length) yield* paxHeaderChunks(attributes, entryNumber);

    const placeholder = `PaxFiles/entry-${entryNumber}`;
    const ustarPath = pathSplit ?? { name: placeholder, prefix: '' };
    const type = isDirectory ? '5' : isLink ? '2' : '0';
    const size = stat.isFile() ? stat.size : 0n;
    const headerSize = size > MAX_TAR_OCTAL ? 0n : size;
    const headerTime = time.seconds >= 0n && time.seconds <= MAX_TAR_OCTAL ? time.seconds : 0n;
    yield makeTarHeader({
      name: ustarPath.name, prefix: ustarPath.prefix, mode,
      uid: uid > MAX_TAR_ID ? 0n : uid,
      gid: gid > MAX_TAR_ID ? 0n : gid,
      size: headerSize, mtime: headerTime, type,
      link: isLink && !Object.hasOwn(attributes, 'linkpath') ? linkTarget : '',
    });

    if (isLink) {
      const after = lstatSync(sourcePath, { bigint: true });
      if (!after.isSymbolicLink() || !same(after, stat)) {
        throw new Error(`Backup symlink changed while reading: ${sourcePath}`);
      }
      return;
    }
    if (isDirectory) {
      const names = readdirSync(sourcePath).sort();
      const after = lstatSync(sourcePath, { bigint: true });
      if (!after.isDirectory() || after.isSymbolicLink() || !same(after, stat)) {
        throw new Error(`Backup directory changed while reading: ${sourcePath}`);
      }
      for (const name of names) yield* emit(`${sourcePath}/${name}`, `${pathName}${name}`);
      return;
    }
    yield* readRegularFile(sourcePath, stat, signal);
    const paddingLength = Number((BigInt(TAR_BLOCK) - (size % BigInt(TAR_BLOCK))) % BigInt(TAR_BLOCK));
    if (paddingLength) yield Buffer.alloc(paddingLength);
  };

  for (const member of members) yield* emit(`${root}/${member}`, member);
  yield Buffer.alloc(TAR_BLOCK * 2);
}

async function writeTarGz(root, members, fd, { signal, ownerOverride } = {}) {
  assertNotInterrupted(signal);
  const source = Readable.from(backupTarChunks(root, members, signal, ownerOverride));
  const gzip = createGzip();
  const output = new Writable({
    write(chunk, _encoding, callback) {
      try {
        let offset = 0;
        while (offset < chunk.length) {
          const written = writeSync(fd, chunk, offset, chunk.length - offset);
          if (!written) throw new Error('Backup archive write returned no progress');
          offset += written;
        }
        callback();
      } catch (error) {
        callback(error);
      }
    },
  });
  try {
    await pipeline(source, gzip, output, { signal });
  } catch (error) {
    if (signal?.aborted) throw interrupted();
    throw error;
  }
}

export async function createBackup(source = '.', prefix = 'aikido-backup', {
  // Dependency injection is only an API/test seam, not an environment override.
  archiveWriter = writeTarGz, ownerOverride, suffix = () => `${timestamp()}-${randomUUID()}`,
  signal, diagnostic = (text) => process.stderr.write(`${text}\n`),
} = {}) {
  if (Number(process.versions.node.split('.')[0]) < 24) {
    throw new Error('MAJ backup requires Node.js 24 or newer');
  }
  if (!['darwin', 'linux'].includes(process.platform) || C.O_NOFOLLOW === undefined) {
    throw new Error('MAJ backup requires macOS or Linux with O_NOFOLLOW');
  }
  if (typeof source !== 'string' || /[\x00-\x1f\x7f\\]/.test(source)
      || source.split(/[\\/]/).includes('..')) {
    throw new Error('Unsafe SOURCE path');
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._ -]*$/.test(prefix) || prefix.includes('..')) {
    throw new Error('Unsafe backup prefix (use a filename prefix, not a path)');
  }
  const absolute = resolve(source || '.');
  if (absolute === sep) throw new Error('Unsafe SOURCE: filesystem root is not a project');
  const handles = [];
  let output;
  let createdPath;
  const checkAbort = () => {
    if (signal?.aborted) throw new Error('Backup interrupted');
  };
  try {
    checkAbort();
    const sourceSnapshot = directories(absolute);
    const present = [];
    for (const member of MEMBERS) {
      try {
        // Member symlinks are archived as links, never dereferenced.
        lstatSync(join(absolute, member));
        present.push(member);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        diagnostic(`Skipping absent optional backup member: ${member}`);
      }
    }
    if (!present.length) throw new Error('No backup members found in SOURCE');
    if (present.some(member => containsPrivateTaskStore(absolute, member))) {
      throw new Error('Private Task Store data is present in backup members; refusing to export it');
    }
    validateDirectories(sourceSnapshot);
    const backupAnchor = join(absolute, 'backups');
    try { mkdirSync(backupAnchor, { mode: 0o700 }); } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    validateDirectories(sourceSnapshot);
    const backupSnapshot = directories(backupAnchor);
    validateDirectories(sourceSnapshot);
    let filename;
    for (let attempt = 0; attempt < 64; attempt++) {
      checkAbort();
      const unique = suffix();
      if (!/^[A-Za-z0-9-]+$/.test(unique)) throw new Error('Unsafe unique suffix');
      filename = `${prefix}-${unique}.tgz`;
      validateDirectories(backupSnapshot);
      try {
        output = openSync(join(backupAnchor, filename),
          C.O_WRONLY | C.O_CREAT | C.O_EXCL | C.O_NOFOLLOW, 0o600);
        break;
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
    }
    if (output === undefined) throw new Error('Backup name collisions exhausted');
    handles.push(output);
    createdPath = join(absolute, 'backups', filename);
    diagnostic(`Creating backup: ${createdPath}`);
    checkAbort();
    validateDirectories(backupSnapshot);
    if (!same(lstatSync(createdPath), fstatSync(output))) {
      throw new Error('Backup file changed before archive creation');
    }
    await archiveWriter(absolute, present, output, { signal, ownerOverride });
    checkAbort();
    if (fstatSync(output).size === 0) throw new Error('Archive writer produced an empty archive');
    fsyncSync(output);
    // A renamed/replaced directory must not yield a misleading final path.
    validateDirectories(backupSnapshot);
    const final = lstatSync(createdPath);
    if (final.isSymbolicLink() || !final.isFile() || !same(final, fstatSync(output))) {
      throw new Error('Backup target changed during creation');
    }
    return createdPath;
  } catch (error) {
    if (signal?.aborted && error.message !== 'Backup interrupted') {
      error = new Error('Backup interrupted', { cause: error });
    }
    if (createdPath) diagnostic(`Unverified artifact retained (NOT a successful backup): ${createdPath}`);
    throw error;
  } finally {
    for (const fd of handles.reverse()) closeSync(fd);
  }
}

// Node normally resolves a symlinked entry point before setting import.meta.url.
// Compare canonical files so invoking the CLI through a link still executes it.
function isCli() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch { return false; }
}
if (isCli()) {
  const controller = new AbortController();
  const interrupt = () => controller.abort();
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  try {
    if (process.argv.length > 4) throw new Error('Usage: create-backup.mjs [source_dir] [backup_name]');
    const path = await createBackup(process.argv[2] || '.', process.argv[3] || 'aikido-backup', {
      signal: controller.signal,
    });
    process.stdout.write(`${path}\n`);
  } catch (error) {
    process.stderr.write(`Backup failed: ${error.message}\n`);
    process.exitCode = 1;
  } finally {
    process.removeListener('SIGINT', interrupt);
    process.removeListener('SIGTERM', interrupt);
  }
}
