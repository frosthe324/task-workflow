#!/usr/bin/env node
// Repository-only integrity check for the `task-workflow` skill.
// Makes zero assumptions about the local machine or installed agent harnesses.
//
//   node scripts/check.mjs   verify frontmatter, internal citations, and locale parity
//
// Exits 0 when clean, 1 on any error.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = 'task-workflow';
const PRIMARY_DIR = path.join(REPO, 'skills', SKILL);
const ZH_LOCALE_ROOT = path.join(REPO, 'locales', 'zh');
const ZH_DIR = path.join(ZH_LOCALE_ROOT, 'skills', SKILL);

const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CITATION_PATTERN = /(?<![\w/.-])((?:references|assets)\/[\w.-]+\.md)/g;

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => path.join(entry.parentPath ?? entry.path, entry.name))
    .sort();
}

function relativeFiles(dir) {
  return walk(dir).map(file => path.relative(dir, file).split(path.sep).join('/'));
}

function parseFrontmatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return null;
  const fields = {};
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    let value = line.slice(colon + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    fields[key] = value;
  }
  return fields;
}

function checkFrontmatter(dir, label) {
  const problems = [];
  const skillMd = path.join(dir, 'SKILL.md');
  if (!fs.existsSync(skillMd)) {
    problems.push(`[${label}] missing SKILL.md`);
    return problems;
  }
  const fields = parseFrontmatter(fs.readFileSync(skillMd, 'utf8'));
  if (!fields) {
    problems.push(`[${label}] SKILL.md missing valid YAML frontmatter`);
    return problems;
  }
  const expectedName = path.basename(dir);
  if (!fields.name) {
    problems.push(`[${label}] frontmatter missing \`name\``);
  } else {
    if (fields.name !== expectedName) {
      problems.push(`[${label}] frontmatter \`name\` (${fields.name}) does not match directory (${expectedName})`);
    }
    if (fields.name.length > 64 || !NAME_PATTERN.test(fields.name)) {
      problems.push(`[${label}] invalid frontmatter \`name\`: ${fields.name}`);
    }
  }
  if (!fields.description) {
    problems.push(`[${label}] frontmatter missing \`description\``);
  } else if (fields.description.length > 1024) {
    problems.push(`[${label}] frontmatter \`description\` exceeds 1024 chars (${fields.description.length})`);
  }
  return problems;
}

function checkReferences(dir, label) {
  const documents = [path.join(dir, 'SKILL.md')];
  for (const sub of ['references', 'assets']) {
    const at = path.join(dir, sub);
    if (fs.existsSync(at)) documents.push(...walk(at).filter(file => file.endsWith('.md')));
  }
  const broken = new Set();
  for (const document of documents) {
    if (!fs.existsSync(document)) continue;
    const text = fs.readFileSync(document, 'utf8');
    for (const match of text.matchAll(CITATION_PATTERN)) {
      if (!fs.existsSync(path.join(dir, match[1]))) {
        const rel = path.relative(dir, document).split(path.sep).join('/');
        broken.add(`[${label}] dangling reference: ${rel} -> ${match[1]}`);
      }
    }
  }
  return [...broken];
}

function checkLocaleParity(enDir, zhDir) {
  const problems = [];
  const enFiles = new Set(relativeFiles(enDir));
  const zhFiles = new Set(relativeFiles(zhDir));
  for (const file of [...enFiles].sort()) {
    if (!zhFiles.has(file)) problems.push(`[locale-parity] missing in locales/zh: ${file}`);
  }
  for (const file of [...zhFiles].sort()) {
    if (!enFiles.has(file)) problems.push(`[locale-parity] extra in locales/zh: ${file}`);
  }
  return problems;
}

function run() {
  const problems = [];
  if (!fs.existsSync(PRIMARY_DIR)) {
    problems.push(`primary skill directory missing: skills/${SKILL}`);
  } else {
    problems.push(...checkFrontmatter(PRIMARY_DIR, 'en'));
    problems.push(...checkReferences(PRIMARY_DIR, 'en'));
  }

  const hasZhLocale = fs.existsSync(ZH_LOCALE_ROOT);
  if (hasZhLocale) {
    if (!fs.existsSync(ZH_DIR)) {
      problems.push(`zh locale present but missing locales/zh/skills/${SKILL}`);
    } else {
      problems.push(...checkFrontmatter(ZH_DIR, 'zh'));
      problems.push(...checkReferences(ZH_DIR, 'zh'));
      if (fs.existsSync(PRIMARY_DIR)) problems.push(...checkLocaleParity(PRIMARY_DIR, ZH_DIR));
    }
  }

  if (problems.length) {
    console.error(`check failed (${problems.length} issue${problems.length === 1 ? '' : 's'}):`);
    for (const line of problems) console.error(`  - ${line}`);
    process.exitCode = 1;
    return;
  }

  const count = relativeFiles(PRIMARY_DIR).length;
  const localeNote = hasZhLocale ? ', zh locale parity verified' : '';
  console.log(`clean: skills/${SKILL} (${count} files, frontmatter & citations valid${localeNote})`);
}

run();
