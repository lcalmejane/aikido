// AWS Transform custom (atx) under a confirmed plan. No shell, no dependency.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const TARGET = /^(?:[A-Za-z0-9][A-Za-z0-9_/-]{0,199}|arn:[A-Za-z0-9:/_-]{1,300})$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const FLAGS = { exec: ['--learn', '--autonomous'] };
const OPTIONS = {
  status: [], exec: ['--name', '--repo', '--limit', '--tv', '--build', '--verify'], export: ['--source', '--name', '--out', '--root'],
  draft: ['--name', '--dir', '--description'], publish: ['--name', '--tv'],
};
const need = (condition, message) => { if (!condition) throw new Error(message); };
const planId = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const textOption = (value, name) => {
  need(typeof value === 'string' && value.trim() && !/[\0\r\n]/.test(value) && !value.startsWith('-'), `${name} is required, on one line`);
  return value;
};

export function parseArgs(argv) {
  const [action, ...rest] = argv;
  need(Object.hasOwn(OPTIONS, action), `Usage: aikido-atx.mjs <${Object.keys(OPTIONS).join('|')}> [options] [--confirm PLAN_ID]`);
  const options = {};
  for (let i = 0; i < rest.length; i += 1) {
    const key = rest[i];
    need(!Object.hasOwn(options, key), `Duplicate option: ${key}`);
    if ((FLAGS[action] ?? []).includes(key)) { options[key] = true; continue; }
    need([...OPTIONS[action], '--confirm'].includes(key), `Unknown option: ${key}`);
    need(rest[i + 1] !== undefined && !rest[i + 1].startsWith('--'), `Missing value for ${key}`);
    options[key] = rest[i += 1];
  }
  return { action, options };
}

function git(repo, args) {
  const child = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', shell: false, windowsHide: true });
  need(!child.error && child.status === 0, `git ${args[0]} failed in ${repo}`);
  return child.stdout.trim();
}

function files(directory, base = directory) {
  return readdirSync(directory, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((entry) => {
    const path = join(directory, entry.name);
    need(!entry.isSymbolicLink(), `Symbolic link refused: ${path}`);
    return entry.isDirectory() ? files(path, base) : [relative(base, path).split(sep).join('/')];
  });
}

export function planExec(options) {
  need(TARGET.test(options['--name'] ?? ''), '--name must be a transformation name or ARN');
  const repo = realpathSync(resolve(textOption(options['--repo'], '--repo')));
  need(realpathSync(git(repo, ['rev-parse', '--show-toplevel'])) === repo, '--repo must be the root of a Git work tree');
  need(git(repo, ['status', '--porcelain']) === '', '--repo must be clean');
  const branch = git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']);
  need(!['main', 'master', 'HEAD'].includes(branch), '--repo must be on a dedicated branch');
  need(/^[1-9]\d{0,5}$/.test(options['--limit'] ?? ''), '--limit (agent minutes) is required');
  const argv = ['custom', 'def', 'exec', '-n', options['--name'], '-p', repo, '--limit', options['--limit']];
  if (options['--tv']) { need(VERSION.test(options['--tv']), 'Invalid --tv'); argv.push('--tv', options['--tv']); }
  if (options['--build']) argv.push('-c', textOption(options['--build'], '--build'));
  if (!options['--learn']) argv.push('-d');
  if (options['--autonomous']) argv.push('-x', '-t');
  let verify = null;
  if (options['--verify']) {
    verify = JSON.parse(options['--verify']);
    need(Array.isArray(verify) && verify.length && verify.every((item) => typeof item === 'string' && item && !item.includes('\0')), '--verify must be a JSON array of arguments');
  }
  const plan = { action: 'exec', command: 'atx', argv, verify, branch, head: git(repo, ['rev-parse', 'HEAD']), repo };
  const warnings = ['Code is sent to AWS and agent minutes are billed.'];
  if (options['--autonomous']) warnings.push('-x -t: every tool runs without a prompt and alwaysPromptCommands is not enforced.');
  if (!verify) warnings.push('Without --verify the result stays unverified: the exit code of atx is not proof.');
  return { ...plan, planId: planId(plan), warnings };
}

export function planExport(options) {
  need(NAME.test(options['--name'] ?? ''), '--name must use letters, digits, - and _');
  const root = realpathSync(resolve(options['--root'] ?? process.cwd()));
  const source = realpathSync(resolve(root, textOption(options['--source'], '--source')));
  need(['hard_points', 'gen'].some((zone) => source.startsWith(join(root, '.aikido', zone) + sep)), '--source must be in .aikido/hard_points/ or .aikido/gen/');
  const out = resolve(root, textOption(options['--out'], '--out'));
  need(!existsSync(out), '--out must not exist');
  need(!`${out}${sep}`.startsWith(join(root, '.aikido') + sep), '--out must be outside .aikido/');
  const directory = lstatSync(source).isDirectory();
  const entry = directory ? join(source, 'SKILL.md') : source;
  need(existsSync(entry) && entry.endsWith('.md'), '--source must be a Markdown file or a Skill directory');
  const text = readFileSync(entry, 'utf8');
  const head = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  const description = /^description:\s*(.+)$/m.exec(head?.[1] ?? '')?.[1].trim().replace(/^"(.*)"$/s, '$1');
  need(description, 'The source needs a front matter description');
  const moved = new Map();
  if (directory) {
    for (const file of files(source)) {
      if (file === 'SKILL.md' || /\.test\.mjs$/.test(file) || file.startsWith('.')) continue;
      if (file.endsWith('.md')) moved.set(file, file.startsWith('references/') ? file : `references/${file.replaceAll('/', '-')}`);
      else moved.set(file, file.startsWith('scripts/') ? file : `scripts/${file.replaceAll('/', '-')}`);
    }
    need(new Set(moved.values()).size === moved.size, 'Two source files would share one exported path');
  }
  const unresolved = new Set();
  const rewrite = (markdown, from) => markdown.replace(/\]\(([^)\s]+)\)/g, (whole, link) => {
    if (/^(?:[a-z]+:|#)/i.test(link)) return whole;
    const [path, anchor] = link.split('#');
    const local = relative(directory ? source : dirname(source), resolve(dirname(from), path)).split(sep).join('/');
    const target = local === 'SKILL.md' ? 'SKILL.md' : moved.get(local);
    if (!target) { unresolved.add(link); return whole; }
    const here = from === entry ? '.' : dirname(moved.get(relative(source, from).split(sep).join('/')));
    return `](${relative(here, target).split(sep).join('/')}${anchor ? `#${anchor}` : ''})`;
  });
  const outputs = { 'SKILL.md': `---\nname: ${options['--name']}\ndescription: ${JSON.stringify(description)}\n---\n${rewrite(text.slice(head[0].length), entry)}` };
  for (const [from, to] of moved) {
    const path = join(source, from);
    outputs[to] = to.endsWith('.md') ? rewrite(readFileSync(path, 'utf8'), path) : readFileSync(path, 'utf8');
  }
  const plan = { action: 'export', out, outputs };
  return { action: 'export', out, files: Object.keys(outputs), unresolvedLinks: [...unresolved], planId: planId(plan), outputs };
}

export function planRegistry(action, options) {
  need(NAME.test(options['--name'] ?? ''), '--name must use letters, digits, - and _');
  let plan;
  if (action === 'draft') {
    const directory = realpathSync(resolve(textOption(options['--dir'], '--dir')));
    need(existsSync(join(directory, 'SKILL.md')), '--dir must hold SKILL.md');
    const content = Object.fromEntries(files(directory).map((file) => [file, createHash('sha256').update(readFileSync(join(directory, file))).digest('hex')]));
    plan = { action, command: 'atx', content, argv: ['custom', 'def', 'save-draft', '-n', options['--name'], '--description', textOption(options['--description'], '--description'), '--sd', directory] };
  } else {
    need(VERSION.test(options['--tv'] ?? ''), '--tv (reviewed draft version) is required');
    plan = { action, command: 'atx', argv: ['custom', 'def', 'publish', '-n', options['--name'], '--tv', options['--tv']] };
  }
  return { ...plan, planId: planId(plan), warnings: ['The content leaves this machine for the AWS registry.'] };
}

export function run(argv, { env = process.env, stdio = 'inherit' } = {}) {
  const { action, options } = parseArgs(argv);
  const atx = (args, how) => spawnSync('atx', args, { env, shell: false, windowsHide: true, encoding: 'utf8', ...how });
  if (action === 'status') {
    const child = atx(['--version'], {});
    return { status: child.error ? 'missing' : child.status === 0 ? 'ok' : 'failed', version: child.stdout?.trim() || null };
  }
  const plan = action === 'exec' ? planExec(options) : action === 'export' ? planExport(options) : planRegistry(action, options);
  const { outputs, ...shown } = plan;
  if (!options['--confirm']) return { status: 'plan', ...shown };
  need(options['--confirm'] === plan.planId, 'The plan changed or --confirm does not match; review the new plan');
  if (action === 'export') {
    for (const [path, content] of Object.entries(outputs)) {
      const target = join(plan.out, ...path.split('/'));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content, { flag: 'wx' });
    }
    return { status: 'ok', ...shown };
  }
  // atx output goes to stderr so that stdout stays one JSON report.
  const child = atx(plan.argv, { stdio: stdio === 'inherit' ? ['inherit', 2, 2] : stdio });
  if (child.error) return { status: 'failed', code: child.error.code === 'ENOENT' ? 'atx_missing' : 'atx_not_started', ...shown };
  if (action !== 'exec') return { status: child.status === 0 ? 'ok' : 'failed', exitCode: child.status, ...shown };
  const changed = git(plan.repo, ['status', '--porcelain']) !== '' || git(plan.repo, ['rev-parse', 'HEAD']) !== plan.head;
  let verified = null;
  if (plan.verify && changed && child.status === 0) {
    const check = spawnSync(plan.verify[0], plan.verify.slice(1), { cwd: plan.repo, env, shell: false, windowsHide: true, stdio: stdio === 'inherit' ? ['ignore', 2, 2] : stdio });
    verified = !check.error && check.status === 0;
  }
  const status = child.status !== 0 || !changed || verified === false ? 'failed' : verified ? 'ok' : 'unverified';
  return { status, exitCode: child.status, changed, verified, ...shown };
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const result = run(process.argv.slice(2));
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (['failed', 'missing'].includes(result.status)) process.exitCode = 1;
  } catch (error) {
    process.stdout.write(`${JSON.stringify({ status: 'error', error: error.message })}\n`);
    process.exitCode = 1;
  }
}
