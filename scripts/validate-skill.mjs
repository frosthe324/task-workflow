#!/usr/bin/env node
// Repository-only integrity check for the `task-workflow` skill.
// Makes zero assumptions about the local machine or installed agent harnesses.
//
//   node scripts/validate-skill.mjs   verify frontmatter, internal citations, and payload budget
//
// Exits 0 when clean, 1 on any error.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILL = 'task-workflow';
const PRIMARY_DIR = path.join(REPO, 'skills', SKILL);
const SKILL_MD_MAX_CHARS = 15_000;
const REFERENCES_MAX_CHARS = 80_000;

const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Relative citations resolved against the skill directory: Markdown docs plus any
// shipped `scripts/*.mjs` helper the references point at.
const CITATION_PATTERN = /(?<![\w/.-])((?:references|assets)\/[\w.-]+\.md|scripts\/[\w.-]+\.mjs)/g;

function isReadableFile(entry, fullPath, followFileSymlinks) {
  if (entry.isFile()) return true;
  if (!followFileSymlinks || !entry.isSymbolicLink()) return false;
  try {
    return fs.statSync(fullPath).isFile();
  } catch {
    return false;
  }
}

function walk(dir, { followFileSymlinks = false } = {}) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  const queue = [dir];
  while (queue.length) {
    const current = queue.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        queue.push(fullPath);
      } else if (isReadableFile(entry, fullPath, followFileSymlinks)) {
        files.push(fullPath);
      }
    }
  }
  return files.sort();
}

function loadSkillFiles(dir) {
  const skillMdPath = path.join(dir, 'SKILL.md');
  const skillText = fs.existsSync(skillMdPath) ? fs.readFileSync(skillMdPath, 'utf8') : null;
  const citationDocs = skillText === null ? [] : [{ file: skillMdPath, text: skillText }];
  const refTexts = [];

  for (const sub of ['references', 'assets']) {
    const files = walk(path.join(dir, sub), { followFileSymlinks: sub === 'references' });
    for (const file of files) {
      if (!file.endsWith('.md')) continue;
      const text = fs.readFileSync(file, 'utf8');
      citationDocs.push({ file, text });
      if (sub === 'references') refTexts.push(text);
    }
  }

  return { skillText, refTexts, citationDocs };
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

function checkFrontmatter(dir, label, skillText) {
  const problems = [];
  if (skillText === null) {
    problems.push(`[${label}] missing SKILL.md`);
    return problems;
  }
  const fields = parseFrontmatter(skillText);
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

function checkReferences(dir, label, citationDocs, knownFiles) {
  const broken = new Set();
  for (const { file, text } of citationDocs) {
    for (const match of text.matchAll(CITATION_PATTERN)) {
      // Every citation must resolve to a REAL readable file: a directory named
      // `scripts/helper.mjs` (or `references/notes.md`) is not a valid target.
      if (!knownFiles.has(path.join(dir, match[1]))) {
        const rel = path.relative(dir, file).split(path.sep).join('/');
        broken.add(`[${label}] dangling reference: ${rel} -> ${match[1]}`);
      }
    }
  }
  return [...broken];
}

// Files that a relative citation may point at: `references/`/`assets/` Markdown docs and
// shipped `scripts/*.mjs` helpers. Both lists only ever contain regular files. The script
// list comes from the caller's single `listSkillScripts` snapshot, so `scripts/` is
// traversed exactly once per validation run.
function collectCitableFiles(dir, skillScripts) {
  const citable = new Set();
  for (const sub of ['references', 'assets']) {
    for (const file of walk(path.join(dir, sub), { followFileSymlinks: true })) {
      if (file.endsWith('.md')) citable.add(file);
    }
  }
  for (const file of skillScripts) citable.add(file);
  return citable;
}

// Shipped `scripts/*.mjs` helpers; a directory named `*.mjs` never appears here.
function listSkillScripts(dir) {
  return walk(path.join(dir, 'scripts'), { followFileSymlinks: false }).filter((file) => file.endsWith('.mjs'));
}

// Count characters after normalizing CRLF so Windows and Linux checkouts agree.
function countChars(text) {
  return text.replace(/\r\n/g, '\n').length;
}

function measurePayload(skillText, refTexts) {
  const skillChars = skillText === null ? 0 : countChars(skillText);
  const refsChars = refTexts.reduce((sum, text) => sum + countChars(text), 0);
  return { skillChars, refsChars };
}

function checkPayloadBudget({ skillChars, refsChars }) {
  const problems = [];
  if (skillChars > SKILL_MD_MAX_CHARS) {
    problems.push(`[en] SKILL.md exceeds character budget (${skillChars} > ${SKILL_MD_MAX_CHARS})`);
  }
  if (refsChars > REFERENCES_MAX_CHARS) {
    problems.push(`[en] references/*.md exceed character budget (${refsChars} > ${REFERENCES_MAX_CHARS})`);
  }
  return problems;
}

// Every shipped helper script must at least parse. `loadSkillFiles` only reads `.md`, so
// `scripts/*.mjs` never counts toward the Markdown payload budgets.
function checkSkillScripts(dir, label, scripts) {
  const problems = [];
  for (const file of scripts) {
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (result.status !== 0) {
      const rel = path.relative(dir, file).split(path.sep).join('/');
      const detail =
        (result.stderr ?? '')
          .trim()
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .pop() ?? 'syntax error';
      problems.push(`[${label}] ${rel} failed \`node --check\`: ${detail}`);
    }
  }
  return problems;
}

export function validateSkillDir(dir = PRIMARY_DIR) {
  const problems = [];
  let payload = null;
  if (!fs.existsSync(dir)) {
    problems.push(`skill directory missing: ${dir}`);
  } else {
    const snapshot = loadSkillFiles(dir);
    // ONE `scripts/` snapshot feeds both the citation whitelist and the syntax check, so
    // both checks see exactly the same file list and the directory is scanned once.
    const skillScripts = listSkillScripts(dir);
    problems.push(...checkFrontmatter(dir, 'en', snapshot.skillText));
    problems.push(...checkReferences(dir, 'en', snapshot.citationDocs, collectCitableFiles(dir, skillScripts)));
    problems.push(...checkSkillScripts(dir, 'en', skillScripts));
    payload = measurePayload(snapshot.skillText, snapshot.refTexts);
    problems.push(...checkPayloadBudget(payload));
  }
  return { problems, payload };
}

function run(argv) {
  let dir = PRIMARY_DIR;
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] !== '--skill-dir') {
      console.error(`unknown argument: ${argv[index]}`);
      process.exitCode = 2;
      return;
    }
    dir = path.resolve(argv[(index += 1)] ?? '');
  }

  const { problems, payload } = validateSkillDir(dir);
  if (problems.length) {
    console.error(`check failed (${problems.length} issue${problems.length === 1 ? '' : 's'}):`);
    for (const line of problems) console.error(`  - ${line}`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `clean: ${path.relative(REPO, dir).split(path.sep).join('/') || dir} (frontmatter, citations & ` +
      `scripts valid, payload SKILL.md ${payload.skillChars}/${SKILL_MD_MAX_CHARS} + ` +
      `references ${payload.refsChars}/${REFERENCES_MAX_CHARS} chars)`,
  );
}

run(process.argv.slice(2));
