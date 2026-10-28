#!/usr/bin/env node
// Converge this machine's live skill install to the single declared form:
// one copy of `task-workflow`, at the vendor-neutral Agent Skills location.
//
//   node scripts/install.mjs            install / refresh, and retire expired copies
//   node scripts/install.mjs --dry-run  print the plan, write nothing
//   node scripts/install.mjs --check    verify only; exit 1 on drift
//   node scripts/install.mjs --restore  restore the most recent backup
//
// `install` is idempotent and declarative: it drives the machine toward the declared
// state and does nothing when the machine already matches. Every write is preceded by
// a timestamped backup under ~/.agents/skill-backups/.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = 'task-workflow';
const SOURCE = path.join(REPO, 'skills', SKILL);
const HOME = os.homedir();
const AGENTS_SKILLS = path.join(HOME, '.agents', 'skills');
const PI_SKILLS = path.join(HOME, '.pi', 'agent', 'skills');
const BACKUP_ROOT = path.join(HOME, '.agents', 'skill-backups');

// The declared state: exactly one discoverable copy, here.
const TARGET = path.join(AGENTS_SKILLS, SKILL);
// Discovered by the same agent, so also searchable. Must not hold any retired name.
const OTHER_LIVE_DIRS = [AGENTS_SKILLS, PI_SKILLS];
// Superseded by the parent skill's `references/`; presence is drift, not a warning.
const RETIRED = ['wrap-up', 'handoff', 'memory-curation', 'user-profile'];
// A stale September bundle that carried its own skills and templates.
const RETIRED_BUNDLES = [path.join(HOME, '.agents', 'agent-workflow')];

const short = value => String(value).replace(HOME, '~');
const sha256 = buffer => crypto.createHash('sha256').update(buffer).digest('hex');

/** lstat-based existence, so a broken symlink still counts as drift. */
function present(target) {
  return Boolean(fs.lstatSync(target, { throwIfNoEntry: false }));
}

/** Remove `target` itself. A symlink is unlinked, never followed into its target. */
function removeTree(target) {
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (!stat) return false;
  if (stat.isDirectory() && !stat.isSymbolicLink()) fs.rmSync(target, { recursive: true, force: true });
  else fs.rmSync(target, { force: true });
  return true;
}

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => path.join(entry.parentPath ?? entry.path, entry.name))
    .sort();
}

/** Relative-path -> content hash, for every file under `dir`. */
function treeHashes(dir) {
  const result = {};
  for (const file of walk(dir)) {
    result[path.relative(dir, file).split(path.sep).join('/')] = sha256(fs.readFileSync(file));
  }
  return result;
}

function compareTrees(left, right) {
  const a = treeHashes(left);
  const b = treeHashes(right);
  const differences = [];
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[key] && !b[key]) differences.push(`only in source: ${key}`);
    else if (!a[key] && b[key]) differences.push(`only in target: ${key}`);
    else if (a[key] !== b[key]) differences.push(`content differs: ${key}`);
  }
  return differences;
}

function backupPath(action) {
  // Local time, matching the existing ~/.agents/skill-backups/{yyyyMMdd}_{HHmmss}_{name} convention.
  const now = new Date();
  const pad = value => String(value).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return path.join(BACKUP_ROOT, `${stamp}_${action}`);
}

function snapshot(entries, action, dryRun) {
  // entries: [{ from, to }]; `to` is the destination path relative to the backup root.
  const root = backupPath(action);
  if (dryRun) {
    for (const entry of entries) console.log(`would back up  ${short(entry.from)} -> ${short(path.join(root, entry.to))}`);
    return root;
  }
  fs.mkdirSync(root, { recursive: true });
  const recorded = [];
  for (const entry of entries) {
    if (!fs.existsSync(entry.from)) continue;
    const to = path.join(root, entry.to);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.cpSync(entry.from, to, { recursive: true, dereference: true });
    recorded.push({
      from: entry.from,
      to: entry.to,
      files: walk(to).length,
      digest: sha256(JSON.stringify(treeHashes(to))),
    });
  }
  fs.writeFileSync(
    path.join(root, 'MANIFEST.json'),
    `${JSON.stringify({ created_at: new Date().toISOString(), action, entries: recorded }, null, 2)}\n`
  );
  console.log(`backed up     ${short(root)}`);
  return root;
}

function retiredPresent() {
  const hits = [];
  for (const dir of OTHER_LIVE_DIRS) for (const name of RETIRED) {
    const at = path.join(dir, name);
    if (present(at)) hits.push(at);
  }
  for (const bundle of RETIRED_BUNDLES) if (present(bundle)) hits.push(bundle);
  return hits;
}

/**
 * Paths the skill's own documents cite, e.g. `references/knowledge.md` in a template.
 * A dangling citation is drift: the project scaffolding points the agent at it.
 */
function brokenReferences(dir) {
  const documents = [path.join(dir, 'SKILL.md')];
  for (const sub of ['references', 'assets']) {
    const at = path.join(dir, sub);
    if (fs.existsSync(at)) documents.push(...walk(at).filter(file => file.endsWith('.md')));
  }
  const pattern = /(?<![\w/.-])((?:references|assets)\/[\w.-]+\.md)/g;
  const broken = new Set();
  for (const document of documents) {
    if (!fs.existsSync(document)) continue;
    const text = fs.readFileSync(document, 'utf8');
    for (const match of text.matchAll(pattern)) {
      if (!fs.existsSync(path.join(dir, match[1]))) {
        broken.add(`${path.relative(dir, document).split(path.sep).join('/')} -> ${match[1]}`);
      }
    }
  }
  return [...broken];
}

function check() {
  const problems = [];
  if (!fs.existsSync(SOURCE)) problems.push(`source missing: ${short(SOURCE)}`);
  else for (const broken of brokenReferences(SOURCE)) problems.push(`dangling reference in the skill: ${broken}`);
  if (!present(TARGET)) problems.push(`target missing: ${short(TARGET)}; run: node scripts/install.mjs`);
  else problems.push(...compareTrees(SOURCE, TARGET).map(d => `drift vs repo: ${d}`));
  for (const at of retiredPresent()) problems.push(`retired copy still present: ${short(at)}`);
  const duplicated = path.join(PI_SKILLS, SKILL);
  if (present(duplicated)) problems.push(`duplicate discovered from a second path: ${short(duplicated)}`);
  return problems;
}

function install({ dryRun }) {
  if (!fs.existsSync(SOURCE)) throw new Error(`source skill not found: ${SOURCE}`);
  const drift = fs.existsSync(TARGET) ? compareTrees(SOURCE, TARGET) : ['target missing'];
  const retired = retiredPresent();
  if (drift.length === 0 && retired.length === 0) {
    console.log(`already converged; nothing to do (${short(TARGET)})`);
    return;
  }
  const fileDrift = drift.filter(line => line !== 'target missing');
  if (drift.includes('target missing')) console.log('target is not installed yet');
  if (fileDrift.length) {
    console.log(`${fileDrift.length} drifted file(s):`);
    for (const line of fileDrift) console.log(`  ${line}`);
  }
  for (const at of retired) console.log(`retiring      ${short(at)}`);
  const entries = [];
  if (present(TARGET)) entries.push({ from: TARGET, to: path.relative(HOME, TARGET) });
  for (const at of retired) entries.push({ from: at, to: path.relative(HOME, at) });
  if (entries.length) snapshot(entries, 'install', dryRun);
  if (dryRun) {
    console.log(`would install ${short(SOURCE)} -> ${short(TARGET)}`);
    return;
  }
  fs.mkdirSync(path.dirname(TARGET), { recursive: true });
  removeTree(TARGET);
  fs.cpSync(SOURCE, TARGET, { recursive: true });
  for (const at of retired) removeTree(at);
  console.log(`installed     ${short(SOURCE)} -> ${short(TARGET)}`);
  const remaining = check();
  if (remaining.length) {
    console.error('post-install check failed:');
    for (const line of remaining) console.error(`  ${line}`);
    process.exitCode = 1;
  } else {
    console.log('check         clean: one copy, no drift, no retired skills');
  }
}

function restore(explicit) {
  const roots = fs.existsSync(BACKUP_ROOT)
    ? fs.readdirSync(BACKUP_ROOT).filter(name => fs.statSync(path.join(BACKUP_ROOT, name)).isDirectory()).sort()
    : [];
  const chosen = explicit ?? roots.filter(name => name.includes('install')).at(-1);
  if (!chosen) throw new Error('no backup to restore');
  const root = path.isAbsolute(chosen) ? chosen : path.join(BACKUP_ROOT, chosen);
  const manifestFile = path.join(root, 'MANIFEST.json');
  if (!fs.existsSync(manifestFile)) throw new Error(`no MANIFEST.json in ${root}`);
  const { entries } = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const present1 = entries.filter(entry => fs.existsSync(path.join(root, entry.to)));
  if (present1.length === 0) throw new Error(`backup holds no restorable tree: ${short(root)}`);
  // Snapshot the current state once, so a restore is itself reversible.
  snapshot(present1.map(entry => ({ from: entry.from, to: `pre-restore/${entry.to}` })), 'pre-restore', false);
  for (const entry of present1) {
    const copy = path.join(root, entry.to);
    removeTree(entry.from);
    fs.mkdirSync(path.dirname(entry.from), { recursive: true });
    fs.cpSync(copy, entry.from, { recursive: true });
    console.log(`restored      ${short(copy)} -> ${short(entry.from)}`);
  }
  console.log('restore complete. Re-run: node scripts/install.mjs');
}

const args = process.argv.slice(2);
const unknown = args.filter(arg => !arg.startsWith('--') || !['--dry-run', '--check', '--restore', '--help'].includes(arg));
if (unknown.length) {
  console.error(`unknown argument(s): ${unknown.join(' ')}`);
  process.exitCode = 2;
} else if (args.includes('--help')) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n').replace(/^\/\/ ?/gm, ''));
} else if (args.includes('--check')) {
  const problems = check();
  if (problems.length) {
    console.error('drift detected:');
    for (const line of problems) console.error(`  ${line}`);
    process.exitCode = 1;
  } else {
    console.log(`clean: ${short(TARGET)} matches the repo, one copy, no retired skills`);
  }
} else if (args.includes('--restore')) {
  restore(args[args.indexOf('--restore') + 1]);
} else {
  install({ dryRun: args.includes('--dry-run') });
}
