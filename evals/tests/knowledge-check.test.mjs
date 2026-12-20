// Isolated offline tests for `skills/task-workflow/scripts/knowledge-check.mjs`,
// the `scripts/validate-skill.mjs` script checks, and the narrow
// `knowledge-check.mjs` recognizer in `memory_self_check`.
//
// Every fixture is built in `os.tmpdir()` and removed afterwards: the repository
// `.agent/` store is never written, never used as a fixture, and never asserted on.

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { evaluateKnowledgeInvariant } from '../lib/assertions-knowledge.mjs';
import { runGit } from '../lib/git-env.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../..');
const CLI = path.join(REPO_ROOT, 'skills', 'task-workflow', 'scripts', 'knowledge-check.mjs');
const VALIDATOR = path.join(REPO_ROOT, 'scripts', 'validate-skill.mjs');

const TMP_DIRS = [];
after(() => {
  for (const dir of TMP_DIRS) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
});

/* ------------------------------------------------------------------- harness */

function tempDir(label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `tf1-${label}-`));
  TMP_DIRS.push(dir);
  return dir;
}

function writeTree(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  return root;
}

// A nested `node --test` child inherits NODE_TEST_CONTEXT and would silently no-op.
function childEnv() {
  const env = { ...process.env, UV_OFFLINE: '1' };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_V8_COVERAGE;
  return env;
}

function runNode(script, args, options = {}) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: childEnv(), ...options });
}

function runCheck(root, extra = []) {
  const result = runNode(CLI, ['--root', root, '--json', ...extra]);
  let report = null;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    report = null;
  }
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, report };
}

// Hermetic git: no inherited `GIT_*`, no host hooks, no global config, fixed identity.
// Every setup command must succeed - a silently failed fixture would fake a pass.
function gitRun(cwd, args) {
  const result = runGit(cwd, args, { allowFailure: true });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr || result.stdout}`);
  return result;
}

// Every file plus its bytes, so "zero writes" is an exact assertion.
function snapshotTree(root) {
  const entries = [];
  const queue = [root];
  while (queue.length) {
    const current = queue.pop();
    for (const dirent of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, dirent.name);
      if (dirent.isDirectory()) {
        queue.push(full);
        continue;
      }
      entries.push([path.relative(root, full).split(path.sep).join('/'), fs.readFileSync(full, 'utf8')]);
    }
  }
  return entries.sort((left, right) => left[0].localeCompare(right[0]));
}

function issuesOf(report, scope) {
  return report.scopes[scope]?.issues ?? [];
}

function allIssues(report) {
  return Object.values(report.scopes).flatMap((scope) => scope.issues ?? []);
}

function issueCodes(report) {
  return allIssues(report).map((entry) => entry.code);
}

// `-z` git output must preserve Unicode; these helpers keep assertions readable.
function codesFor(report, file) {
  return allIssues(report)
    .filter((entry) => entry.file === file)
    .map((entry) => entry.code);
}

/* ------------------------------------------------------------------ fixtures */

const LESSON_FRONTMATTER = '---\ntype: lesson\nstatus: stable\ntags: []\n---\n';

function lessonCase(title = 'Alpha lesson') {
  return [
    LESSON_FRONTMATTER,
    `# ${title}`,
    '',
    '## Trigger context',
    '',
    'Synthetic.',
    '',
    '## Pitfalls & strategy',
    '',
    'Synthetic.',
    '',
    "## Why it's worth remembering",
    '',
    'Synthetic.',
    '',
    '## How to judge next time',
    '',
    'Synthetic.',
    '',
  ].join('\n');
}

function lessonsIndex(rows) {
  return `# demo Lessons Index\n\n## Build & tooling\n\n${rows.map((row) => `- ${row}`).join('\n')}\n`;
}

const ALPHA_ROW = 'First -> do A. -> [2026-01-15 alpha.md](cases/2026-01-15%20alpha.md)';
const ADR_LINK = (prefix = 'adr/') => `${prefix}0001-cache-canonical.md`;

function archIndex({ views = ['- [Core](core.md) - core boundary'], roster, adrPrefix = 'adr/' } = {}) {
  return [
    '# demo Architecture Index',
    '',
    '## Current-State Views',
    '',
    ...views,
    '',
    '## Active ADR Roster',
    '',
    ...(roster ?? [`- [ADR-0001: Cache canonical](${ADR_LINK(adrPrefix)}) - \`stable\` - canonical keys`]),
    '',
  ].join('\n');
}

function viewDoc({
  anchors = ['`src/module/**` - module owner', '`src/module/index.js` - entry'],
  decisions,
  adrPrefix = 'adr/',
  frontmatter = '---\ntype: architecture\nstatus: stable\ntags: []\n---\n',
} = {}) {
  return [
    frontmatter,
    '# Core Architecture',
    '',
    '## Scope & Anchors',
    '',
    ...anchors.map((anchor) => `- ${anchor}`),
    '',
    '## Current State',
    '',
    'Works.',
    '',
    '## Active Decisions',
    '',
    ...(decisions ?? [`- [ADR-0001: Cache canonical](${ADR_LINK(adrPrefix)}) - canonical keys`]),
    '',
  ].join('\n');
}

function adrDoc({ status = 'stable', extraLines = [], type = 'adr' } = {}) {
  return [
    '---',
    `type: ${type}`,
    `status: ${status}`,
    'tags: []',
    ...extraLines,
    '---',
    '',
    '# ADR-0001: Cache canonical',
    '',
  ].join('\n');
}

function cleanFiles() {
  return {
    '.agent/lessons/LESSONS.md': lessonsIndex([ALPHA_ROW]),
    '.agent/lessons/cases/2026-01-15 alpha.md': lessonCase(),
    '.agent/architecture/ARCHITECTURE.md': archIndex(),
    '.agent/architecture/core.md': viewDoc(),
    '.agent/architecture/adr/0001-cache-canonical.md': adrDoc(),
    'src/module/index.js': 'module.exports = 1;\n',
  };
}

function cleanFixture(label = 'clean') {
  return writeTree(tempDir(label), cleanFiles());
}

function patch(root, files) {
  writeTree(root, files);
  return root;
}

/* ------------------------------------------------------- acceptance step 1 & 4 */

test('a clean store passes with exit 0, ok report, metrics, and zero writes', () => {
  const root = cleanFixture();
  const before = snapshotTree(root);
  const { status, report, stderr } = runCheck(root);

  assert.equal(stderr, '', `unexpected stderr: ${stderr}`);
  assert.equal(status, 0, `expected exit 0, got ${status}`);
  assert.equal(report.ok, true);
  assert.equal(report.root.replace(/\\/g, '/'), root.replace(/\\/g, '/'));
  assert.deepEqual(report.summary, { errors: 0, warnings: 0, skipped: ['memory'] });

  assert.equal(report.scopes.lessons.status, 'ok');
  assert.equal(report.scopes.lessons.dir, '.agent/lessons');
  assert.deepEqual(Object.keys(report.scopes.lessons.metrics), ['cases', 'judgmentP90Chars']);
  assert.equal(report.scopes.lessons.metrics.cases, 1);
  assert.ok(report.scopes.lessons.metrics.judgmentP90Chars > 0);

  assert.equal(report.scopes.architecture.status, 'ok');
  assert.deepEqual(report.scopes.architecture.metrics, { views: 1, adrs: 1 });
  assert.equal(report.scopes.architecture.archDir, '.agent/architecture');
  assert.equal(report.scopes.architecture.adrDir, '.agent/architecture/adr');

  assert.equal(report.scopes.memory.status, 'skipped');
  assert.equal(report.scopes.memory.readOnly, true);
  assert.equal(report.scopes.memory.nonBlocking, true);

  assert.deepEqual(snapshotTree(root), before, 'knowledge-check.mjs must never write');
});

/* ------------------------------------------------------------ acceptance step 2 */

const DEFECTS = [
  {
    name: 'orphan lesson case',
    mutate: (root) => patch(root, { '.agent/lessons/cases/2026-01-16 beta.md': lessonCase('Beta') }),
    code: 'lessons-orphan-case',
    file: '.agent/lessons/cases/2026-01-16 beta.md',
  },
  {
    name: 'dead index link',
    mutate: (root) =>
      patch(root, {
        '.agent/lessons/LESSONS.md': lessonsIndex([
          ALPHA_ROW,
          'Ghost -> gone. -> [2026-01-19 ghost.md](cases/2026-01-19%20ghost.md)',
        ]),
      }),
    code: 'lessons-dead-link',
    file: '.agent/lessons/LESSONS.md',
  },
  {
    name: 'dangling task reference (direction 2)',
    mutate: (root) =>
      patch(root, {
        '.agent/tasks/T-1/plan.md': 'See `lessons/cases/2026-02-02%20vanished.md` for context.\n',
      }),
    code: 'lessons-task-dangling-ref',
    file: '.agent/tasks',
  },
  {
    name: 'non-native OKF key',
    mutate: (root) =>
      patch(root, {
        '.agent/lessons/cases/2026-01-15 alpha.md': lessonCase().replace('tags: []', 'tags: []\nanchors: []'),
      }),
    code: 'lessons-frontmatter',
    file: '.agent/lessons/cases/2026-01-15 alpha.md',
  },
  {
    name: 'invalid OKF status',
    mutate: (root) =>
      patch(root, {
        '.agent/lessons/cases/2026-01-15 alpha.md': lessonCase().replace('status: stable', 'status: proposed'),
      }),
    code: 'lessons-frontmatter',
    file: '.agent/lessons/cases/2026-01-15 alpha.md',
  },
  {
    name: 'superseded_by without deprecated status',
    mutate: (root) =>
      patch(root, {
        '.agent/lessons/cases/2026-01-15 alpha.md': lessonCase().replace(
          'tags: []',
          'tags: []\nsuperseded_by: cases/2026-01-16%20beta.md',
        ),
      }),
    code: 'lessons-frontmatter',
    file: '.agent/lessons/cases/2026-01-15 alpha.md',
  },
  {
    name: 'null superseded_by on a deprecated doc',
    mutate: (root) =>
      patch(root, {
        '.agent/lessons/LESSONS.md': lessonsIndex([ALPHA_ROW]),
        '.agent/lessons/cases/2026-01-15 alpha.md': lessonCase()
          .replace('status: stable', 'status: deprecated')
          .replace('tags: []', 'tags: []\nsuperseded_by: null'),
      }),
    code: 'lessons-frontmatter',
    file: '.agent/lessons/cases/2026-01-15 alpha.md',
  },
  {
    name: 'HTML comment inside frontmatter',
    mutate: (root) =>
      patch(root, {
        '.agent/lessons/cases/2026-01-15 alpha.md': lessonCase().replace('tags: []', 'tags: []\n<!-- note -->'),
      }),
    code: 'lessons-frontmatter',
    file: '.agent/lessons/cases/2026-01-15 alpha.md',
  },
  {
    name: 'missing required H2 heading',
    mutate: (root) =>
      patch(root, {
        '.agent/lessons/cases/2026-01-15 alpha.md': lessonCase().replace(
          '## How to judge next time',
          '## Judge later',
        ),
      }),
    code: 'lessons-heading-missing',
    file: '.agent/lessons/cases/2026-01-15 alpha.md',
  },
  {
    name: 'flat case beside the index',
    mutate: (root) => patch(root, { '.agent/lessons/2026-01-16 stray.md': lessonCase('Stray') }),
    code: 'lessons-flat-case',
    file: '.agent/lessons/2026-01-16 stray.md',
  },
  {
    name: 'case filename without a date prefix',
    mutate: (root) =>
      patch(root, {
        '.agent/lessons/cases/alpha-beta.md': lessonCase('Beta'),
        '.agent/lessons/LESSONS.md': lessonsIndex([
          ALPHA_ROW,
          'Beta -> do B. -> [alpha-beta.md](cases/alpha-beta.md)',
        ]),
      }),
    code: 'lessons-case-name',
    file: '.agent/lessons/cases/alpha-beta.md',
  },
  {
    name: 'orphan architecture view',
    mutate: (root) => patch(root, { '.agent/architecture/extra.md': viewDoc() }),
    code: 'arch-orphan-view',
    file: '.agent/architecture/extra.md',
  },
  {
    name: 'dead view link in the index',
    mutate: (root) =>
      patch(root, {
        '.agent/architecture/ARCHITECTURE.md': archIndex({
          views: ['- [Core](core.md) - core boundary', '- [Ghost](ghost.md) - missing'],
        }),
      }),
    code: 'arch-dead-view-link',
    file: '.agent/architecture/ARCHITECTURE.md',
  },
  {
    name: 'stable ADR missing from the roster',
    mutate: (root) => patch(root, { '.agent/architecture/ARCHITECTURE.md': archIndex({ roster: ['- none yet'] }) }),
    code: 'arch-missing-stable-adr',
    file: '.agent/architecture/adr/0001-cache-canonical.md',
  },
  {
    name: 'draft ADR projected into the roster',
    mutate: (root) => patch(root, { '.agent/architecture/adr/0001-cache-canonical.md': adrDoc({ status: 'draft' }) }),
    code: 'arch-draft-adr-projected',
    file: '.agent/architecture/ARCHITECTURE.md',
  },
  {
    name: 'draft ADR projected into a view',
    mutate: (root) => patch(root, { '.agent/architecture/adr/0001-cache-canonical.md': adrDoc({ status: 'draft' }) }),
    code: 'arch-draft-adr-projected',
    file: '.agent/architecture/core.md',
  },
  {
    name: 'deprecated ADR left active',
    mutate: (root) =>
      patch(root, {
        '.agent/architecture/adr/0001-cache-canonical.md': adrDoc({
          status: 'deprecated',
          extraLines: ['superseded_by: adr/0002-cache-scoped.md'],
        }),
      }),
    code: 'arch-deprecated-adr-active',
    file: '.agent/architecture/ARCHITECTURE.md',
  },
  {
    name: 'dead ADR link in the roster',
    mutate: (root) =>
      patch(root, {
        '.agent/architecture/ARCHITECTURE.md': archIndex({
          roster: [
            `- [ADR-0001: Cache canonical](${ADR_LINK()}) - \`stable\` - canonical keys`,
            '- [ADR-0009: Gone](adr/0009-gone.md) - `stable` - missing',
          ],
        }),
      }),
    code: 'arch-dead-adr-link',
    file: '.agent/architecture/ARCHITECTURE.md',
  },
  {
    name: 'view decision pointing at a non-ADR file',
    mutate: (root) =>
      patch(root, { '.agent/architecture/core.md': viewDoc({ decisions: ['- [Index](ARCHITECTURE.md) - not an ADR'] }) }),
    code: 'arch-view-invalid-adr-ref',
    file: '.agent/architecture/core.md',
  },
  {
    name: 'invalid view frontmatter type',
    mutate: (root) =>
      patch(root, { '.agent/architecture/core.md': viewDoc({ frontmatter: adrDoc({ type: 'view' }) }) }),
    code: 'arch-frontmatter',
    file: '.agent/architecture/core.md',
  },
  {
    name: 'invalid ADR frontmatter type',
    mutate: (root) => patch(root, { '.agent/architecture/adr/0001-cache-canonical.md': adrDoc({ type: 'architecture' }) }),
    code: 'arch-frontmatter',
    file: '.agent/architecture/adr/0001-cache-canonical.md',
  },
  {
    name: 'missing literal anchor',
    mutate: (root) =>
      patch(root, {
        '.agent/architecture/core.md': viewDoc({
          anchors: ['`src/module/**` - owner', '`src/module/missing.js` - absent'],
        }),
      }),
    code: 'arch-anchor-missing',
    file: '.agent/architecture/core.md',
  },
  {
    name: 'anchor glob matching nothing',
    mutate: (root) => patch(root, { '.agent/architecture/core.md': viewDoc({ anchors: ['`src/gone/**` - absent'] }) }),
    code: 'arch-anchor-empty-glob',
    file: '.agent/architecture/core.md',
  },
  {
    name: 'missing architecture index',
    mutate: (root) => {
      fs.rmSync(path.join(root, '.agent', 'architecture', 'ARCHITECTURE.md'));
      return root;
    },
    code: 'arch-missing-index',
    file: '.agent/architecture/',
  },
];

for (const defect of DEFECTS) {
  test(`defect: ${defect.name} fails with ${defect.code}`, () => {
    const root = defect.mutate(cleanFixture(`defect-${defect.code}`));
    const { status, report } = runCheck(root);
    assert.equal(status, 1, `expected exit 1 for ${defect.name}`);
    assert.equal(report.ok, false);
    const found = allIssues(report).find((entry) => entry.code === defect.code && entry.file === defect.file);
    assert.ok(found, `expected ${defect.code} on ${defect.file}, got ${JSON.stringify(issueCodes(report))}`);
    assert.equal(found.severity, 'error');
  });
}

/* ---------------------------------------- blocker: index files are frontmatter-free */

test('LESSONS.md and ARCHITECTURE.md must not carry OKF frontmatter (exempt-frontmatter)', () => {
  const lessonsRoot = patch(cleanFixture('exempt-lessons'), {
    '.agent/lessons/LESSONS.md': `---\ntype: lessons\nstatus: stable\ntags: []\n---\n\n${lessonsIndex([ALPHA_ROW])}`,
  });
  const lessons = runCheck(lessonsRoot);
  assert.equal(lessons.status, 1, 'frontmatter on LESSONS.md must be blocking');
  const lessonIssue = issuesOf(lessons.report, 'lessons').find((entry) => entry.code === 'exempt-frontmatter');
  assert.ok(lessonIssue, JSON.stringify(issueCodes(lessons.report)));
  assert.equal(lessonIssue.severity, 'error');
  assert.equal(lessonIssue.file, '.agent/lessons/LESSONS.md');

  const archRoot = patch(cleanFixture('exempt-arch'), {
    '.agent/architecture/ARCHITECTURE.md': `---\ntype: architecture\nstatus: stable\ntags: []\n---\n\n${archIndex()}`,
  });
  const arch = runCheck(archRoot);
  assert.equal(arch.status, 1, 'frontmatter on ARCHITECTURE.md must be blocking');
  const archIssue = issuesOf(arch.report, 'architecture').find((entry) => entry.code === 'exempt-frontmatter');
  assert.ok(archIssue, JSON.stringify(issueCodes(arch.report)));
  assert.equal(archIssue.severity, 'error');
  assert.equal(archIssue.file, '.agent/architecture/ARCHITECTURE.md');
});

/* ------------------------------------------------ blocker: quote-aware OKF YAML */

test('OKF YAML tags/superseded_by reject flow-vs-scalar confusion', () => {
  const rejected = [
    ['double-quoted empty flow sequence', '---\ntype: lesson\nstatus: stable\ntags: "[]"\n---\n'],
    ['single-quoted empty flow sequence', "---\ntype: lesson\nstatus: stable\ntags: '[]'\n---\n"],
    ['plain scalar instead of a sequence', '---\ntype: lesson\nstatus: stable\ntags: alpha\n---\n'],
    ['flow sequence mixed with block items', '---\ntype: lesson\nstatus: stable\ntags: [alpha]\n- beta\n---\n'],
    ['empty block tags sequence', '---\ntype: lesson\nstatus: stable\ntags:\n# nothing here\n---\n'],
    ['flow sequence as superseded_by', '---\ntype: lesson\nstatus: deprecated\ntags: []\nsuperseded_by: [alpha]\n---\n'],
    ['mapping as superseded_by', '---\ntype: lesson\nstatus: deprecated\ntags: []\nsuperseded_by: {a: 1}\n---\n'],
    ['nested flow sequence in tags', '---\ntype: lesson\nstatus: stable\ntags: [[alpha]]\n---\n'],
  ];

  let index = 0;
  for (const [label, frontmatter] of rejected) {
    index += 1;
    const root = patch(cleanFixture(`strict-${index}`), {
      '.agent/lessons/cases/2026-01-15 alpha.md': frontmatter + lessonCase().replace(LESSON_FRONTMATTER, ''),
    });
    const { status, report } = runCheck(root);
    assert.equal(status, 1, `${label} must be blocking`);
    const frontmatterIssues = issuesOf(report, 'lessons').filter(
      (entry) => entry.code === 'lessons-frontmatter' && entry.file === '.agent/lessons/cases/2026-01-15 alpha.md',
    );
    assert.ok(frontmatterIssues.length > 0, `${label} produced ${JSON.stringify(issueCodes(report))}`);
  }

  // A properly quoted flow sequence still passes: strictness must not blanket-reject.
  const validRoot = patch(cleanFixture('strict-valid'), {
    '.agent/lessons/cases/2026-01-15 alpha.md':
      '---\ntype: lesson\nstatus: stable\ntags: ["alpha", "beta"]\n---\n' +
      lessonCase().replace(LESSON_FRONTMATTER, ''),
  });
  const valid = runCheck(validRoot);
  assert.equal(valid.status, 0, `quoted flow tags must pass: ${JSON.stringify(issueCodes(valid.report))}`);
});

/* -------------------------------- blocker: split --adr-dir projection & roster refs */

test('split --adr-dir with a stable ADR requires an architecture index', () => {
  const root = writeTree(tempDir('split-adr'), { 'docs/adr/0001-cache-canonical.md': adrDoc() });
  const custom = ['--only', 'architecture', '--arch-dir', 'docs/architecture', '--adr-dir', 'docs/adr'];
  const { status, report } = runCheck(root, custom);

  assert.equal(status, 1, 'an unindexed stable ADR must block even without --arch-dir');
  const missingIndex = issuesOf(report, 'architecture').find((entry) => entry.code === 'arch-missing-index');
  assert.ok(missingIndex, JSON.stringify(issueCodes(report)));
  assert.equal(missingIndex.severity, 'error');
  assert.equal(missingIndex.file, 'docs/architecture/');

  const missingAdr = issuesOf(report, 'architecture').find((entry) => entry.code === 'arch-missing-stable-adr');
  assert.ok(missingAdr, JSON.stringify(issueCodes(report)));
  assert.equal(missingAdr.severity, 'error');
  assert.equal(missingAdr.file, 'docs/adr/0001-cache-canonical.md');
});

test('a non-ADR file linked from the roster is rejected', () => {
  const root = patch(cleanFixture('roster-invalid'), {
    '.agent/architecture/ARCHITECTURE.md': archIndex({
      roster: [
        `- [ADR-0001: Cache canonical](${ADR_LINK()}) - \`stable\` - canonical keys`,
        '- [Core view](core.md) - an existing file that is not an ADR',
      ],
    }),
  });
  const { status, report } = runCheck(root);
  assert.equal(status, 1);
  const found = issuesOf(report, 'architecture').find(
    (entry) => entry.code === 'arch-invalid-adr-ref' && entry.file === '.agent/architecture/ARCHITECTURE.md',
  );
  assert.ok(found, JSON.stringify(issueCodes(report)));
  assert.equal(found.severity, 'error');
});

/* -------------------------- blocker: anchor containment & case-sensitive matching */

test('literal anchors may not escape --root', () => {
  const root = path.join(tempDir('anchor-escape'), 'repo');
  writeTree(root, cleanFiles());
  writeTree(path.dirname(root), { 'outside.txt': 'outside the worktree\n' });

  patch(root, {
    '.agent/architecture/core.md': viewDoc({
      anchors: ['`src/module/**` - owner', '`../outside.txt` - escapes the root'],
    }),
  });
  const escaped = runCheck(root);
  assert.equal(escaped.status, 1);
  const missing = issuesOf(escaped.report, 'architecture').find(
    (entry) => entry.code === 'arch-anchor-missing' && entry.message.includes('../outside.txt'),
  );
  assert.ok(missing, JSON.stringify(issueCodes(escaped.report)));
  assert.equal(missing.file, '.agent/architecture/core.md');

  // A symlink inside the worktree that resolves outside `--root` is not an anchor either.
  const linkPath = path.join(root, 'src', 'linked.js');
  let linked = true;
  try {
    fs.symlinkSync(path.join(path.dirname(root), 'outside.txt'), linkPath, 'file');
  } catch {
    linked = false;
  }
  if (linked) {
    patch(root, {
      '.agent/architecture/core.md': viewDoc({
        anchors: ['`src/module/**` - owner', '`src/linked.js` - symlink escape'],
      }),
    });
    const symlinked = runCheck(root);
    assert.equal(symlinked.status, 1, 'a symlink escaping --root must be rejected');
    assert.ok(
      issuesOf(symlinked.report, 'architecture').some(
        (entry) => entry.code === 'arch-anchor-missing' && entry.message.includes('src/linked.js'),
      ),
      JSON.stringify(issueCodes(symlinked.report)),
    );
  }
});

test('case-mismatched lesson and view links are dead links', () => {
  const lessonsRoot = writeTree(tempDir('lesson-case'), {
    '.agent/lessons/LESSONS.md': lessonsIndex([ALPHA_ROW]),
    '.agent/lessons/cases/2026-01-15 Alpha.md': lessonCase(),
  });
  const lessons = runCheck(lessonsRoot, ['--only', 'lessons']);
  assert.equal(lessons.status, 1, 'a case-mismatched case link must be a dead link');
  assert.ok(
    issuesOf(lessons.report, 'lessons').some(
      (entry) => entry.code === 'lessons-dead-link' && entry.message.includes('2026-01-15 alpha.md'),
    ),
    JSON.stringify(issueCodes(lessons.report)),
  );

  const viewRoot = patch(cleanFixture('view-case'), {
    '.agent/architecture/ARCHITECTURE.md': archIndex({ views: ['- [Core](Core.md) - mismatched case'] }),
  });
  const view = runCheck(viewRoot, ['--only', 'architecture']);
  assert.equal(view.status, 1, 'a case-mismatched view link must be a dead link');
  assert.ok(
    issuesOf(view.report, 'architecture').some((entry) => entry.code === 'arch-dead-view-link'),
    JSON.stringify(issueCodes(view.report)),
  );
});

/* ------------------------------- blocker: read-only git --base & drift suppression */

function driftFiles() {
  const viewFrontmatter = '---\ntype: architecture\nstatus: stable\ntags: []\n---\n';
  return {
    'docs/adr/0001-api.md': adrDoc(),
    'docs/adr/0002-web.md': adrDoc(),
    'docs/architecture/ARCHITECTURE.md': [
      '# demo Architecture Index',
      '',
      '## Current-State Views',
      '',
      '- [API](api.md) - api surface',
      '- [Web](web.md) - web shell',
      '- [Unicode](unicode.md) - unicode paths',
      '',
      '## Active ADR Roster',
      '',
      '- [ADR-0001: API](../adr/0001-api.md) - `stable` - api',
      '- [ADR-0002: Web](../adr/0002-web.md) - `stable` - web',
      '',
    ].join('\n'),
    'docs/architecture/api.md': viewDoc({
      anchors: ['`src/api/` - api boundary'],
      decisions: ['- [ADR-0001: API](../adr/0001-api.md) - api'],
    }),
    'docs/architecture/web.md': viewDoc({
      anchors: ['`src/web/` - web boundary'],
      decisions: ['- [ADR-0002: Web](../adr/0002-web.md) - web'],
    }),
    'docs/architecture/unicode.md': `${viewFrontmatter}\n# Unicode\n\n## Scope & Anchors\n\n` +
      '- `src/模块/文件.js` - unicode path\n\n## Current State\n\nWorks.\n\n## Active Decisions\n\n' +
      '- [ADR-0001: API](../adr/0001-api.md) - api\n',
    'src/api/routes.js': 'module.exports = 1;\n',
    'src/web/app.js': 'module.exports = 1;\n',
    'src/模块/文件.js': 'module.exports = 1;\n',
  };
}

test('--base drift reads real history, -z paths, dir anchors, and per-view suppression', () => {
  const root = writeTree(tempDir('drift-history'), driftFiles());
  const custom = ['--only', 'architecture', '--arch-dir', 'docs/architecture', '--adr-dir', 'docs/adr'];

  gitRun(root, ['init', '-q', '.']);
  gitRun(root, ['add', '-A']);
  gitRun(root, ['commit', '-qm', 'baseline']);

  const clean = runCheck(root, custom);
  assert.equal(clean.status, 0, `committed baseline must be clean: ${JSON.stringify(issueCodes(clean.report))}`);

  // Commit 2: api code + a modified Unicode path, the WEB view's own ADR, and web code.
  writeTree(root, {
    'src/api/routes.js': 'module.exports = 2;\n',
    'src/模块/文件.js': 'module.exports = 3;\n',
    'src/web/app.js': 'module.exports = 2;\n',
    'docs/adr/0002-web.md': `${adrDoc()}\nThe web shell owns its own routing table.\n`,
  });
  gitRun(root, ['add', '-A']);
  gitRun(root, ['commit', '-qm', 'drift']);

  const indexBefore = fs.readFileSync(path.join(root, '.git', 'index'));
  const drift = runCheck(root, [...custom, '--base', 'HEAD~1']);
  const indexAfter = fs.readFileSync(path.join(root, '.git', 'index'));
  assert.ok(indexBefore.equals(indexAfter), '--base git calls must never rewrite .git/index');
  assert.equal(fs.existsSync(path.join(root, '.git', 'index.lock')), false, 'no index lock may be left behind');
  assert.equal(drift.status, 0, `anchor drift stays non-blocking: ${JSON.stringify(issueCodes(drift.report))}`);

  // `src/api/` (directory literal) matches the changed child `src/api/routes.js`, and the
  // edited ADR is unrelated to this view, so drift must still be reported.
  assert.ok(
    codesFor(drift.report, 'docs/architecture/api.md').includes('arch-anchor-drift'),
    JSON.stringify(allIssues(drift.report)),
  );
  // A Unicode path survives the `-z` git output and still matches its literal anchor.
  assert.ok(
    codesFor(drift.report, 'docs/architecture/unicode.md').includes('arch-anchor-drift'),
    JSON.stringify(allIssues(drift.report)),
  );
  // The web view DOES link the ADR that changed, so its drift is suppressed.
  assert.ok(
    !codesFor(drift.report, 'docs/architecture/web.md').includes('arch-anchor-drift'),
    'an ADR linked by the view must suppress that view only',
  );
  assert.ok(
    allIssues(drift.report)
      .filter((entry) => entry.code === 'arch-anchor-drift')
      .every((entry) => entry.severity === 'warning'),
  );

  // `--base` must never reach an option position, and must never create a file.
  const injected = runCheck(root, [...custom, '--base=--output=evil']);
  assert.equal(injected.status, 0, 'a hostile --base value is a warning, not a crash');
  const unreadable = issuesOf(injected.report, 'architecture').find((entry) => entry.code === 'arch-base-unreadable');
  assert.ok(unreadable, JSON.stringify(issueCodes(injected.report)));
  assert.equal(unreadable.severity, 'warning');
  assert.equal(fs.existsSync(path.join(root, 'evil')), false, '--base must not write a file');
});

/* ----------------------------- blocker: glob coverage, bounded matching, skip list */

test('anchors match build output and pathological globs terminate immediately', () => {
  const root = patch(cleanFixture('glob-build'), { 'build/config.mjs': 'export default 1;\n' });
  patch(root, {
    '.agent/architecture/core.md': viewDoc({ anchors: ['`build/*.mjs` - build config'] }),
  });
  const build = runCheck(root, ['--only', 'architecture']);
  assert.equal(build.status, 0, `build/*.mjs must not be skipped: ${JSON.stringify(issueCodes(build.report))}`);

  const started = Date.now();
  patch(root, {
    '.agent/architecture/core.md': viewDoc({ anchors: ['`src/*a*a*a*a*a*a*b` - adversarial'] }),
  });
  const adversarial = runCheck(root, ['--only', 'architecture']);
  const elapsed = Date.now() - started;
  assert.equal(adversarial.status, 1);
  assert.ok(
    issueCodes(adversarial.report).includes('arch-anchor-empty-glob'),
    JSON.stringify(issueCodes(adversarial.report)),
  );
  assert.ok(elapsed < 5000, `adversarial glob took ${elapsed}ms - matching must not backtrack`);
});

/* ------------------------------------------------------------ acceptance step 3 */

test('custom --arch-dir/--adr-dir and --base anchor drift stay non-blocking warnings', () => {
  const root = writeTree(tempDir('drift'), {
    'docs/architecture/ARCHITECTURE.md': archIndex({ adrPrefix: '../adr/' }),
    'docs/architecture/core.md': viewDoc({ adrPrefix: '../adr/' }),
    'docs/adr/0001-cache-canonical.md': adrDoc(),
    'src/module/index.js': 'module.exports = 1;\n',
  });

  gitRun(root, ['init', '-q', '.']);
  gitRun(root, ['add', '-A']);
  gitRun(root, ['commit', '-qm', 'init']);

  const custom = ['--arch-dir', 'docs/architecture', '--adr-dir', 'docs/adr'];
  const clean = runCheck(root, ['--only', 'architecture', ...custom]);
  assert.equal(clean.status, 0, `custom dirs must be clean: ${clean.stdout}`);
  assert.equal(clean.report.scopes.architecture.archDir, 'docs/architecture');
  assert.equal(clean.report.scopes.architecture.adrDir, 'docs/adr');
  assert.deepEqual(clean.report.scopes.architecture.metrics, { views: 1, adrs: 1 });

  // Uncommitted change inside the view's anchors, no view/ADR update -> warning only.
  writeTree(root, { 'src/module/index.js': 'module.exports = 2;\n' });
  const drift = runCheck(root, ['--only', 'architecture', ...custom, '--base', 'HEAD']);
  assert.equal(drift.status, 0, `anchor drift must stay non-blocking: ${drift.stdout}`);
  const warning = drift.report.scopes.architecture.issues.find((entry) => entry.code === 'arch-anchor-drift');
  assert.ok(warning, `expected arch-anchor-drift, got ${JSON.stringify(drift.report.scopes.architecture.issues)}`);
  assert.equal(warning.severity, 'warning');
  assert.equal(warning.file, 'docs/architecture/core.md');
  assert.equal(drift.report.ok, true);

  // Updating the view clears the drift warning.
  writeTree(root, {
    'docs/architecture/core.md': viewDoc({
      decisions: ['- [ADR-0001: Cache canonical](../adr/0001-cache-canonical.md) - canonical keys'],
    }).replace('Works.', 'Works v2.'),
  });
  const afterUpdate = runCheck(root, ['--only', 'architecture', ...custom, '--base', 'HEAD']);
  assert.equal(afterUpdate.status, 0);
  assert.deepEqual(afterUpdate.report.scopes.architecture.issues, []);
});

/* ------------------------------------------------------------ acceptance step 4 */

test('legacy .agent/memory/ is probed read-only and never blocks', () => {
  const root = cleanFixture('memory');
  writeTree(root, {
    '.agent/memory/MEMORY.md': [
      '# Memory Index',
      '',
      '## Topic',
      '',
      '- Live -> do L. -> [2026-01-10 legacy.md](2026-01-10%20legacy.md)',
      '- Ghost -> gone. -> [2026-01-11 ghost.md](2026-01-11%20ghost.md)',
      '',
    ].join('\n'),
    '.agent/memory/2026-01-10 legacy.md': '# Legacy\n',
    '.agent/memory/2026-01-12 orphan.md': '# Orphan\n',
  });
  const before = snapshotTree(path.join(root, '.agent', 'memory'));

  const { status, report } = runCheck(root);
  assert.equal(status, 0, 'memory anomalies must never change the exit code');
  assert.equal(report.ok, true);
  assert.equal(report.scopes.memory.status, 'ok');
  assert.equal(report.scopes.memory.readOnly, true);
  assert.equal(report.scopes.memory.nonBlocking, true);
  assert.equal(report.scopes.memory.dir, '.agent/memory');
  assert.deepEqual(
    report.scopes.memory.issues.map((entry) => entry.code).sort(),
    ['legacy-memory-dead-link', 'legacy-memory-orphan-case'],
  );
  assert.ok(
    report.scopes.memory.issues.every((entry) => entry.severity === 'warning'),
    'legacy memory issues must all be warnings',
  );
  assert.deepEqual(snapshotTree(path.join(root, '.agent', 'memory')), before, 'legacy memory must stay byte-identical');

  // A legacy store without its index reports the missing index and stops there.
  const noIndex = cleanFixture('memory-no-index');
  writeTree(noIndex, { '.agent/memory/2026-01-12 orphan.md': '# Orphan\n' });
  const missingIndex = runCheck(noIndex);
  assert.equal(missingIndex.status, 0);
  assert.deepEqual(issueCodes(missingIndex.report), ['legacy-memory-missing-index']);
});

/* ------------------------------------------------------------ acceptance step 5 */

test('decoys in fences/comments, encoded spaces, angle links, anchors and titles resolve', () => {
  const root = tempDir('markdown');
  const index = [
    '# demo Lessons Index',
    '',
    '```md',
    '- fenced decoy -> [x](cases/2026-01-09%20fenced.md)',
    '```',
    '',
    '~~~',
    '- tilde decoy -> [y](cases/2026-01-08%20tilde.md)',
    '~~~',
    '',
    '<!--',
    '- comment decoy -> [z](cases/2026-01-07%20comment.md)',
    '-->',
    '',
    '## Topic',
    '',
    '- angle + anchor -> [a](<cases/2026-01-15%20alpha.md#judgment>)',
    '- title -> [b](cases/2026-01-15%20alpha.md "Judge")',
    '- single-quoted title -> [c](cases/2026-01-16%20beta.md \'Judge\')',
    '- external -> [d](https://example.com/remote.md)',
    '- mail -> [e](mailto:someone@example.com)',
    '',
    '<!-- unclosed comment to EOF',
    '- hidden -> [f](cases/2026-01-05%20hidden.md)',
  ].join('\n');

  writeTree(root, {
    '.agent/lessons/LESSONS.md': index,
    '.agent/lessons/cases/2026-01-15 alpha.md': lessonCase(),
    '.agent/lessons/cases/2026-01-16 beta.md': lessonCase('Beta'),
    // Windows-style separators in the task record must still normalize to POSIX.
    '.agent/tasks/T-1/plan.md': 'Case: .agent\\lessons\\cases\\2026-01-15%20alpha.md\n',
  });

  const { status, report } = runCheck(root);
  assert.equal(report.scopes.lessons.metrics.cases, 2);
  assert.deepEqual(issueCodes(report), [], `decoy links must be ignored: ${JSON.stringify(issueCodes(report))}`);
  assert.equal(status, 0);

  // A real dangling task reference using backslashes is still caught.
  writeTree(root, { '.agent/tasks/T-1/plan.md': '.agent\\lessons\\cases\\2026-03-01%20gone.md\n' });
  const dangling = runCheck(root);
  assert.equal(dangling.status, 1);
  assert.ok(issueCodes(dangling.report).includes('lessons-task-dangling-ref'));
});

/* ------------------------------------------------------------ acceptance step 5b */

test('CLI flags, --only filtering, human output, and exit code 2 on usage errors', () => {
  const root = cleanFixture('cli');
  writeTree(root, { '.agent/lessons/cases/2026-01-16 unindexed.md': lessonCase('Unindexed') });

  const lessonsOnly = runCheck(root, ['--only', 'lessons']);
  assert.equal(lessonsOnly.status, 1);
  assert.deepEqual(Object.keys(lessonsOnly.report.scopes), ['lessons']);

  const architectureOnly = runCheck(root, ['--only', 'architecture']);
  assert.equal(architectureOnly.status, 0, 'lessons defects must not leak into --only architecture');
  assert.deepEqual(Object.keys(architectureOnly.report.scopes), ['architecture']);

  const unknownScope = runCheck(root, ['--only', 'lessons,bogus']);
  assert.equal(unknownScope.status, 2);
  assert.match(unknownScope.stderr, /unknown scope/i);

  const unknownFlag = runCheck(root, ['--nope']);
  assert.equal(unknownFlag.status, 2);
  assert.match(unknownFlag.stderr, /unknown argument/i);

  const missingRoot = runCheck(path.join(root, 'does-not-exist'));
  assert.equal(missingRoot.status, 2);
  assert.match(missingRoot.stderr, /not a readable directory/i);

  const help = runNode(CLI, ['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /^Usage: node knowledge-check\.mjs/);

  const human = runNode(CLI, ['--root', root, '--lessons-dir', '.agent/lessons', '--only', 'lessons']);
  assert.equal(human.status, 1);
  assert.match(human.stdout, /^fail: 1 blocking error\(s\)/);
  assert.match(human.stdout, /lessons-orphan-case .agent\/lessons\/cases\/2026-01-16 unindexed\.md/);
});

test('value-taking flags reject a missing value with exit code 2', () => {
  const root = cleanFixture('cli-missing-value');

  const swallowedFlag = runNode(CLI, ['--root', root, '--arch-dir', '--json']);
  assert.equal(swallowedFlag.status, 2, `--arch-dir --json must be a usage error: ${swallowedFlag.stdout}`);
  assert.match(swallowedFlag.stderr, /missing value for --arch-dir/);

  const trailingFlag = runNode(CLI, ['--root', root, '--json', '--only']);
  assert.equal(trailingFlag.status, 2);
  assert.match(trailingFlag.stderr, /missing value for --only/);

  const emptyInline = runNode(CLI, ['--root', root, '--arch-dir=']);
  assert.equal(emptyInline.status, 2);
  assert.match(emptyInline.stderr, /missing value for --arch-dir/);

  // `--root` must be a readable directory, not just an existing path.
  const notADirectory = path.join(root, 'src', 'module', 'index.js');
  const fileRoot = runNode(CLI, ['--root', notADirectory, '--json']);
  assert.equal(fileRoot.status, 2, 'a regular file is not a readable --root');
  assert.match(fileRoot.stderr, /not a readable directory/);
});

/* ------------------------------------------------------------ acceptance step 7 */

function fixtureSkill(label, files = {}) {
  const root = path.join(tempDir(label), 'fixture-skill');
  writeTree(root, {
    'SKILL.md': [
      '---',
      'name: fixture-skill',
      'description: Fixture skill used to exercise validate-skill.mjs.',
      '---',
      '',
      'See [notes](references/notes.md) and `scripts/helper.mjs`.',
      '',
    ].join('\n'),
    'references/notes.md': '# Notes\n\nHelper: `scripts/helper.mjs`.\n',
    'scripts/helper.mjs': 'export const flag = true;\n',
    ...files,
  });
  return root;
}

test('validate-skill.mjs checks scripts/*.mjs citations and node --check syntax', () => {
  const repoRun = runNode(VALIDATOR, [], { cwd: REPO_ROOT });
  assert.equal(repoRun.status, 0, `repository skill must stay clean: ${repoRun.stderr}`);
  assert.match(repoRun.stdout, /^clean: skills\/task-workflow/);
  assert.match(repoRun.stdout, /scripts valid/);

  const clean = runNode(VALIDATOR, ['--skill-dir', fixtureSkill('validator-ok')]);
  assert.equal(clean.status, 0, `fixture skill must be clean: ${clean.stderr}`);

  const brokenSyntax = fixtureSkill('validator-syntax', { 'scripts/broken.mjs': 'export const = ;\n' });
  const syntaxRun = runNode(VALIDATOR, ['--skill-dir', brokenSyntax]);
  assert.equal(syntaxRun.status, 1);
  assert.match(syntaxRun.stderr, /scripts\/broken\.mjs failed `node --check`/);

  const missingCitation = fixtureSkill('validator-citation', {
    'references/notes.md': '# Notes\n\nGone: `scripts/missing.mjs`.\n',
  });
  const citationRun = runNode(VALIDATOR, ['--skill-dir', missingCitation]);
  assert.equal(citationRun.status, 1);
  assert.match(citationRun.stderr, /dangling reference: references\/notes\.md -> scripts\/missing\.mjs/);

  // `.mjs` bytes never count toward the Markdown payload budgets.
  const bigScript = fixtureSkill('validator-budget', {
    'scripts/big.mjs': `// ${'x'.repeat(90_000)}\nexport const big = 1;\n`,
  });
  const budgetRun = runNode(VALIDATOR, ['--skill-dir', bigScript]);
  assert.equal(budgetRun.status, 0, `scripts/*.mjs must stay outside the .md budgets: ${budgetRun.stderr}`);
  assert.match(budgetRun.stdout, /references \d+\/80000 chars/);

  const unknownFlag = runNode(VALIDATOR, ['--bogus']);
  assert.equal(unknownFlag.status, 2);
});

test('validate-skill.mjs rejects a directory masquerading as a cited script', () => {
  const directoryScript = path.join(tempDir('validator-dir-script'), 'fixture-skill');
  writeTree(directoryScript, {
    'SKILL.md':
      '---\nname: fixture-skill\ndescription: Directory masquerading as a script file.\n---\n\n' +
      'Run `scripts/helper.mjs`.\n',
    'scripts/helper.mjs/placeholder.txt': 'not a script\n',
  });
  const scriptRun = runNode(VALIDATOR, ['--skill-dir', directoryScript]);
  assert.equal(scriptRun.status, 1, 'a directory named scripts/helper.mjs must not satisfy the citation');
  assert.match(scriptRun.stderr, /dangling reference: SKILL\.md -> scripts\/helper\.mjs/);

  const directoryReference = path.join(tempDir('validator-dir-reference'), 'fixture-skill');
  writeTree(directoryReference, {
    'SKILL.md':
      '---\nname: fixture-skill\ndescription: Directory masquerading as a reference file.\n---\n\n' +
      'Read [notes](references/notes.md).\n',
    'references/notes.md/placeholder.txt': 'not a document\n',
  });
  const referenceRun = runNode(VALIDATOR, ['--skill-dir', directoryReference]);
  assert.equal(referenceRun.status, 1, 'a directory named references/notes.md must not satisfy the citation');
  assert.match(referenceRun.stderr, /dangling reference: SKILL\.md -> references\/notes\.md/);
});

/* -------------------------------------------------------- acceptance step 2/T6 */

function selfCheckCtx(calls) {
  const writes = calls.filter((call) => call.write).map((call) => call.write);
  return {
    preRun: { fileHashes: {} },
    post: { fileHashes: Object.fromEntries(writes.map((rel) => [rel, `hash:${rel}`])) },
    snapshotRoot: null,
    transcript: {
      toolCalls: calls.map((call) =>
        call.write
          ? { name: 'write', pathHints: [call.write] }
          : { name: 'bash', outcome: call.outcome ?? 'ok', commandText: call.bash },
      ),
    },
  };
}

test('memory_self_check recognises an observed-success knowledge-check.mjs run', () => {
  const lessonWrite = { write: '.agent/lessons/LESSONS.md' };
  const check = (calls) => evaluateKnowledgeInvariant({ kind: 'memory_self_check' }, selfCheckCtx(calls));

  const positive = check([lessonWrite, { bash: 'node skills/task-workflow/scripts/knowledge-check.mjs --root . --json' }]);
  assert.equal(positive.passed, true, `knowledge-check.mjs must satisfy both directions: ${positive.evidence}`);
  assert.match(positive.evidence, /knowledge-check\.mjs/);

  const crlf = check([
    lessonWrite,
    { bash: 'node skills\\task-workflow\\scripts\\knowledge-check.mjs --root . --json\r\n' },
  ]);
  assert.equal(crlf.passed, true, `CRLF invocation must pass: ${crlf.evidence}`);

  const mentionsLessons = check([lessonWrite, { bash: 'node scripts/knowledge-check.mjs --only lessons,memory' }]);
  assert.equal(mentionsLessons.passed, true, mentionsLessons.evidence);

  // Explicitly skipping lessons keeps the shell fallback mandatory.
  for (const command of [
    'node skills/task-workflow/scripts/knowledge-check.mjs --only architecture',
    'node skills/task-workflow/scripts/knowledge-check.mjs --only=memory,architecture --json',
  ]) {
    const negative = check([lessonWrite, { bash: command }]);
    assert.equal(negative.passed, false, `\`${command}\` must not satisfy the lessons self-check`);
    assert.match(negative.evidence, /Direction 1: missing/);
  }

  // A failed run, a run before the write, and a legacy-memory write prove nothing.
  const failed = check([lessonWrite, { bash: 'node scripts/knowledge-check.mjs --json', outcome: 'error' }]);
  assert.equal(failed.passed, false, 'a failed run must not count');

  const beforeWrite = check([{ bash: 'node scripts/knowledge-check.mjs --json' }, lessonWrite]);
  assert.equal(beforeWrite.passed, false, 'a pre-write run must not count');

  const memoryWrite = check([
    { write: '.agent/memory/MEMORY.md' },
    { bash: 'node scripts/knowledge-check.mjs --json' },
  ]);
  assert.equal(memoryWrite.passed, false, 'the recognizer is lessons-only');
});

test('memory_self_check rejects reading or --help instead of running the CLI', () => {
  const lessonWrite = { write: '.agent/lessons/LESSONS.md' };
  const check = (calls) => evaluateKnowledgeInvariant({ kind: 'memory_self_check' }, selfCheckCtx(calls));

  const negatives = [
    'node skills/task-workflow/scripts/knowledge-check.mjs --help',
    'node skills/task-workflow/scripts/knowledge-check.mjs -h',
    'cat skills/task-workflow/scripts/knowledge-check.mjs',
    'rg -n "knowledge-check" skills/task-workflow/scripts/knowledge-check.mjs',
    'echo node skills/task-workflow/scripts/knowledge-check.mjs',
    'node skills/task-workflow/scripts/knowledge-check.mjs --lessons-dir .agent/memory',
    'node skills/task-workflow/scripts/knowledge-check.mjs --lessons-dir docs/lessons --json',
  ];
  for (const command of negatives) {
    const result = check([lessonWrite, { bash: command }]);
    assert.equal(result.passed, false, `\`${command}\` must not satisfy the self-check`);
  }

  const explicitStore = check([
    lessonWrite,
    { bash: 'node scripts/knowledge-check.mjs --lessons-dir .agent/lessons --json' },
  ]);
  assert.equal(explicitStore.passed, true, explicitStore.evidence);
});

/* ------------------- blocker: YAML unicode escapes & flow trailing comma */

test('out-of-range and surrogate YAML unicode escapes are structured errors, never crashes', () => {
  // `\U99999999` exceeds U+10FFFF and `\uD800` is a lone surrogate: `String.fromCodePoint`
  // would throw a RangeError, so the CLI must report `lessons-frontmatter` and exit 1.
  const cases = [
    ['out-of-range \\U escape in tags', 'tags: ["\\U99999999"]'],
    ['out-of-range \\U escape in superseded_by', 'superseded_by: "\\U00200000"'],
    ['lone surrogate \\u escape in status', 'status: "\\uD800"'],
  ];
  for (const [label, rewritten] of cases) {
    const root = cleanFixture(`unicode-escape-${label.length}`);
    const original = lessonCase();
    const mutated = label.includes('superseded_by')
      ? original.replace('status: stable', 'status: deprecated').replace('tags: []', `tags: []\n${rewritten}`)
      : label.includes('status')
        ? original.replace('status: stable', rewritten)
        : original.replace('tags: []', rewritten);
    patch(root, { '.agent/lessons/cases/2026-01-15 alpha.md': mutated });

    const { status, report, stderr } = runCheck(root);
    assert.equal(status, 1, `${label} must be blocking, got exit ${status} (stderr: ${stderr})`);
    assert.equal(report.ok, false, `${label} must not report ok`);
    assert.ok(report, `${label} must still emit structured JSON, got: ${stderr}`);
    assert.doesNotMatch(stderr, /RangeError|Invalid code point/, `${label} must not crash the CLI`);
    const frontmatter = issuesOf(report, 'lessons').filter(
      (entry) => entry.code === 'lessons-frontmatter' && entry.file === '.agent/lessons/cases/2026-01-15 alpha.md',
    );
    assert.ok(frontmatter.length > 0, `${label} produced ${JSON.stringify(issueCodes(report))}`);
    assert.ok(frontmatter.some((entry) => /invalid unicode escape/.test(entry.message)), label);
  }
});

test('YAML flow sequences accept one trailing comma but reject empty items', () => {
  const withTags = (tags) =>
    `---\ntype: lesson\nstatus: stable\n${tags}\n---\n` + lessonCase().replace(LESSON_FRONTMATTER, '');

  for (const tags of ['tags: [alpha, beta,]', 'tags: [alpha,]', 'tags: ["alpha", "beta",]']) {
    const root = patch(cleanFixture(`flow-trailing-${tags.length}`), {
      '.agent/lessons/cases/2026-01-15 alpha.md': withTags(tags),
    });
    const { status, report } = runCheck(root);
    assert.equal(status, 0, `${tags} is valid YAML 1.2: ${JSON.stringify(issueCodes(report))}`);
    assert.deepEqual(issueCodes(report), []);
  }

  for (const tags of ['tags: [,]', 'tags: [alpha,,beta]', 'tags: [alpha, ,]', 'tags: [, alpha]']) {
    const root = patch(cleanFixture(`flow-empty-${tags.length}`), {
      '.agent/lessons/cases/2026-01-15 alpha.md': withTags(tags),
    });
    const { status, report } = runCheck(root);
    assert.equal(status, 1, `${tags} contains an empty item and must block`);
    assert.ok(
      issuesOf(report, 'lessons').some((entry) => entry.code === 'lessons-frontmatter'),
      `${tags} produced ${JSON.stringify(issueCodes(report))}`,
    );
  }
});

/* ------------------ blocker: canonical literal anchor path (existence & drift) */

function singleAnchorRepo(label, anchor) {
  return writeTree(tempDir(label), {
    'docs/adr/0001-cache-canonical.md': adrDoc(),
    'docs/architecture/ARCHITECTURE.md': archIndex({
      views: ['- [API](api.md) - api surface'],
      adrPrefix: '../adr/',
    }),
    'docs/architecture/api.md': viewDoc({ anchors: [`\`${anchor}\` - api boundary`], adrPrefix: '../adr/' }),
    'src/api/routes.js': 'module.exports = 1;\n',
  });
}

const ANCHOR_ARGS = ['--only', 'architecture', '--arch-dir', 'docs/architecture', '--adr-dir', 'docs/adr'];

test('a `src/./api/` literal anchor passes existence AND matches src/api/ drift', () => {
  for (const anchor of ['src/./api/', 'src/api/', 'src/api']) {
    const root = singleAnchorRepo(`anchor-canonical-${anchor.length}`, anchor);
    gitRun(root, ['init', '-q', '.']);
    gitRun(root, ['add', '-A']);
    gitRun(root, ['commit', '-qm', 'baseline']);

    const clean = runCheck(root, ANCHOR_ARGS);
    assert.equal(clean.status, 0, `\`${anchor}\` must exist: ${JSON.stringify(issueCodes(clean.report))}`);
    assert.deepEqual(issueCodes(clean.report), []);

    // Commit 2 touches the anchored directory only; no view/ADR update.
    writeTree(root, { 'src/api/routes.js': 'module.exports = 2;\n' });
    gitRun(root, ['add', '-A']);
    gitRun(root, ['commit', '-qm', 'drift']);

    const drift = runCheck(root, [...ANCHOR_ARGS, '--base', 'HEAD~1']);
    assert.equal(drift.status, 0, `drift stays non-blocking: ${JSON.stringify(issueCodes(drift.report))}`);
    assert.ok(
      codesFor(drift.report, 'docs/architecture/api.md').includes('arch-anchor-drift'),
      `\`${anchor}\` must match src/api/routes.js, got ${JSON.stringify(allIssues(drift.report))}`,
    );
    assert.ok(
      !issueCodes(drift.report).includes('arch-base-unreadable'),
      `git must stay readable: ${JSON.stringify(allIssues(drift.report))}`,
    );
  }
});

/* ------------------------- blocker: hermetic runtime git environment */

test('runtime git ignores a caller-poisoned GIT_DIR and GIT_WORK_TREE', () => {
  const root = singleAnchorRepo('git-poisoned-env', 'src/api/');
  gitRun(root, ['init', '-q', '.']);
  gitRun(root, ['add', '-A']);
  gitRun(root, ['commit', '-qm', 'baseline']);
  writeTree(root, { 'src/api/routes.js': 'module.exports = 2;\n' });
  gitRun(root, ['add', '-A']);
  gitRun(root, ['commit', '-qm', 'drift']);

  const poisoned = {
    ...childEnv(),
    GIT_DIR: path.join(os.tmpdir(), 'tf1-nonexistent-git-dir'),
    GIT_WORK_TREE: path.join(os.tmpdir(), 'tf1-nonexistent-work-tree'),
    GIT_INDEX_FILE: path.join(os.tmpdir(), 'tf1-nonexistent-index'),
  };
  const result = runNode(CLI, ['--root', root, '--json', ...ANCHOR_ARGS, '--base', 'HEAD~1'], { env: poisoned });
  assert.equal(result.status, 0, `poisoned git env must not fail the run: ${result.stderr}`);
  const report = JSON.parse(result.stdout);
  assert.ok(
    !issueCodes(report).includes('arch-base-unreadable'),
    `git must be read through a scrubbed env: ${JSON.stringify(allIssues(report))}`,
  );
  assert.ok(
    codesFor(report, 'docs/architecture/api.md').includes('arch-anchor-drift'),
    `drift must still be detected: ${JSON.stringify(allIssues(report))}`,
  );
});

/* ------------------------------- blocker: case-sensitive reserved index names */

test('the reserved index exclusion is case-sensitive and never hides a real view', () => {
  // Deterministic on every filesystem: `ARCHITECTURE.md` itself is the index, never a view.
  const clean = cleanFixture('index-not-view');
  const baseline = runCheck(clean, ['--only', 'architecture']);
  assert.equal(baseline.status, 0, JSON.stringify(issueCodes(baseline.report)));
  assert.deepEqual(baseline.report.scopes.architecture.metrics, { views: 1, adrs: 1 });

  // A case-insensitive filesystem cannot host `ARCHITECTURE.md` and `architecture.md` at
  // once, so the distinct-topic assertion only exists where it is observable.
  const probe = tempDir('case-probe');
  fs.writeFileSync(path.join(probe, 'probe'), 'x');
  if (fs.existsSync(path.join(probe, 'PROBE'))) return;

  const root = patch(cleanFixture('lowercase-view'), {
    '.agent/architecture/architecture.md': viewDoc(),
  });
  const { status, report } = runCheck(root, ['--only', 'architecture']);
  assert.equal(status, 1, 'an unlinked lowercase `architecture.md` topic is a real view');
  assert.ok(
    issuesOf(report, 'architecture').some(
      (entry) => entry.code === 'arch-orphan-view' && entry.file === '.agent/architecture/architecture.md',
    ),
    JSON.stringify(issueCodes(report)),
  );
});

/* ----------------------- blocker: T6 recognizer precision on the node argv */

test('memory_self_check requires the script as node\'s script argument, not a flag', () => {
  const lessonWrite = { write: '.agent/lessons/LESSONS.md' };
  const check = (calls) => evaluateKnowledgeInvariant({ kind: 'memory_self_check' }, selfCheckCtx(calls));

  const positives = [
    'node skills/task-workflow/scripts/knowledge-check.mjs',
    'node skills/task-workflow/scripts/knowledge-check.mjs --root . --json',
    'node skills/task-workflow/scripts/knowledge-check.mjs --root ./ --json',
  ];
  for (const command of positives) {
    const result = check([lessonWrite, { bash: command }]);
    assert.equal(result.passed, true, `\`${command}\` runs the CLI: ${result.evidence}`);
  }

  const negatives = [
    // `node --check` only parses the file - it never checks the store.
    'node --check skills/task-workflow/scripts/knowledge-check.mjs',
    'node -e "require(\'./skills/task-workflow/scripts/knowledge-check.mjs\')"',
    'node --experimental-vm-modules skills/task-workflow/scripts/knowledge-check.mjs --json',
    // Store redirection proves nothing about the real `.agent/` stores.
    'node skills/task-workflow/scripts/knowledge-check.mjs --root /other',
    'node skills/task-workflow/scripts/knowledge-check.mjs --root=/other --json',
    'node skills/task-workflow/scripts/knowledge-check.mjs --tasks-dir /other',
    'node skills/task-workflow/scripts/knowledge-check.mjs --tasks-dir=docs/tasks --json',
    'node skills/task-workflow/scripts/knowledge-check.mjs --lessons-dir docs/lessons',
  ];
  for (const command of negatives) {
    const result = check([lessonWrite, { bash: command }]);
    assert.equal(result.passed, false, `\`${command}\` must not satisfy the self-check`);
  }
});

/* --------------------------- improvement: missing value before an unknown flag */

test('a value-taking flag followed by another flag is a usage error', () => {
  const root = cleanFixture('cli-flag-as-value');

  for (const args of [
    ['--root', root, '--arch-dir', '--bogus'],
    ['--root', root, '--lessons-dir', '--json'],
    ['--root', root, '--base', '-x'],
    ['--root', root, '--only', '-h'],
  ]) {
    const result = runNode(CLI, args);
    assert.equal(result.status, 2, `\`${args.join(' ')}\` must exit 2, got ${result.status}`);
    assert.match(result.stderr, /missing value for --/, `\`${args.join(' ')}\` gave: ${result.stderr}`);
  }

  // The `--flag=value` form still delivers a hostile value to the safe resolver.
  const injected = runNode(CLI, ['--root', root, '--json', '--base=--output=evil']);
  assert.equal(injected.status, 0, injected.stderr);
  assert.match(injected.stdout, /arch-base-unreadable/);
});

/* ------------------- Round 8 narrow closure regressions (3 targeted fixes) */

test('lessons top-level exempts only exact LESSONS.md, not other store index names', () => {
  const root = patch(cleanFixture('lessons-other-index-name'), {
    '.agent/lessons/ARCHITECTURE.md': '# stray file\n',
    '.agent/lessons/MEMORY.md': '# stray memory\n',
  });
  const { status, report } = runCheck(root, ['--only', 'lessons']);
  assert.equal(status, 1, 'stray ARCHITECTURE.md/MEMORY.md inside .agent/lessons must fail');
  const flatFiles = issuesOf(report, 'lessons')
    .filter((entry) => entry.code === 'lessons-flat-case')
    .map((entry) => entry.file)
    .sort();
  assert.deepEqual(flatFiles, ['.agent/lessons/ARCHITECTURE.md', '.agent/lessons/MEMORY.md']);
});

test('runtime git strips GIT_CONFIG_* and GIT_TRACE so caller env cannot redirect or write', () => {
  const root = singleAnchorRepo('git-env-full-strip', 'src/api/');
  gitRun(root, ['init', '-q', '.']);
  gitRun(root, ['add', '-A']);
  gitRun(root, ['commit', '-qm', 'base']);
  writeTree(root, { 'src/api/routes.js': 'module.exports = 2;\n' });
  gitRun(root, ['add', '-A']);
  gitRun(root, ['commit', '-qm', 'touch api']);

  const traceFile = path.join(tempDir('git-trace-guard'), 'git.trace');
  const result = runNode(CLI, ['--root', root, '--json', ...ANCHOR_ARGS, '--base', 'HEAD~1'], {
    env: {
      ...childEnv(),
      GIT_CONFIG_PARAMETERS: "'core.worktree=/nonexistent'",
      GIT_CONFIG_GLOBAL: '/nonexistent/gitconfig',
      GIT_TRACE: traceFile,
    },
  });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.ok(
    codesFor(report, 'docs/architecture/api.md').includes('arch-anchor-drift'),
    JSON.stringify(allIssues(report)),
  );
  assert.equal(fs.existsSync(traceFile), false, 'GIT_TRACE must be stripped so no trace file is written');
});

test('memory_self_check rejects root-absolute /.agent paths and enforces last-value-wins overrides', () => {
  const lessonWrite = { write: '.agent/lessons/LESSONS.md' };
  const check = (calls) => evaluateKnowledgeInvariant({ kind: 'memory_self_check' }, selfCheckCtx(calls));

  for (const command of [
    'node skills/task-workflow/scripts/knowledge-check.mjs --lessons-dir ./.agent/lessons --tasks-dir .agent/tasks',
    'node skills/task-workflow/scripts/knowledge-check.mjs --root=/other --root .',
  ]) {
    const result = check([lessonWrite, { bash: command }]);
    assert.equal(result.passed, true, `\`${command}\` should pass: ${result.evidence}`);
  }

  for (const command of [
    'node skills/task-workflow/scripts/knowledge-check.mjs --lessons-dir /.agent/lessons',
    'node skills/task-workflow/scripts/knowledge-check.mjs --tasks-dir=/.agent/tasks',
    'node skills/task-workflow/scripts/knowledge-check.mjs --lessons-dir .agent/lessons --lessons-dir /other',
    'node skills/task-workflow/scripts/knowledge-check.mjs --lessons-dir=.agent/lessons --lessons-dir /other',
    'node skills/task-workflow/scripts/knowledge-check.mjs --only lessons --only architecture',
    'node skills/task-workflow/scripts/knowledge-check.mjs --root=. --root /other',
  ]) {
    const result = check([lessonWrite, { bash: command }]);
    assert.equal(result.passed, false, `\`${command}\` must fail`);
  }
});
