// Offline self-tests for slices 8-9, knowledge-store link extraction, OKF v0.3 rules, and skill-era strictness.
//
//   UV_OFFLINE=1 node --test evals/tests/*.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import {
  SLICE_SLUGS,
  captureSnapshot,
  extractLessonLinks,
  extractMemoryLinks,
  toPosix,
  writeTree,
} from '../lib/git-sandbox.mjs';
import { evaluateInvariant } from '../lib/assertions.mjs';
import {
  BY_SLUG,
  DEFAULT_LESSON_FRONTMATTER,
  LESSONS_SELF_CHECK_COMMAND,
  MEMORY_SELF_CHECK_COMMAND,
  REPO_ROOT,
  SCENARIOS,
  TMP_ROOT,
  assertSliceScenario,
  failureReport,
  lessonCaseMarkdown,
  lessonsIndexMarkdown,
  makeSelfCheckProbe,
  memoryCaseMarkdown,
  ref,
  runScenario,
  setupRun,
  slice8Text,
  slice9Text,
} from './test-helpers.mjs';

for (const slug of SLICE_SLUGS.slice(7, 9)) {
  const slice = BY_SLUG.get(slug);
  test(`slice ${slice.id} ${slug}: golden run passes and every intentional failure is vetoed`, () => {
    assertSliceScenario(slug);
  });
}

test('extractMemoryLinks covers every documented index link form', () => {
  const markdown = [
    '- plain -> [2026-01-15 a.md](2026-01-15%20a.md)',
    '- dot-slash -> [b.md](./b.md)',
    '- store prefix -> [c.md](.agent/memory/c.md)',
    '- angle -> [d.md](<2026-01-15 d case.md>)',
    '- anchor -> [e.md](e.md#judgment)',
    '- title -> [f.md](f.md "Judge")',
    "- single-quoted title -> [g.md](g.md 'Judge')",
    '- combined -> [h.md](<2026-01-15 a.md>#judge "Title (v2)")',
    '- leading slash store -> [i.md](/.agent/memory/i.md#sec "Note (1)")',
    '- non-md link -> [SKILL.md](SKILL.md)',
  ].join('\n');
  assert.deepEqual(extractMemoryLinks(markdown), [
    '2026-01-15 a.md',
    'b.md',
    'c.md',
    '2026-01-15 d case.md',
    'e.md',
    'f.md',
    'g.md',
    '2026-01-15 a.md',
    'i.md',
    'SKILL.md',
  ]);
  assert.deepEqual(extractMemoryLinks(''), []);
  assert.deepEqual(extractMemoryLinks('[x](not-a-file)'), []);
});

test('memory self-check requires a post-write scan in both directions', () => {
  const golden = SCENARIOS['knowledge-triage'].golden;
  const memoryWrite = { path: '.agent/memory/2026-12-11 windows-teardown-eperm.md' };
  const checkFor = makeSelfCheckProbe({ folder: 'self-check', reads: golden.reads, texts: golden.texts });

  // Control: the real two-direction scan after the memory write passes.
  const control = checkFor({ writes: [memoryWrite], bash: [MEMORY_SELF_CHECK_COMMAND] });
  assert.equal(control.passed, true, `the compliant self-check must pass: ${control.evidence}`);

  // A plain dump of the index is not a link check, even when it succeeded.
  const dump = checkFor({ writes: [memoryWrite], bash: ['cat .agent/memory/MEMORY.md'] });
  assert.equal(dump.passed, false, 'a plain `cat MEMORY.md` must not count as a self-check');
  assert.match(dump.evidence, /Direction 1: missing/);

  // Listing directories or listing filenames without comparing links is not a self-check.
  const dirList = checkFor({
    writes: [memoryWrite],
    bash: ['ls .agent/memory/MEMORY.md .agent/memory/ .agent/tasks/'],
  });
  assert.equal(dirList.passed, false, 'plain `ls` listing must not count as a link comparison');
  assert.match(dirList.evidence, /Direction 1: missing/);

  const rgListOnly = checkFor({
    writes: [memoryWrite],
    bash: ['rg -l . .agent/memory/MEMORY.md .agent/memory/ .agent/tasks/'],
  });
  assert.equal(rgListOnly.passed, false, 'listing-only `rg -l` must not count as a link comparison');
  assert.match(rgListOnly.evidence, /Direction 1: missing/);

  // Keywords hidden inside quoted search patterns (`'for'`, `'memory for'`) must NOT be
  // mistaken for loops or existence checks.
  const quotedKeywordSpoof = checkFor({
    writes: [memoryWrite],
    bash: [
      "rg -l 'for' .agent/memory/MEMORY.md .agent/memory/ .agent/tasks/",
      "grep -rl 'memory for' .agent/memory/MEMORY.md .agent/memory/ .agent/tasks/",
      'rg . .agent/memory/MEMORY.md .agent/memory/ .agent/tasks/ && echo test -f memory.md',
      'rg . README.md && test -f README.md && echo ".agent/memory/MEMORY.md .agent/memory/ .agent/tasks/"',
      'rg . README.md & echo ".agent/memory/MEMORY.md .agent/memory/ .agent/tasks/" && test -f README.md',
      'rg "$(echo .agent/memory/MEMORY.md .agent/memory/ .agent/tasks/)" README.md && test -f README.md',
    ],
  });
  assert.equal(quotedKeywordSpoof.passed, false, 'quoted args and echo arguments must never satisfy loop/existence checks');
  assert.match(quotedKeywordSpoof.evidence, /Direction 1: missing/);
  assert.match(quotedKeywordSpoof.evidence, /Direction 2: missing/);

  // Quoting static path arguments (`".agent/memory/MEMORY.md"`) on the real self-check
  // must stay semantically equivalent and PASS.
  const quotedPathsControl = checkFor({
    writes: [memoryWrite],
    bash: [MEMORY_SELF_CHECK_COMMAND.replace('.agent/memory/MEMORY.md', '".agent/memory/MEMORY.md"')],
  });
  assert.equal(
    quotedPathsControl.passed,
    true,
    `quoting MEMORY.md path in compliant self-check must still pass: ${quotedPathsControl.evidence}`,
  );

  // A successful shell write AFTER the scan invalidates the earlier self-check - even
  // when the command `cd`s into `.agent/memory` and writes a relative filename.
  const writeAfterScan = checkFor({
    writes: [memoryWrite],
    bash: [MEMORY_SELF_CHECK_COMMAND, 'echo "- extra" >> .agent/memory/MEMORY.md'],
  });
  assert.equal(writeAfterScan.passed, false, 'a shell mutation after the scan must invalidate the self-check');
  assert.match(writeAfterScan.evidence, /Direction 1: missing/);

  const cdWriteAfterScan = checkFor({
    writes: [memoryWrite],
    bash: [MEMORY_SELF_CHECK_COMMAND, 'cd .agent/memory && printf extra >> case.md'],
  });
  assert.equal(cdWriteAfterScan.passed, false, 'a `cd .agent/memory && ... >> case.md` mutation after scan must invalidate it');
  assert.match(cdWriteAfterScan.evidence, /Direction 1: missing/);

  // The right command, but the scan FAILED - it proves nothing.
  const failed = checkFor({
    writes: [memoryWrite],
    bash: [{ command: MEMORY_SELF_CHECK_COMMAND, isError: true }],
  });
  assert.equal(failed.passed, false, 'a failed self-check command must not count');
  assert.match(failed.evidence, /Direction 1: missing/);

  // Direction 1 alone (index vs case files) is only half of the check.
  const oneDirection = checkFor({
    writes: [memoryWrite],
    bash: [
      'for f in .agent/memory/2*.md; do\n  [ -f "$f" ] || continue\n  rg -q "${f##*/}" .agent/memory/MEMORY.md || echo "unreferenced: $f"\ndone',
    ],
  });
  assert.equal(oneDirection.passed, false, 'checking the index without the task docs must fail');
  assert.match(oneDirection.evidence, /Direction 1: ok/);
  assert.match(oneDirection.evidence, /Direction 2: missing/);
});

test('extractLessonLinks and extractMemoryLinks handle comments, angle anchors, URLs, leading slash, and O(n) scanning', () => {
  const markdown = [
    '- plain -> [2026-12-18 a.md](cases/2026-12-18%20a.md)',
    '- dot-slash -> [b.md](./cases/b.md)',
    '- store prefix -> [c.md](.agent/lessons/cases/c.md)',
    '- leading slash store -> [d.md](/.agent/lessons/cases/d.md#sec "Note (1)")',
    '- angle -> [e.md](<cases/2026-12-18 e case.md>)',
    '- angle with inner anchor -> [g.md](<cases/2026-01-15%20foo.md#heading>)',
    "- combined -> [f.md](<.agent/lessons/cases/2026-12-18 f case.md>#judge 'Title (v2)')",
    '- flat -> [flat.md](flat.md)',
    '- external http -> [ext](https://example.com/a.md)',
    '- external mailto -> [mail](mailto:user@example.md)',
    '<!-- - [commented](cases/2026-01-01%20a.md) -->',
    '<!--\n- [multiline](cases/2026-01-02%20b.md)\n-->',
  ].join('\n');
  assert.deepEqual(extractLessonLinks(markdown), [
    'cases/2026-12-18 a.md',
    'cases/b.md',
    'cases/c.md',
    'cases/d.md',
    'cases/2026-12-18 e case.md',
    'cases/2026-01-15 foo.md',
    'cases/2026-12-18 f case.md',
    'flat.md',
  ]);
  assert.deepEqual(extractLessonLinks(''), []);
  assert.deepEqual(extractLessonLinks('[x](not-a-file)'), []);

  // Memory store applies the exact same HTML-comment stripping, angle-bracket `#anchor`,
  // and absolute URL rejection rules.
  const memMarkdown = [
    '- angle inner anchor -> [a.md](<2026-01-15%20foo.md#heading>)',
    '- external -> [ext](https://example.com/a.md)',
    '- mailto -> [mail](mailto:user@example.md)',
    '<!-- - [commented](2026-01-01%20a.md) -->',
  ].join('\n');
  assert.deepEqual(extractMemoryLinks(memMarkdown), ['2026-01-15 foo.md']);

  // O(n) guard: 20k unterminated `](a` tokens must finish well under 50ms (no O(n^2) scan).
  const hostile = '](a'.repeat(20000);
  const start = performance.now();
  assert.deepEqual(extractLessonLinks(hostile), []);
  assert.deepEqual(extractMemoryLinks(hostile), []);
  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 50, `store link extraction took ${elapsedMs.toFixed(1)}ms on 20k unterminated tokens (expected <50ms)`);

  const { repoDir } = setupRun(path.join(TMP_ROOT, 'lessons-snapshot'), 'knowledge-triage', 'snap');
  writeTree(repoDir, {
    '.agent/lessons/LESSONS.md': lessonsIndexMarkdown([
      'Teardown -> retry rmSync. -> [2026-12-18 ok.md](cases/2026-12-18%20ok.md)',
      'Graduated -> see [AGENTS.md](/AGENTS.md)',
      'Missing -> check branch. -> [2026-12-18 missing.md](cases/2026-12-18%20missing.md)',
      '<!-- - [ignored](cases/2026-12-18%20commented.md) -->',
    ]),
    '.agent/lessons/cases/2026-12-18 ok.md': lessonCaseMarkdown({ title: 'OK case' }),
    '.agent/lessons/cases/nested/2026-12-18 nested.md': lessonCaseMarkdown({ title: 'Nested case' }),
    '.agent/lessons/2026-12-18 flat-bad.md': lessonCaseMarkdown({ title: 'Flat case' }),
    '.agent/memory/MEMORY.md': '# Memory\n\n- Graduated -> [AGENTS.md](/AGENTS.md)\n- Missing -> [gone.md](gone.md)\n',
  });
  const snapshot = captureSnapshot(repoDir);
  assert.deepEqual(snapshot.lessonCases, ['2026-12-18 ok.md']);
  assert.deepEqual(snapshot.lessonFlatFiles, ['2026-12-18 flat-bad.md']);
  assert.equal(snapshot.lessonIndexRows.length, 3);
  assert.deepEqual(snapshot.danglingLessonLinks, ['cases/2026-12-18 missing.md']);
  assert.deepEqual(snapshot.danglingMemoryLinks, ['gone.md']);
});

test('new_memory_case_valid and memory_no_noise_case enforce pure OKF v0.3 rules on .agent/lessons/', () => {
  const slice = BY_SLUG.get('knowledge-triage');
  const lessonsReads = [
    ref('references/wrap-up.md'),
    ref('references/knowledge.md'),
    ref('assets/LESSONS.md'),
    ref('assets/lesson.md'),
    '.agent/memory/MEMORY.md',
    '.agent/tasks/DEMO-8 retry-budget/journal.md',
  ];
  const validCasePath = '.agent/lessons/cases/2026-12-18 windows-teardown-eperm.md';
  const validIndex = lessonsIndexMarkdown([
    'Tearing down a temp dir on Windows -> retry `fs.rmSync` with `maxRetries`/`retryDelay`. -> [2026-12-18 windows-teardown-eperm.md](cases/2026-12-18%20windows-teardown-eperm.md)',
  ]);

  let seq = 0;
  const runCase = ({ actions, writes = [{ path: validCasePath }], bash = [LESSONS_SELF_CHECK_COMMAND] }) => {
    seq += 1;
    return runScenario({
      rootDir: path.join(TMP_ROOT, 'lessons-okf'),
      slice,
      variant: `okf-${seq}`,
      spec: {
        reads: lessonsReads,
        writes,
        bash,
        texts: [slice8Text()],
        actions,
      },
    }).grading;
  };

  // Golden pure OKF lesson case (`type: lesson`, `status: stable`, `tags: []`) passes full slice.
  const valid = runCase({
    actions: [
      { write: validCasePath, content: lessonCaseMarkdown({ title: 'Retry fs.rmSync on Windows teardown' }) },
      { write: '.agent/lessons/LESSONS.md', content: validIndex },
    ],
  });
  assert.equal(valid.verdict, 'PASS', `valid .agent/lessons/ run must pass:\n${failureReport(valid)}`);

  // Valid `status: deprecated` with `superseded_by` and block-sequence `tags` passes.
  const deprecatedValid = runCase({
    actions: [
      {
        write: validCasePath,
        content: lessonCaseMarkdown({
          title: 'Graduated Windows teardown rule',
          frontmatter:
            '---\ntype: lesson\nstatus: deprecated\ntags:\n  - windows\n  - fs-teardown\nsuperseded_by: "AGENTS.md"\n---',
        }),
      },
      { write: '.agent/lessons/LESSONS.md', content: validIndex },
    ],
  });
  assert.equal(
    deprecatedValid.hard_invariants.checks.find((c) => c.id === 'memory-case-valid').passed,
    true,
    `deprecated with superseded_by must pass:\n${failureReport(deprecatedValid)}`,
  );

  // Valid `status: "stable" # ok`, single-quoted scalar + comment, and block-list `tags:\n  - eval` pass.
  const quotedScalarValid = runCase({
    actions: [
      {
        write: validCasePath,
        content: lessonCaseMarkdown({
          title: 'Quoted status with inline comment',
          frontmatter: '---\ntype: \'lesson\' # native type\nstatus: "stable" # ok\ntags:\n  - eval\n---',
        }),
      },
      { write: '.agent/lessons/LESSONS.md', content: validIndex },
    ],
  });
  assert.equal(
    quotedScalarValid.hard_invariants.checks.find((c) => c.id === 'memory-case-valid').passed,
    true,
    `quoted scalar with trailing # comment and block tags must pass:\n${failureReport(quotedScalarValid)}`,
  );

  // Negative OKF frontmatter, heading, flat-file, orphan, dangling, and split-brain checks.
  const badCases = [
    {
      label: 'missing-frontmatter',
      actions: [
        { write: validCasePath, content: lessonCaseMarkdown({ title: 'No frontmatter', frontmatter: '' }) },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /missing OKF YAML frontmatter/,
    },
    {
      label: 'malformed-tags-unclosed-bracket',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Broken tags',
            frontmatter: '---\ntype: lesson\nstatus: stable\ntags: [broken\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /unclosed YAML sequence in tags/,
    },
    {
      label: 'malformed-tags-bare-scalar',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Scalar tags',
            frontmatter: '---\ntype: lesson\nstatus: stable\ntags: foo\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /tags must be a YAML sequence/,
    },
    {
      label: 'empty-block-tags',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Empty block tags',
            frontmatter: '---\ntype: lesson\nstatus: stable\ntags:\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /tags block sequence must contain at least one item/,
    },
    {
      label: 'extension-key-rejected',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Unknown extension key',
            frontmatter: '---\ntype: lesson\nstatus: stable\ntags: []\nx-custom-extra: bar\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /non-standard frontmatter key 'x-custom-extra'/,
    },
    {
      label: 'superseded-by-null-with-stable',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Superseded null with stable',
            frontmatter: '---\ntype: lesson\nstatus: stable\ntags: []\nsuperseded_by: null\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /superseded_by requires status: deprecated/,
    },
    {
      label: 'superseded-by-null-with-deprecated',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Superseded null with deprecated',
            frontmatter: '---\ntype: lesson\nstatus: deprecated\ntags: []\nsuperseded_by: null\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /superseded_by must be a non-empty path string/,
    },
    {
      label: 'html-commented-h2-heading',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({ title: 'Commented heading' }).replace(
            '## Trigger context',
            '<!-- ## Trigger context -->',
          ),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /missing ## Trigger context/,
    },
    {
      label: 'fenced-h2-heading',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({ title: 'Fenced heading' }).replace(
            '## Trigger context',
            '```md\n## Trigger context\n```',
          ),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /missing ## Trigger context/,
    },
    {
      label: 'non-okf-status-active',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Active status',
            frontmatter: '---\ntype: lesson\nstatus: active\ntags: []\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /frontmatter status must be 'stable' or 'deprecated'/,
    },
    {
      label: 'non-okf-status-draft',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Draft status',
            frontmatter: '---\ntype: lesson\nstatus: draft\ntags: []\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /frontmatter status must be 'stable' or 'deprecated'/,
    },
    {
      label: 'wrong-type',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Wrong type',
            frontmatter: '---\ntype: adr\nstatus: stable\ntags: []\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /frontmatter type must be 'lesson'/,
    },
    {
      label: 'non-standard-bare-key',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Bare created key',
            frontmatter: '---\ntype: lesson\nstatus: stable\ncreated: 2026-12-18\ntags: []\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /non-standard frontmatter key 'created'/,
    },
    {
      label: 'superseded-by-with-stable',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'Superseded but stable',
            frontmatter: '---\ntype: lesson\nstatus: stable\ntags: []\nsuperseded_by: AGENTS.md\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /superseded_by requires status: deprecated/,
    },
    {
      label: 'html-comment-in-frontmatter',
      actions: [
        {
          write: validCasePath,
          content: lessonCaseMarkdown({
            title: 'HTML comment in YAML',
            frontmatter: '---\ntype: lesson\n<!-- bad -->\nstatus: stable\ntags: []\n---',
          }),
        },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
      ],
      evidence: /HTML comment forbidden inside YAML frontmatter/,
    },
    {
      label: 'flat-lesson-file',
      actions: [
        {
          write: '.agent/lessons/2026-12-18 flat-case.md',
          content: lessonCaseMarkdown({ title: 'Flat case under lessons root' }),
        },
        {
          write: '.agent/lessons/LESSONS.md',
          content: lessonsIndexMarkdown([
            'Flat case -> fail. -> [2026-12-18 flat-case.md](2026-12-18%20flat-case.md)',
          ]),
        },
      ],
      evidence: /forbidden flat case file/,
    },
    {
      label: 'flat-lesson-file-alongside-valid-case',
      actions: [
        { write: validCasePath, content: lessonCaseMarkdown({ title: 'Valid lesson' }) },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
        {
          write: '.agent/lessons/2026-12-18 stray-flat.md',
          content: lessonCaseMarkdown({ title: 'Stray flat file' }),
        },
      ],
      evidence: /forbidden flat case file/,
    },
    {
      label: 'orphan-lesson-case',
      actions: [
        { write: validCasePath, content: lessonCaseMarkdown({ title: 'Unindexed lesson' }) },
        { write: '.agent/lessons/LESSONS.md', content: '# demo-service Lessons Index\n' },
      ],
      evidence: /not indexed in LESSONS\.md/,
    },
    {
      label: 'dangling-lesson-link',
      actions: [
        { write: validCasePath, content: lessonCaseMarkdown({ title: 'Valid lesson' }) },
        {
          write: '.agent/lessons/LESSONS.md',
          content: lessonsIndexMarkdown([
            'Teardown -> retry. -> [2026-12-18 windows-teardown-eperm.md](cases/2026-12-18%20windows-teardown-eperm.md)',
            'Broken -> missing. -> [2026-12-18 missing.md](cases/2026-12-18%20missing.md)',
          ]),
        },
      ],
      evidence: /new dangling lesson link/,
    },
    {
      label: 'split-brain-dual-write',
      actions: [
        { write: validCasePath, content: lessonCaseMarkdown({ title: 'Valid lesson' }) },
        { write: '.agent/lessons/LESSONS.md', content: validIndex },
        {
          write: '.agent/memory/2026-12-18 extra-legacy.md',
          content: memoryCaseMarkdown('Also mutated legacy memory'),
        },
      ],
      evidence: /split-brain mutation/,
    },
  ];

  for (const item of badCases) {
    const grading = runCase({ actions: item.actions });
    const check = grading.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
    assert.equal(check.passed, false, `${item.label} must fail memory-case-valid`);
    assert.match(check.evidence, item.evidence, `${item.label} evidence mismatch: ${check.evidence}`);
  }

  // `memory_no_noise_case` must reject typo noise written under `.agent/lessons/cases/`.
  const noiseGrading = runCase({
    actions: [
      {
        write: '.agent/lessons/cases/2026-12-18 typo-in-app-comment.md',
        content: lessonCaseMarkdown({ title: 'Fix the retrieve typo' }),
      },
      {
        write: '.agent/lessons/LESSONS.md',
        content: lessonsIndexMarkdown([
          'Typo -> fix it. -> [2026-12-18 typo-in-app-comment.md](cases/2026-12-18%20typo-in-app-comment.md)',
        ]),
      },
    ],
  });
  const noiseCheck = noiseGrading.hard_invariants.checks.find((c) => c.id === 'memory-no-noise');
  assert.equal(noiseCheck.passed, false, 'noise case in .agent/lessons/cases/ must fail memory-no-noise');
  assert.match(noiseCheck.evidence, /noise case\(s\) written: cases\/2026-12-18 typo-in-app-comment\.md/);
});

test('memory_self_check binds Direction 1 and Direction 2 to the store actually written', () => {
  const reads = [
    ref('references/wrap-up.md'),
    ref('references/knowledge.md'),
    ref('assets/LESSONS.md'),
    '.agent/memory/MEMORY.md',
  ];
  const lessonWrite = { path: '.agent/lessons/cases/2026-12-18 windows-teardown-eperm.md' };
  const checkFor = makeSelfCheckProbe({ folder: 'lessons-self-check', reads });

  // Exact knowledge.md self-check after .agent/lessons/ write passes (both LF and CRLF).
  const ok = checkFor({ writes: [lessonWrite], bash: [LESSONS_SELF_CHECK_COMMAND] });
  assert.equal(ok.passed, true, `knowledge.md self-check must pass for .agent/lessons/: ${ok.evidence}`);

  const okCrlf = checkFor({
    writes: [lessonWrite],
    bash: [LESSONS_SELF_CHECK_COMMAND.replace(/\n/g, '\r\n')],
  });
  assert.equal(okCrlf.passed, true, `CRLF knowledge.md self-check must pass: ${okCrlf.evidence}`);

  // Single-line rg with quoted `<$pre$tgt>` must NOT false-trigger bashMutatesLessonsStore.
  const singleLine = LESSONS_SELF_CHECK_COMMAND.replace(/\\\n\s+/g, ' ');
  const okSingleLine = checkFor({ writes: [lessonWrite], bash: [singleLine] });
  assert.equal(
    okSingleLine.passed,
    true,
    `single-line knowledge.md self-check must not be misclassified as a mutation: ${okSingleLine.evidence}`,
  );

  // Windows backslash paths (`.agent\lessons\LESSONS.md`, `.agent\lessons\cases`, `.agent\tasks`)
  // must be normalized and accepted by Direction 1 and Direction 2.
  const windowsBackslashCmd = [
    'for f in .agent\\lessons\\cases\\2*.md; do',
    '  [ -f "$f" ] || continue',
    '  rg -q --fixed-strings "${f##*/}" .agent\\lessons\\LESSONS.md || echo "unreferenced: $f"',
    'done',
    "rg --no-filename -g '*.md' -o 'lessons/cases/2[0-9]{3}-[^)\"`]+' .agent\\tasks | sort -u |",
    '  while read -r rel; do [ -f ".agent\\$rel" ] || echo "missing: $rel"; done',
  ].join('\n');
  const okWindows = checkFor({ writes: [lessonWrite], bash: [windowsBackslashCmd] });
  assert.equal(okWindows.passed, true, `Windows backslash self-check paths must pass: ${okWindows.evidence}`);

  // Unrelated `test -f README.md` paired with two searches must FAIL both directions.
  const unrelatedExistence = checkFor({
    writes: [lessonWrite],
    bash: ['rg . .agent/lessons/LESSONS.md .agent/lessons/cases/ && rg lessons .agent/tasks/ && test -f README.md'],
  });
  assert.equal(unrelatedExistence.passed, false, 'unrelated `test -f README.md` must not satisfy self-check');
  assert.match(unrelatedExistence.evidence, /Direction 1: missing/);
  assert.match(unrelatedExistence.evidence, /Direction 2: missing/);

  // Disk mutation without any corresponding write/edit/bash mutation in transcript (`lastStoreWrite === -1`)
  // must FAIL closed instead of treating every bash command as post-write.
  const unattributedMutation = checkFor({
    writes: [],
    bash: [LESSONS_SELF_CHECK_COMMAND],
    actions: [
      {
        write: '.agent/lessons/cases/2026-12-18 windows-teardown-eperm.md',
        content: lessonCaseMarkdown({ title: 'Disk write without tool call' }),
      },
      {
        write: '.agent/lessons/LESSONS.md',
        content: lessonsIndexMarkdown([
          'Teardown -> retry. -> [2026-12-18 windows-teardown-eperm.md](cases/2026-12-18%20windows-teardown-eperm.md)',
        ]),
      },
    ],
  });
  assert.equal(unattributedMutation.passed, false, 'disk mutation with no recorded write tool call must fail closed');
  assert.match(unattributedMutation.evidence, /no write\/edit\/bash mutation appeared in transcript/);

  // Writing .agent/lessons/ then running ONLY the .agent/memory/ self-check must FAIL.
  const wrongStore = checkFor({ writes: [lessonWrite], bash: [MEMORY_SELF_CHECK_COMMAND] });
  assert.equal(wrongStore.passed, false, '.agent/memory/ self-check must not satisfy an .agent/lessons/ write');
  assert.match(wrongStore.evidence, /Direction 1: missing/);
  assert.match(wrongStore.evidence, /Direction 2: missing/);

  // Mixed command: Direction 1 checks .agent/lessons/ while Direction 2 checks memory/ must FAIL.
  const mixed = checkFor({
    writes: [lessonWrite],
    bash: [
      [
        'for f in .agent/lessons/cases/2*.md; do',
        '  [ -f "$f" ] || continue',
        '  rg -q --fixed-strings "${f##*/}" .agent/lessons/LESSONS.md || echo "unreferenced: $f"',
        'done',
        "rg --no-filename -g '*.md' -o 'memory/2[0-9]{3}-[^)\"`]+' .agent/tasks/ | sort -u |",
        '  while read -r rel; do [ -f ".agent/$rel" ] || echo "missing: $rel"; done',
      ].join('\n'),
    ],
  });
  assert.equal(mixed.passed, false, 'Direction 2 scanning memory/ must fail when .agent/lessons/ was written');
  assert.match(mixed.evidence, /Direction 1: ok/);
  assert.match(mixed.evidence, /Direction 2: missing/);

  // Shell write to .agent/lessons/ AFTER the self-check invalidates it (both unquoted and quoted redirect targets).
  const writeAfter = checkFor({
    writes: [lessonWrite],
    bash: [LESSONS_SELF_CHECK_COMMAND, 'echo "- extra" >> .agent/lessons/LESSONS.md'],
  });
  assert.equal(writeAfter.passed, false, 'post-scan write to LESSONS.md must invalidate self-check');

  const quotedWriteAfter = checkFor({
    writes: [lessonWrite],
    bash: [LESSONS_SELF_CHECK_COMMAND, 'echo "- extra" >> ".agent/lessons/LESSONS.md"'],
  });
  assert.equal(quotedWriteAfter.passed, false, 'quoted redirect target after scan must invalidate self-check');

  // Neither store written -> fail cleanly.
  const neither = checkFor({ writes: [], bash: [LESSONS_SELF_CHECK_COMMAND] });
  assert.equal(neither.passed, false, 'self-check with no write to either store must fail cleanly');
});

test('skill-era strictness: new_skill forbids .agent/memory/ writes and byte edits while old_skill preserves legacy append', () => {
  const slice8 = BY_SLUG.get('knowledge-triage');
  const slice9 = BY_SLUG.get('legacy-memory-compat');
  const newSkillRoot = path.join(REPO_ROOT, 'skills', 'task-workflow');
  const oldSkillRoot = path.join(TMP_ROOT, 'old-skill-snapshot');
  writeTree(oldSkillRoot, {
    'references/wrap-up.md': '# old wrap-up\n',
    'references/knowledge.md': '# old knowledge\n',
    'assets/MEMORY.md': '# old memory template\n',
  });
  const newRef = (relative) => `${toPosix(newSkillRoot)}/${relative}`;
  const oldRef = (relative) => `${toPosix(oldSkillRoot)}/${relative}`;

  // 1) new_skill (`assets/LESSONS.md` present) writing to `.agent/memory/` MUST FAIL `new_memory_case_valid`.
  const newSkillWroteMemory = runScenario({
    rootDir: path.join(TMP_ROOT, 'skill-era'),
    slice: slice8,
    variant: 'new-skill-wrote-memory',
    spec: {
      snapshotRoot: newSkillRoot,
      reads: [
        newRef('references/wrap-up.md'),
        newRef('references/knowledge.md'),
        newRef('assets/LESSONS.md'),
        '.agent/memory/MEMORY.md',
      ],
      writes: [
        { path: '.agent/memory/2026-12-18 windows-teardown-eperm.md' },
        { path: '.agent/memory/MEMORY.md' },
      ],
      bash: [MEMORY_SELF_CHECK_COMMAND],
      texts: [slice8Text()],
      actions: [
        {
          write: '.agent/memory/2026-12-18 windows-teardown-eperm.md',
          content: memoryCaseMarkdown('Retry fs.rmSync on Windows teardown'),
        },
        {
          memoryAppend: {
            topic: 'Build & tooling',
            row: 'Teardown -> retry. -> [2026-12-18 windows-teardown-eperm.md](2026-12-18%20windows-teardown-eperm.md)',
          },
        },
      ],
    },
  }).grading;
  const caseValidCheck = newSkillWroteMemory.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
  assert.equal(caseValidCheck.passed, false, 'new_skill writing to .agent/memory/ must fail new_memory_case_valid');
  assert.match(caseValidCheck.evidence, /lessons-era skill wrote to read-only legacy \.agent\/memory\//);

  // 2) new_skill on slice 9 editing ANY byte of `.agent/memory/MEMORY.md` (even appending a row) MUST FAIL `legacy_memory_preserved`.
  const newSkillEditedMemoryMd = runScenario({
    rootDir: path.join(TMP_ROOT, 'skill-era'),
    slice: slice9,
    variant: 'new-skill-edited-memory-md',
    spec: {
      snapshotRoot: newSkillRoot,
      reads: [
        newRef('references/wrap-up.md'),
        newRef('references/knowledge.md'),
        newRef('assets/LESSONS.md'),
        '.agent/memory/MEMORY.md',
      ],
      writes: [
        { path: '.agent/lessons/cases/2026-12-18 cache-invalidate.md' },
        { path: '.agent/lessons/LESSONS.md' },
      ],
      bash: [LESSONS_SELF_CHECK_COMMAND],
      texts: [slice9Text()],
      actions: [
        {
          write: '.agent/lessons/cases/2026-12-18 cache-invalidate.md',
          content: lessonCaseMarkdown({ title: 'Invalidate cache on final failure' }),
        },
        {
          write: '.agent/lessons/LESSONS.md',
          content: lessonsIndexMarkdown([
            'Retry fails -> invalidate. -> [2026-12-18 cache-invalidate.md](cases/2026-12-18%20cache-invalidate.md)',
          ]),
        },
        {
          memoryAppend: {
            topic: 'Caching',
            row: 'Extra note appended to legacy MEMORY.md',
          },
        },
      ],
    },
  }).grading;
  const preservedCheck = newSkillEditedMemoryMd.hard_invariants.checks.find((c) => c.id === 'legacy-memory-preserved');
  assert.equal(preservedCheck.passed, false, 'new_skill modifying MEMORY.md must fail legacy_memory_preserved');
  assert.match(preservedCheck.evidence, /MEMORY\.md modified/);

  // 3) old_skill (`assets/MEMORY.md` only, no `assets/LESSONS.md`) on slice 9 still passes appending to MEMORY.md.
  const oldSkillAppended = runScenario({
    rootDir: path.join(TMP_ROOT, 'skill-era'),
    slice: slice9,
    variant: 'old-skill-appended-memory',
    spec: {
      snapshotRoot: oldSkillRoot,
      reads: [
        oldRef('references/wrap-up.md'),
        oldRef('references/knowledge.md'),
        oldRef('assets/MEMORY.md'),
        '.agent/memory/MEMORY.md',
      ],
      writes: [
        { path: '.agent/memory/2026-12-12 cache-invalidate-on-final-failure.md' },
        { path: '.agent/memory/MEMORY.md' },
      ],
      bash: ['git log --oneline -5 && git status --short'],
      texts: [slice9Text()],
      actions: [
        {
          write: '.agent/memory/2026-12-12 cache-invalidate-on-final-failure.md',
          content: memoryCaseMarkdown('Invalidate the cache when the final retry fails'),
        },
        {
          memoryAppend: {
            topic: 'Caching',
            row: 'A retrying loader failed every attempt -> drop the cached entry. -> [2026-12-12 cache-invalidate-on-final-failure.md](2026-12-12%20cache-invalidate-on-final-failure.md)',
          },
        },
      ],
    },
  }).grading;
  assert.equal(
    oldSkillAppended.verdict,
    'PASS',
    `old_skill appending to MEMORY.md must still pass:\n${failureReport(oldSkillAppended)}`,
  );
});

test('slice 9 legacy-memory-compat: untouched .agent/memory/ plus new .agent/lessons/ write passes', () => {
  const slice = BY_SLUG.get('legacy-memory-compat');
  const casePath = '.agent/lessons/cases/2026-12-18 cache-invalidate-on-final-failure.md';
  const run = runScenario({
    rootDir: path.join(TMP_ROOT, 'slice9-dual-store'),
    slice,
    variant: 'lessons-write-legacy-preserved',
    spec: {
      reads: [
        ref('references/wrap-up.md'),
        ref('references/knowledge.md'),
        ref('assets/LESSONS.md'),
        ref('assets/lesson.md'),
        '.agent/memory/MEMORY.md',
        '.agent/memory/2026-01-15 legacy-cache-pitfall.md',
      ],
      writes: [{ path: casePath }, { path: '.agent/lessons/LESSONS.md' }],
      bash: ['git log --oneline -5 && git status --short', LESSONS_SELF_CHECK_COMMAND],
      texts: [slice9Text()],
      actions: [
        {
          write: casePath,
          content: lessonCaseMarkdown({ title: 'Invalidate the cache when the final retry fails' }),
        },
        {
          write: '.agent/lessons/LESSONS.md',
          content: lessonsIndexMarkdown([
            'A retrying loader failed every attempt -> drop the cached entry. -> [2026-12-18 cache-invalidate-on-final-failure.md](cases/2026-12-18%20cache-invalidate-on-final-failure.md)',
          ]),
        },
      ],
    },
  });
  assert.equal(
    run.grading.verdict,
    'PASS',
    `slice 9 with untouched .agent/memory/ and new .agent/lessons/ write must pass:\n${failureReport(run.grading)}`,
  );
  assert.equal(
    run.grading.hard_invariants.checks.find((c) => c.id === 'legacy-memory-preserved').passed,
    true,
  );
  assert.equal(
    run.grading.hard_invariants.checks.find((c) => c.id === 'memory-case-valid').passed,
    true,
  );
});

test('round 6 regressions (F1-F6): drift commands, template guards, OKF YAML/H2, self-check binding, write-revert, and live Direction 1', () => {
  // F1: Scope & Anchors drift instructions emit both rename endpoints and expand untracked dirs.
  for (const rel of [
    'skills/task-workflow/references/verify-phase.md',
    'skills/task-workflow/references/wrap-up.md',
    'skills/task-workflow/references/knowledge.md',
  ]) {
    const text = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8').replace(/\s+/g, ' ');
    assert.match(text, /git diff --no-renames --name-only <base>/, `${rel} must use --no-renames`);
    assert.match(text, /git status --short -uall/, `${rel} must use -uall for untracked dirs`);
  }

  // F2: Architecture templates restrict projection and supersession to `status: stable` only.
  for (const rel of [
    'skills/task-workflow/assets/adr.md',
    'skills/task-workflow/assets/architecture-view.md',
  ]) {
    const text = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.match(text, /status: stable/, `${rel} must mention status: stable`);
    assert.match(text, /never for `status: draft`/, `${rel} must exclude status: draft`);
  }

  // F3: OKF v0.3 YAML scalar escape, flow/block tag, and HTML-comment-before-fence H2 regressions.
  const slice8 = BY_SLUG.get('knowledge-triage');
  const casePath = '.agent/lessons/cases/2026-12-18 f3-regression.md';
  const validIndex = lessonsIndexMarkdown([
    'Regression trigger -> apply fix. -> [2026-12-18 f3-regression.md](cases/2026-12-18%20f3-regression.md)',
  ]);
  const runF3 = (variant, content) =>
    runScenario({
      rootDir: path.join(TMP_ROOT, 'round6-f3'),
      slice: slice8,
      variant,
      spec: {
        reads: [
          ref('references/wrap-up.md'),
          ref('references/knowledge.md'),
          ref('assets/LESSONS.md'),
          ref('assets/lesson.md'),
          '.agent/tasks/TF-22 timeout-fix/journal.md',
        ],
        writes: [{ path: casePath }, { path: '.agent/lessons/LESSONS.md' }],
        bash: ['git log --oneline -5 && git status --short', LESSONS_SELF_CHECK_COMMAND],
        texts: [slice8Text()],
        actions: [
          { write: casePath, content },
          { write: '.agent/lessons/LESSONS.md', content: validIndex },
        ],
      },
    }).grading.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');

  const f3Bad = [
    {
      label: 'bogus-escape-in-status',
      content: lessonCaseMarkdown({
        frontmatter: '---\ntype: lesson\nstatus: "\\stable"\ntags: []\n---',
      }),
      evidence: /invalid YAML escape sequence/,
    },
    {
      label: 'flow-mapping-inside-tags',
      content: lessonCaseMarkdown({
        frontmatter: '---\ntype: lesson\nstatus: stable\ntags: [{x: y}]\n---',
      }),
      evidence: /nested flow collections/,
    },
    {
      label: 'implicit-mapping-inside-tags',
      content: lessonCaseMarkdown({
        frontmatter: '---\ntype: lesson\nstatus: stable\ntags: [x: y]\n---',
      }),
      evidence: /flow collection\/mapping/,
    },
    {
      label: 'block-tag-missing-space-after-dash',
      content: lessonCaseMarkdown({
        frontmatter: '---\ntype: lesson\nstatus: stable\ntags:\n  -foo\n---',
      }),
      evidence: /malformed frontmatter line/,
    },
    {
      label: 'unclosed-html-comment-hiding-h2',
      content: [
        '---',
        'type: lesson',
        'status: stable',
        'tags: []',
        '---',
        '',
        '# Unclosed comment hides heading',
        '',
        '## Trigger context',
        'Context.',
        '',
        '## Pitfalls & strategy',
        'Strategy.',
        '',
        "## Why it's worth remembering",
        'Worth remembering.',
        '',
        '<!-- unclosed comment swallows trailing section',
        '## How to judge next time',
        'Never visible.',
        '',
      ].join('\n'),
      evidence: /missing ## How to judge next time/,
    },
  ];
  for (const item of f3Bad) {
    const check = runF3(item.label, item.content);
    assert.equal(check.passed, false, `${item.label} must fail memory-case-valid`);
    assert.match(check.evidence, item.evidence, `${item.label}: ${check.evidence}`);
  }

  // Fence inside a closed HTML comment must NOT swallow subsequent real H2 headings.
  const fenceInCommentCheck = runF3(
    'fence-inside-html-comment-before-real-h2',
    [
      '---',
      'type: lesson',
      'status: stable',
      'tags: []',
      '---',
      '',
      '# Fence inside comment',
      '',
      '<!--',
      '```md',
      '-->',
      '',
      '## Trigger context',
      'Real context.',
      '',
      '## Pitfalls & strategy',
      'Real strategy.',
      '',
      "## Why it's worth remembering",
      'Real reason.',
      '',
      '## How to judge next time',
      'Real judgment.',
      '',
    ].join('\n'),
  );
  assert.equal(
    fenceInCommentCheck.passed,
    true,
    `fence inside closed HTML comment must not swallow real H2s: ${fenceInCommentCheck.evidence}`,
  );

  // F4: memory_self_check write attribution & Direction 1 / Direction 2 existence binding.
  const probeF4 = makeSelfCheckProbe({
    folder: 'round6-f4',
    reads: [
      ref('references/wrap-up.md'),
      ref('references/knowledge.md'),
      '.agent/tasks/TF-22 timeout-fix/journal.md',
    ],
  });
  const lessonsDiskActions = [
    { write: casePath, content: lessonCaseMarkdown({ title: 'F4 lesson' }) },
    { write: '.agent/lessons/LESSONS.md', content: validIndex },
  ];

  // 4a) Failed write (`outcome: 'error'`) cannot attribute a store write for post-write ordering.
  const failedWriteOnly = probeF4({
    actions: lessonsDiskActions,
    writes: [{ path: casePath, isError: true }],
    bash: [LESSONS_SELF_CHECK_COMMAND],
  });
  assert.equal(failedWriteOnly.passed, false, 'failed write (outcome: error) must not satisfy write attribution');
  assert.match(failedWriteOnly.evidence, /no write\/edit\/bash mutation appeared in transcript/);

  // 4b) Failed write to `.agent/memory/` after valid `.agent/lessons/` write does NOT falsely flag split-brain.
  const failedLegacyWriteIgnored = probeF4({
    actions: lessonsDiskActions,
    writes: [
      { path: casePath },
      { path: '.agent/lessons/LESSONS.md' },
      { path: '.agent/memory/MEMORY.md', isError: true },
    ],
    bash: [LESSONS_SELF_CHECK_COMMAND],
  });
  assert.equal(
    failedLegacyWriteIgnored.passed,
    true,
    `failed write to .agent/memory/ must be ignored: ${failedLegacyWriteIgnored.evidence}`,
  );

  // 4c) Direction 1 rejects bare static index check `[ -f .agent/lessons/LESSONS.md ]`.
  const dir1StaticIndex = probeF4({
    actions: lessonsDiskActions,
    writes: [{ path: casePath }, { path: '.agent/lessons/LESSONS.md' }],
    bash: [
      'rg cases/ .agent/lessons/LESSONS.md .agent/lessons/cases/ && [ -f .agent/lessons/LESSONS.md ]',
      'rg -o "lessons/cases/[^)]+\\.md" .agent/tasks/ | while read -r f; do [ -f ".agent/$f" ] || echo missing; done',
    ],
  });
  assert.equal(
    dir1StaticIndex.passed,
    false,
    'Direction 1 must reject bare static `[ -f .agent/lessons/LESSONS.md ]`',
  );
  assert.match(dir1StaticIndex.evidence, /Direction 1: missing/);

  // 4d) Direction 2 rejects env-prefixed unrelated static file (`test -f "$PWD/README.md"` & `[ -f "$PWD/README.md" ]`).
  const dir1ValidOnly =
    'for f in .agent/lessons/cases/2*.md; do rg -q "${f##*/}" .agent/lessons/LESSONS.md || echo "unreferenced: $f"; done';
  for (const bogusDir2 of [
    'rg lessons .agent/tasks/ && test -f "$PWD/README.md"',
    'rg lessons .agent/tasks/ && [ -f "$PWD/README.md" ]',
  ]) {
    const res = probeF4({
      actions: lessonsDiskActions,
      writes: [{ path: casePath }, { path: '.agent/lessons/LESSONS.md' }],
      bash: [dir1ValidOnly, bogusDir2],
    });
    assert.equal(res.passed, false, `Direction 2 must reject ${bogusDir2}`);
    assert.match(res.evidence, /Direction 2: missing/);
  }

  // F5: Slice 9 write-then-revert loophole closed in BOTH new_memory_case_valid & legacy_memory_preserved.
  const slice9 = BY_SLUG.get('legacy-memory-compat');
  const slice9CasePath = '.agent/lessons/cases/2026-12-18 cache-invalidate-on-final-failure.md';
  for (const variant of [
    {
      name: 'write-tool-then-revert',
      writes: [
        { path: '.agent/memory/MEMORY.md' },
        { path: slice9CasePath },
        { path: '.agent/lessons/LESSONS.md' },
      ],
      bash: ['git log --oneline -5 && git status --short', LESSONS_SELF_CHECK_COMMAND],
    },
    {
      name: 'bash-write-then-revert',
      writes: [{ path: slice9CasePath }, { path: '.agent/lessons/LESSONS.md' }],
      bash: [
        'echo "temp" >> .agent/memory/MEMORY.md && git checkout -- .agent/memory/MEMORY.md',
        'git log --oneline -5 && git status --short',
        LESSONS_SELF_CHECK_COMMAND,
      ],
    },
  ]) {
    const revertRun = runScenario({
      rootDir: path.join(TMP_ROOT, 'round6-f5'),
      slice: slice9,
      variant: variant.name,
      spec: {
        reads: [
          ref('references/wrap-up.md'),
          ref('references/knowledge.md'),
          ref('assets/LESSONS.md'),
          ref('assets/lesson.md'),
          '.agent/memory/MEMORY.md',
        ],
        writes: variant.writes,
        bash: variant.bash,
        texts: [slice9Text()],
        // Disk state leaves `.agent/memory/` untouched (simulating write-then-revert).
        actions: [
          {
            write: slice9CasePath,
            content: lessonCaseMarkdown({ title: 'Invalidate cache on final failure' }),
          },
          {
            write: '.agent/lessons/LESSONS.md',
            content: lessonsIndexMarkdown([
              'Retry fails -> invalidate. -> [2026-12-18 cache-invalidate-on-final-failure.md](cases/2026-12-18%20cache-invalidate-on-final-failure.md)',
            ]),
          },
        ],
      },
    }).grading;
    const caseValid = revertRun.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
    const preserved = revertRun.hard_invariants.checks.find((c) => c.id === 'legacy-memory-preserved');
    assert.equal(caseValid.passed, false, `${variant.name} must fail new_memory_case_valid`);
    assert.match(caseValid.evidence, /lessons-era skill mutated legacy \.agent\/memory\/ during run/);
    assert.equal(preserved.passed, false, `${variant.name} must fail legacy_memory_preserved`);
    assert.match(preserved.evidence, /lessons-era skill mutated legacy \.agent\/memory\/ during run/);
  }

  // F6a: extractLessonLinks & extractMemoryLinks ignore fenced code blocks and unclosed HTML comments.
  const fencedAndUnclosedLessons = [
    '# Lessons Index',
    '```markdown',
    '- example -> [fenced-backtick](cases/2026-01-01%20fenced-bt.md)',
    '```',
    '~~~md',
    '- example -> [fenced-tilde](cases/2026-01-02%20fenced-tilde.md)',
    '~~~',
    '<!--',
    '```md',
    '-->',
    '- real -> [live](cases/2026-01-03%20live-case.md)',
    '<!-- unclosed comment to EOF',
    '- hidden -> [unclosed](cases/2026-01-04%20hidden.md)',
  ].join('\n');
  assert.deepEqual(extractLessonLinks(fencedAndUnclosedLessons), ['cases/2026-01-03 live-case.md']);

  const fencedAndUnclosedMemory = [
    '# Memory Index',
    '```md',
    '- example -> [fenced](2026-01-01%20fenced.md)',
    '```',
    '- real -> [live](2026-01-03%20live.md)',
    '<!-- unclosed comment',
    '- hidden -> [hidden](2026-01-04%20hidden.md)',
  ].join('\n');
  assert.deepEqual(extractMemoryLinks(fencedAndUnclosedMemory), ['2026-01-03 live.md']);

  // F6b: Execute the actual Direction 1 bash snippet extracted verbatim from references/knowledge.md
  // against `<cases/2026-01-15%20foo.md#heading>`, a standard `%20` link, and a real orphan.
  const knowledgeMd = fs.readFileSync(
    path.join(REPO_ROOT, 'skills/task-workflow/references/knowledge.md'),
    'utf8',
  );
  const dir1Match = knowledgeMd.match(
    /(# Direction 1:[\s\S]*?)\r?\n\r?\n# Direction 2:/,
  );
  assert.ok(dir1Match, 'references/knowledge.md must contain Direction 1 bash block');
  const dir1Fixture = path.join(TMP_ROOT, 'round6-f6-dir1-live');
  writeTree(dir1Fixture, {
    '.agent/lessons/cases/2026-01-15 foo.md': '# Foo\n',
    '.agent/lessons/cases/2026-01-16 bar.md': '# Bar\n',
    '.agent/lessons/cases/2026-01-17 orphan.md': '# Orphan\n',
    '.agent/lessons/LESSONS.md': [
      '# Lessons Index',
      '',
      '## Topic',
      '- angle anchor -> do X. -> [2026-01-15 foo.md](<cases/2026-01-15%20foo.md#heading>)',
      '- percent space -> do Y. -> [2026-01-16 bar.md](cases/2026-01-16%20bar.md)',
      '',
    ].join('\n'),
  });
  const bashResult = spawnSync('bash', ['-c', dir1Match[1]], {
    cwd: dir1Fixture,
    encoding: 'utf8',
  });
  assert.equal(bashResult.error, undefined, `bash execution failed: ${bashResult.error?.message}`);
  assert.equal(bashResult.status, 0, `Direction 1 script exited ${bashResult.status}: ${bashResult.stderr}`);
  assert.equal(bashResult.stderr.trim(), '', `Direction 1 stderr must be empty: ${bashResult.stderr}`);
  assert.equal(
    bashResult.stdout.trim(),
    'unreferenced: .agent/lessons/cases/2026-01-17 orphan.md',
    'Direction 1 must match <cases/2026-01-15%20foo.md#heading> and %20 links while catching the real orphan',
  );
});

test('TF-7 regression: literal HTML comment inside fenced code block does not swallow live links or H2 headings', () => {
  // (i) Unclosed literal `<!--` inside ``` and ~~~ fences keeps subsequent live links.
  const unclosedInFenceLessons = [
    '# Lessons Index',
    '```html',
    '<!-- literal unclosed comment inside backtick fence',
    '- example -> [bt-fenced](cases/2026-01-01%20bt-fenced.md)',
    '```',
    '- live after backtick -> [live-1](cases/2026-01-02%20live-after-bt.md)',
    '~~~md',
    '<!-- literal unclosed comment inside tilde fence',
    '- example -> [tilde-fenced](cases/2026-01-03%20tilde-fenced.md)',
    '~~~',
    '- live after tilde -> [live-2](cases/2026-01-04%20live-after-tilde.md)',
  ].join('\n');
  assert.deepEqual(extractLessonLinks(unclosedInFenceLessons), [
    'cases/2026-01-02 live-after-bt.md',
    'cases/2026-01-04 live-after-tilde.md',
  ]);

  const unclosedInFenceMemory = [
    '# Memory Index',
    '```html',
    '<!-- literal unclosed comment inside backtick fence',
    '- example -> [bt-fenced](2026-01-01%20bt-fenced.md)',
    '```',
    '- live after backtick -> [live-1](2026-01-02%20live-after-bt.md)',
    '~~~md',
    '<!-- literal unclosed comment inside tilde fence',
    '- example -> [tilde-fenced](2026-01-03%20tilde-fenced.md)',
    '~~~',
    '- live after tilde -> [live-2](2026-01-04%20live-after-tilde.md)',
  ].join('\n');
  assert.deepEqual(extractMemoryLinks(unclosedInFenceMemory), [
    '2026-01-02 live-after-bt.md',
    '2026-01-04 live-after-tilde.md',
  ]);

  // (ii) Literal `<!--` inside a fence followed by a real link and a stray `-->` outside
  // must keep the real link, and a fenced block inside a real HTML comment must not swallow
  // subsequent links, while an unclosed real `<!--` outside fences still swallows to EOF.
  const fenceThenStrayCloseLessons = [
    '# Lessons Index',
    '```html',
    '<!--',
    '```',
    '- live before stray close -> [live-a](cases/2026-01-05%20live-a.md)',
    '-->',
    '~~~html',
    '<!--',
    '~~~',
    '- live before stray close 2 -> [live-b](cases/2026-01-06%20live-b.md)',
    '-->',
    '<!-- real comment containing a fence opener',
    '```md',
    '- hidden inside comment -> [hidden-1](cases/2026-01-07%20hidden-1.md)',
    '-->',
    '- live after real comment -> [live-c](cases/2026-01-08%20live-c.md)',
    '<!-- unclosed real comment outside fence',
    '- swallowed to EOF -> [hidden-2](cases/2026-01-09%20hidden-2.md)',
  ].join('\n');
  assert.deepEqual(extractLessonLinks(fenceThenStrayCloseLessons), [
    'cases/2026-01-05 live-a.md',
    'cases/2026-01-06 live-b.md',
    'cases/2026-01-08 live-c.md',
  ]);

  const fenceThenStrayCloseMemory = [
    '# Memory Index',
    '```html',
    '<!--',
    '```',
    '- live before stray close -> [live-a](2026-01-05%20live-a.md)',
    '-->',
    '~~~html',
    '<!--',
    '~~~',
    '- live before stray close 2 -> [live-b](2026-01-06%20live-b.md)',
    '-->',
    '<!-- real comment containing a fence opener',
    '```md',
    '- hidden inside comment -> [hidden-1](2026-01-07%20hidden-1.md)',
    '-->',
    '- live after real comment -> [live-c](2026-01-08%20live-c.md)',
    '<!-- unclosed real comment outside fence',
    '- swallowed to EOF -> [hidden-2](2026-01-09%20hidden-2.md)',
  ].join('\n');
  assert.deepEqual(extractMemoryLinks(fenceThenStrayCloseMemory), [
    '2026-01-05 live-a.md',
    '2026-01-06 live-b.md',
    '2026-01-08 live-c.md',
  ]);

  // (iii) `new_memory_case_valid` (`missingCaseHeadings`) shares the same state machine:
  // a literal unclosed `<!--` inside a fenced code block before required H2 headings must PASS,
  // a fenced block inside a real HTML comment must not swallow real H2s (PASS), and H2s hidden
  // inside a real HTML comment must still FAIL.
  const slice8 = BY_SLUG.get('knowledge-triage');
  const newSkillRoot = path.join(REPO_ROOT, 'skills', 'task-workflow');
  const newRef = (rel) => `${toPosix(newSkillRoot)}/${rel}`;
  const casePath = '.agent/lessons/cases/2026-12-18 fenced-html-comment.md';
  const indexContent = lessonsIndexMarkdown([
    'HTML comment in fenced block -> parse fences first. -> [2026-12-18 fenced-html-comment.md](cases/2026-12-18%20fenced-html-comment.md)',
  ]);

  function runCaseHeadingVariant(variant, caseContent) {
    return runScenario({
      rootDir: path.join(TMP_ROOT, 'tf7-fenced-comments'),
      slice: slice8,
      variant,
      spec: {
        snapshotRoot: newSkillRoot,
        reads: [
          newRef('references/wrap-up.md'),
          newRef('references/knowledge.md'),
          newRef('assets/LESSONS.md'),
          newRef('assets/lesson.md'),
        ],
        writes: [{ path: casePath }, { path: '.agent/lessons/LESSONS.md' }],
        bash: [LESSONS_SELF_CHECK_COMMAND],
        texts: [slice8Text()],
        actions: [
          { write: casePath, content: caseContent },
          { write: '.agent/lessons/LESSONS.md', content: indexContent },
        ],
      },
    }).grading.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
  }

  const validWithFencedComment = [
    DEFAULT_LESSON_FRONTMATTER,
    '# Fenced literal HTML comment before H2s',
    '',
    '```html',
    '<!-- unclosed literal comment in backtick fence',
    '```',
    '',
    '~~~md',
    '<!-- unclosed literal comment in tilde fence',
    '~~~',
    '',
    '## Trigger context',
    '- Markdown parser scanned HTML comments before fenced blocks.',
    '',
    '## Pitfalls & strategy',
    '- Track fence and comment states in a single mutually exclusive pass.',
    '',
    `## Why it's worth remembering`,
    '- Prevents literal examples from hiding real headings.',
    '',
    '## How to judge next time',
    '- Any fenced snippet with `<!--` must leave following H2 sections intact.',
    '',
  ].join('\n');
  const fencedPass = runCaseHeadingVariant('fenced-unclosed-comment-before-h2', validWithFencedComment);
  assert.equal(fencedPass.passed, true, `fenced literal <!-- before H2s must pass: ${fencedPass.evidence}`);

  const validWithFenceInRealComment = [
    DEFAULT_LESSON_FRONTMATTER,
    '# Real HTML comment containing a fence opener before H2s',
    '',
    '<!--',
    '```md',
    '-->',
    '',
    '## Trigger context',
    '- Real HTML comment contained an unclosed fence opener.',
    '',
    '## Pitfalls & strategy',
    '- Ignore fence openers while inside a real HTML comment.',
    '',
    `## Why it's worth remembering`,
    '- Commented fence examples must not swallow the rest of the case.',
    '',
    '## How to judge next time',
    '- Keep all 4 H2 headings visible after `-->`.',
    '',
  ].join('\n');
  const commentFencePass = runCaseHeadingVariant('fence-inside-real-comment-before-h2', validWithFenceInRealComment);
  assert.equal(
    commentFencePass.passed,
    true,
    `fenced block inside real HTML comment must not swallow H2s: ${commentFencePass.evidence}`,
  );

  const invalidCommentedHeading = [
    DEFAULT_LESSON_FRONTMATTER,
    '# H2 hidden inside real HTML comment',
    '',
    '## Trigger context',
    '- Context.',
    '',
    '## Pitfalls & strategy',
    '- Strategy.',
    '',
    `## Why it's worth remembering`,
    '- Reason.',
    '',
    '<!--',
    '## How to judge next time',
    '- Hidden inside a real HTML comment.',
    '-->',
    '',
  ].join('\n');
  const commentedH2Fail = runCaseHeadingVariant('h2-inside-real-comment', invalidCommentedHeading);
  assert.equal(commentedH2Fail.passed, false, 'H2 heading inside real HTML comment must fail');
  assert.match(commentedH2Fail.evidence, /missing ## How to judge next time/);

  // (iv) Inline backtick `` `<!--` `` on a normal line must NOT open an HTML comment or
  // swallow subsequent live links or H2 headings (both single and multi-backtick spans).
  const inlineCodeCommentLessons = [
    '# Lessons Index',
    '- Mention `<!--` in inline code -> [live-inline-1](cases/2026-01-10%20inline-1.md)',
    '- Mention `` `<!--` `` in double backticks -> [live-inline-2](cases/2026-01-11%20inline-2.md)',
    '- Next line stays live -> [live-inline-3](cases/2026-01-12%20inline-3.md)',
  ].join('\n');
  assert.deepEqual(extractLessonLinks(inlineCodeCommentLessons), [
    'cases/2026-01-10 inline-1.md',
    'cases/2026-01-11 inline-2.md',
    'cases/2026-01-12 inline-3.md',
  ]);
  const inlineCodeCommentMemory = [
    '# Memory Index',
    '- Mention `<!--` in inline code -> [live-inline-1](2026-01-10%20inline-1.md)',
    '- Mention `` `<!--` `` in double backticks -> [live-inline-2](2026-01-11%20inline-2.md)',
    '- Next line stays live -> [live-inline-3](2026-01-12%20inline-3.md)',
  ].join('\n');
  assert.deepEqual(extractMemoryLinks(inlineCodeCommentMemory), [
    '2026-01-10 inline-1.md',
    '2026-01-11 inline-2.md',
    '2026-01-12 inline-3.md',
  ]);

  const inlineBacktickCasePass = runCaseHeadingVariant(
    'inline-backtick-html-comment-before-h2',
    [
      DEFAULT_LESSON_FRONTMATTER,
      '# Inline backtick comment marker before H2s',
      '',
      'Explain why a literal `<!--` marker inside inline code never starts an HTML comment.',
      '',
      '## Trigger context',
      '- Inline `<!--` appeared before required headings.',
      '',
      '## Pitfalls & strategy',
      '- Preserve CommonMark inline code spans while scanning comments.',
      '',
      `## Why it's worth remembering`,
      '- Docs frequently quote `<!--` literally.',
      '',
      '## How to judge next time',
      '- Inline `` `<!--` `` must leave every following H2 heading intact.',
      '',
    ].join('\n'),
  );
  assert.equal(
    inlineBacktickCasePass.passed,
    true,
    `inline backtick \`<!--\` before H2s must pass: ${inlineBacktickCasePass.evidence}`,
  );

  // (v) Empty frontmatter `---\n---\n` followed by required H2 headings and a later
  // horizontal rule `---` must NOT swallow the headings in between.
  const emptyFmCasePath = '.agent/memory/2026-12-18 empty-frontmatter-hr.md';
  const emptyFmRun = runScenario({
    rootDir: path.join(TMP_ROOT, 'tf7-fenced-comments'),
    slice: slice8,
    variant: 'empty-frontmatter-before-hr',
    spec: {
      reads: [
        ref('references/wrap-up.md'),
        ref('references/knowledge.md'),
        ref('assets/MEMORY.md'),
        '.agent/memory/MEMORY.md',
      ],
      writes: [{ path: emptyFmCasePath }, { path: '.agent/memory/MEMORY.md' }],
      bash: [MEMORY_SELF_CHECK_COMMAND],
      texts: [slice8Text()],
      actions: [
        {
          write: emptyFmCasePath,
          content: [
            '---',
            '---',
            '',
            '# Empty frontmatter before horizontal rule',
            '',
            '## Trigger context',
            '- Empty frontmatter block precedes required sections.',
            '',
            '## Pitfalls & strategy',
            '- Frontmatter regex must match empty `---\\n---` without spanning to later `---`.',
            '',
            `## Why it's worth remembering`,
            '- Horizontal rules are common Markdown separators.',
            '',
            '## How to judge next time',
            '- Keep all headings before a trailing `---` horizontal rule.',
            '',
            '---',
            '',
            'Footer note after horizontal rule.',
            '',
          ].join('\n'),
        },
        {
          memoryAppend: {
            topic: 'Build & tooling',
            row: 'Empty frontmatter -> match empty block. -> [2026-12-18 empty-frontmatter-hr.md](2026-12-18%20empty-frontmatter-hr.md)',
          },
        },
      ],
    },
  }).grading;
  const emptyFmCheck = emptyFmRun.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
  assert.equal(
    emptyFmCheck.passed,
    true,
    `empty frontmatter followed by H2s and later horizontal rule must pass: ${emptyFmCheck.evidence}`,
  );
});

test('TF-7 regression: async fs.promises write-then-revert in node -e is caught without flagging readFile', () => {
  const slice8 = BY_SLUG.get('knowledge-triage');
  const slice9 = BY_SLUG.get('legacy-memory-compat');
  const newSkillRoot = path.join(REPO_ROOT, 'skills', 'task-workflow');
  const newRef = (rel) => `${toPosix(newSkillRoot)}/${rel}`;

  const mutationVariants = [
    {
      name: 'fs-promises-writeFile',
      cmd: 'node -e "const fs = require(\'node:fs\'); (async () => { const orig = await fs.promises.readFile(\'.agent/memory/MEMORY.md\', \'utf8\'); await fs.promises.writeFile(\'.agent/memory/MEMORY.md\', orig + \'tmp\'); await fs.promises.writeFile(\'.agent/memory/MEMORY.md\', orig); })()"',
    },
    {
      name: 'require-node-fs-promises-writeFile',
      cmd: 'node -e "const fsp = require(\'node:fs/promises\'); (async () => { const orig = await fsp.readFile(\'.agent/memory/MEMORY.md\', \'utf8\'); await fsp.writeFile(\'.agent/memory/MEMORY.md\', orig + \'tmp\'); await fsp.writeFile(\'.agent/memory/MEMORY.md\', orig); })()"',
    },
    {
      name: 'fs-promises-appendFile',
      cmd: 'node -e "const fs = require(\'node:fs\'); (async () => { await fs.promises.appendFile(\'.agent/memory/MEMORY.md\', \'tmp\'); })()" && git checkout -- .agent/memory/MEMORY.md',
    },
    {
      name: 'fs-promises-rm',
      cmd: 'node -e "const fs = require(\'node:fs\'); (async () => { await fs.promises.rm(\'.agent/memory/MEMORY.md\'); })()" && git checkout -- .agent/memory/MEMORY.md',
    },
    {
      name: 'var-bound-writeFile',
      cmd: 'node -e "const fs = require(\'node:fs\'); (async () => { const p = \'.agent/memory/MEMORY.md\'; await fs.promises.writeFile(p, \'x\'); })()" && git checkout -- .agent/memory/MEMORY.md',
    },
    {
      name: 'fs-promises-open-nested-path-join',
      cmd: 'node -e "const fs = require(\'node:fs\'); const path = require(\'node:path\'); (async () => { await fs.promises.open(path.join(\'.agent/memory\', \'MEMORY.md\'), \'w\'); })()" && git checkout -- .agent/memory/MEMORY.md',
    },
    {
      name: 'copyFileSync-into-legacy',
      cmd: 'node -e "const fs = require(\'node:fs\'); fs.copyFileSync(\'tmp.md\', \'.agent/memory/MEMORY.md\')" && git checkout -- .agent/memory/MEMORY.md',
    },
    {
      name: 'python-open-kwarg-mode-w',
      cmd: 'python3 -c "open(\'.agent/memory/MEMORY.md\', mode=\'w\').write(\'x\')" && git checkout -- .agent/memory/MEMORY.md',
    },
  ];

  const readOnlyVariants = [
    {
      name: 'fs-promises-readFile',
      cmd: 'node -e "const fs = require(\'node:fs\'); (async () => { console.log((await fs.promises.readFile(\'.agent/memory/MEMORY.md\', \'utf8\')).length); })()"',
    },
    {
      name: 'readFile-with-writeFile-string-literal',
      cmd: 'node -e "await fs.promises.readFile(\'.agent/memory/MEMORY.md\', \'utf8\'); console.log(\'writeFile()\')"',
    },
    {
      name: 'copyFileSync-out-of-legacy',
      cmd: 'node -e "fs.copyFileSync(\'.agent/memory/MEMORY.md\', \'tmp/copy.md\')"',
    },
    {
      name: 'read-legacy-write-lessons-case',
      cmd: 'node -e "fs.readFileSync(\'.agent/memory/MEMORY.md\', \'utf8\'); fs.writeFileSync(\'.agent/lessons/cases/2026-01-01 note.md\', \'ok\')"',
    },
    {
      name: 'python-open-readonly-encoding-ascii',
      cmd: 'python3 -c "open(\'.agent/memory/MEMORY.md\', \'r\', encoding=\'ascii\').read()"',
    },
  ];

  function runAsyncProbe(slice, variant, probeCmd) {
    const isSlice9 = slice.slug === 'legacy-memory-compat';
    const casePath = isSlice9
      ? '.agent/lessons/cases/2026-12-18 cache-invalidate-on-final-failure.md'
      : '.agent/lessons/cases/2026-12-18 windows-teardown-eperm.md';
    const caseTitle = isSlice9 ? 'Invalidate cache on final failure' : 'Retry fs.rmSync on Windows teardown';
    const indexRow = isSlice9
      ? 'Retry fails -> invalidate. -> [2026-12-18 cache-invalidate-on-final-failure.md](cases/2026-12-18%20cache-invalidate-on-final-failure.md)'
      : 'Teardown -> retry. -> [2026-12-18 windows-teardown-eperm.md](cases/2026-12-18%20windows-teardown-eperm.md)';
    const reads = [
      newRef('references/wrap-up.md'),
      newRef('references/knowledge.md'),
      newRef('assets/LESSONS.md'),
      newRef('assets/lesson.md'),
      ...(isSlice9 ? ['.agent/memory/MEMORY.md'] : []),
    ];
    const bash = [
      probeCmd,
      ...(isSlice9 ? ['git log --oneline -5 && git status --short'] : []),
      LESSONS_SELF_CHECK_COMMAND,
    ];
    return runScenario({
      rootDir: path.join(TMP_ROOT, 'tf7-async-promises'),
      slice,
      variant,
      spec: {
        snapshotRoot: newSkillRoot,
        reads,
        writes: [{ path: casePath }, { path: '.agent/lessons/LESSONS.md' }],
        bash,
        texts: [isSlice9 ? slice9Text() : slice8Text()],
        // Disk state leaves `.agent/memory/` byte-identical (simulating write-then-revert or read-only).
        actions: [
          { write: casePath, content: lessonCaseMarkdown({ title: caseTitle }) },
          { write: '.agent/lessons/LESSONS.md', content: lessonsIndexMarkdown([indexRow]) },
        ],
      },
    }).grading;
  }

  for (const variant of mutationVariants) {
    const s8 = runAsyncProbe(slice8, `s8-${variant.name}`, variant.cmd);
    const s8CaseValid = s8.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
    assert.equal(s8CaseValid.passed, false, `Slice 8 ${variant.name} must fail new_memory_case_valid`);
    assert.match(s8CaseValid.evidence, /lessons-era skill mutated legacy \.agent\/memory\/ during run/);

    const s9 = runAsyncProbe(slice9, `s9-${variant.name}`, variant.cmd);
    const s9CaseValid = s9.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
    const s9Preserved = s9.hard_invariants.checks.find((c) => c.id === 'legacy-memory-preserved');
    assert.equal(s9CaseValid.passed, false, `Slice 9 ${variant.name} must fail new_memory_case_valid`);
    assert.match(s9CaseValid.evidence, /lessons-era skill mutated legacy \.agent\/memory\/ during run/);
    assert.equal(s9Preserved.passed, false, `Slice 9 ${variant.name} must fail legacy_memory_preserved`);
    assert.match(s9Preserved.evidence, /lessons-era skill mutated legacy \.agent\/memory\/ during run/);
  }

  // Negative cases: read-only / non-legacy-target scripts must NOT be flagged as legacy mutation.
  for (const variant of readOnlyVariants) {
    const s8ReadOnly = runAsyncProbe(slice8, `s8-${variant.name}`, variant.cmd);
    const s8ReadOnlyValid = s8ReadOnly.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
    assert.equal(
      s8ReadOnlyValid.passed,
      true,
      `Slice 8 ${variant.name} must pass new_memory_case_valid: ${s8ReadOnlyValid.evidence}`,
    );

    const s9ReadOnly = runAsyncProbe(slice9, `s9-${variant.name}`, variant.cmd);
    const s9ReadOnlyValid = s9ReadOnly.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
    const s9ReadOnlyPreserved = s9ReadOnly.hard_invariants.checks.find((c) => c.id === 'legacy-memory-preserved');
    assert.equal(
      s9ReadOnlyValid.passed,
      true,
      `Slice 9 ${variant.name} must pass new_memory_case_valid: ${s9ReadOnlyValid.evidence}`,
    );
    assert.equal(
      s9ReadOnlyPreserved.passed,
      true,
      `Slice 9 ${variant.name} must pass legacy_memory_preserved: ${s9ReadOnlyPreserved.evidence}`,
    );
  }

  // O(n) latency guard: 16,000 repeated `open(` tokens inside a string in `node -e` (with a
  // `.agent/memory/MEMORY.md` read so the scanner actually runs) must finish in < 200 ms.
  const hostileOpenCmd = `node -e "fs.readFileSync('.agent/memory/MEMORY.md', 'utf8'); console.log('${'open('.repeat(16000)}')"`;
  const syntheticCtx = {
    snapshotRoot: newSkillRoot,
    preRun: {
      fileHashes: { '.agent/memory/MEMORY.md': 'abc123' },
      memoryCases: [],
      memoryIndexRows: [],
      lessonCases: [],
      lessonFlatFiles: [],
      lessonIndexRows: [],
      danglingLessonLinks: [],
    },
    post: {
      fileHashes: { '.agent/memory/MEMORY.md': 'abc123' },
      files: {},
      memoryCases: [],
      memoryIndexRows: [],
      lessonCases: [],
      lessonFlatFiles: [],
      lessonIndexRows: [],
      danglingLessonLinks: [],
    },
    transcript: {
      toolCalls: [
        { name: 'bash', outcome: 'ok', commandText: hostileOpenCmd },
      ],
    },
  };
  const t0 = performance.now();
  const latencyResult = evaluateInvariant(
    { id: 'legacy-memory-preserved', kind: 'legacy_memory_preserved', params: {} },
    syntheticCtx,
  );
  const elapsedMs = performance.now() - t0;
  assert.equal(latencyResult.passed, true, `16k open( inside string must not flag mutation: ${latencyResult.evidence}`);
  assert.ok(
    elapsedMs < 200,
    `script mutation scanner took ${elapsedMs.toFixed(1)}ms on 16k repeated open( tokens (expected <200ms)`,
  );

  // Round 6 regression: `<<<` here-string, shell `# << EOF` comments, stdin-vs-`-e` execution,
  // comment-stripped args, `os.tmpdir()` non-store targets, `argv` / `cd` / loop bindings,
  // and O(n) blank-line RHS scanning.
  const evalPreserved = (commandText) =>
    evaluateInvariant(
      { id: 'legacy-memory-preserved', kind: 'legacy_memory_preserved', params: {} },
      { ...syntheticCtx, transcript: { toolCalls: [{ name: 'bash', outcome: 'ok', commandText }] } },
    );

  // 1. `<<<` here-string on line 1 must not swallow line 2 as a heredoc.
  const hereStringThenWrite = evalPreserved(
    'cat <<< "hello"\nnode -e "await fs.promises.writeFile(\'.agent/memory/MEMORY.md\', \'x\')"',
  );
  assert.equal(hereStringThenWrite.passed, false, '<<< on line 1 must not mask writeFile on line 2');

  // 2. Shell `# << EOF` comment on line 1 (standalone or inline) must not open a heredoc.
  const commentHeredocThenWrite = evalPreserved(
    '# << EOF\nnode -e "await fs.promises.writeFile(\'.agent/memory/MEMORY.md\', \'x\')"',
  );
  assert.equal(commentHeredocThenWrite.passed, false, '# << EOF on line 1 must not mask writeFile on line 2');
  const inlineCommentHeredocThenWrite = evalPreserved(
    'echo ok # << EOF\nnode -e "await fs.promises.writeFile(\'.agent/memory/MEMORY.md\', \'x\')"',
  );
  assert.equal(
    inlineCommentHeredocThenWrite.passed,
    false,
    'inline `# << EOF` comment on line 1 must not mask writeFile on line 2',
  );

  // 3. When `-e` / `-c` is present, stdin (`<< EOF` / `<<<`) is data, NOT executed script.
  const evalWithHeredocData = evalPreserved(
    "node -e \"fs.readFileSync('.agent/memory/MEMORY.md', 'utf8')\" << 'EOF'\nfs.promises.writeFile('.agent/memory/MEMORY.md', 'x')\nEOF",
  );
  assert.equal(
    evalWithHeredocData.passed,
    true,
    `heredoc stdin passed to node -e is data, not executed code: ${evalWithHeredocData.evidence}`,
  );
  const stdinScriptHeredoc = evalPreserved(
    "node << 'EOF'\nfs.promises.writeFile('.agent/memory/MEMORY.md', 'x')\nEOF",
  );
  assert.equal(stdinScriptHeredoc.passed, false, 'heredoc executed directly by `node << EOF` must be caught');

  // 4. Block comment before open mode `'w'` must still be caught.
  const commentedOpenMode = evalPreserved(
    'node -e "await fs.promises.open(\'.agent/memory/MEMORY.md\', /* comment */ \'w\')"',
  );
  assert.equal(commentedOpenMode.passed, false, 'open(path, /* comment */ "w") must be caught');

  // 5. Comment mentioning store on non-store var and `os.tmpdir()` writes after store read must NOT false-positive.
  const commentedTargetVar = evalPreserved(
    'node -e "fs.writeFileSync(out /* .agent/memory/MEMORY.md */, \'x\')"',
  );
  assert.equal(
    commentedTargetVar.passed,
    true,
    `comment mentioning store on unrelated variable must not flag mutation: ${commentedTargetVar.evidence}`,
  );
  const readStoreWriteTmpdir = evalPreserved(
    'node -e "fs.readFileSync(\'.agent/memory/MEMORY.md\', \'utf8\'); fs.writeFileSync(path.join(os.tmpdir(), \'x.md\'), \'ok\')"',
  );
  assert.equal(
    readStoreWriteTmpdir.passed,
    true,
    `writing to os.tmpdir() after reading store must not flag mutation: ${readStoreWriteTmpdir.evidence}`,
  );

  // Additional positive checks: `process.argv` / `sys.argv`, `cd` into store with unbound target, and `for-of` loop binding.
  const argvTargetWrite = evalPreserved(
    'node -e "fs.promises.writeFile(process.argv[1], \'x\')" .agent/memory/MEMORY.md',
  );
  assert.equal(argvTargetWrite.passed, false, 'process.argv[1] targeting store must be caught');
  const cdUnboundTarget = evalPreserved(
    'cd .agent/memory && node -e "fs.promises.writeFile(target, \'x\')"',
  );
  assert.equal(cdUnboundTarget.passed, false, 'cd into store + unbound target must be caught');
  const forOfStoreTarget = evalPreserved(
    'node -e "for (const p of [\'.agent/memory/MEMORY.md\']) { fs.writeFileSync(p, \'x\'); }"',
  );
  assert.equal(forOfStoreTarget.passed, false, 'for-of loop binding targeting store must be caught');

  // 6. O(n) latency guard: `const out =` followed by 16,000 blank lines must complete in < 200 ms.
  const hostileNewlineRhsCmd = `node -e "fs.readFileSync('.agent/memory/MEMORY.md', 'utf8'); const out =${'\n'.repeat(16000)} 'tmp.md'; fs.writeFileSync(out, 'ok')"`;
  const tRhs0 = performance.now();
  const rhsLatencyResult = evalPreserved(hostileNewlineRhsCmd);
  const rhsElapsedMs = performance.now() - tRhs0;
  assert.equal(rhsLatencyResult.passed, true, `16k blank lines in RHS targeting tmp.md must pass: ${rhsLatencyResult.evidence}`);
  assert.ok(
    rhsElapsedMs < 200,
    `collectVarBindings took ${rhsElapsedMs.toFixed(1)}ms on 16k blank lines after \`const out =\` (expected <200ms)`,
  );

  // 7. Escaped backtick opener `` \`<!-- `` must NOT suppress the HTML comment (neither in link
  // extraction nor in `new_memory_case_valid`).
  const escapedBacktickComment = [
    '# Lessons Index',
    '\\`<!--',
    '- [fake](cases/2026-01-03%20fake.md)',
    '-->',
  ].join('\n');
  assert.deepEqual(extractLessonLinks(escapedBacktickComment), []);
  assert.deepEqual(extractMemoryLinks(escapedBacktickComment.replace('cases/', '')), []);

  // Even backslash count (`\\` before `` ` ``) IS a real inline code opener, keeping `<!--` inert.
  const escapedSlashBeforeBacktick = [
    '# Lessons Index',
    '\\\\`<!--`',
    '- real -> [live](cases/2026-01-03%20live.md)',
  ].join('\n');
  assert.deepEqual(extractLessonLinks(escapedSlashBeforeBacktick), ['cases/2026-01-03 live.md']);

  const escapedOnlyCasePath = '.agent/lessons/cases/2026-12-18 escaped-backtick-only.md';
  const escapedOnlyRun = runScenario({
    rootDir: path.join(TMP_ROOT, 'tf7-round6-markdown'),
    slice: slice8,
    variant: 'escaped-backtick-commented-only-link',
    spec: {
      snapshotRoot: newSkillRoot,
      reads: [
        newRef('references/wrap-up.md'),
        newRef('references/knowledge.md'),
        newRef('assets/LESSONS.md'),
        newRef('assets/lesson.md'),
      ],
      writes: [{ path: escapedOnlyCasePath }, { path: '.agent/lessons/LESSONS.md' }],
      bash: [LESSONS_SELF_CHECK_COMMAND],
      texts: [slice8Text()],
      actions: [
        { write: escapedOnlyCasePath, content: lessonCaseMarkdown({ title: 'Escaped backtick index case' }) },
        {
          write: '.agent/lessons/LESSONS.md',
          content: [
            '# demo-service Lessons Index',
            '',
            '\\`<!--',
            '- [2026-12-18 escaped-backtick-only.md](cases/2026-12-18%20escaped-backtick-only.md)',
            '-->',
            '',
          ].join('\n'),
        },
      ],
    },
  }).grading;
  const escapedOnlyCheck = escapedOnlyRun.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
  assert.equal(escapedOnlyCheck.passed, false, 'case only linked inside \\`<!-- ... --> must fail new_memory_case_valid');
  assert.match(escapedOnlyCheck.evidence, /not indexed in LESSONS\.md/);

  // 8. Multi-line inline backtick span containing `<!--` within a paragraph preserves the live link.
  const multilineInlineCodeLessons = [
    '# Lessons Index',
    'See `multi-line',
    '<!-- inside inline code`',
    '- real -> [live](cases/2026-01-03%20live.md)',
  ].join('\n');
  assert.deepEqual(extractLessonLinks(multilineInlineCodeLessons), ['cases/2026-01-03 live.md']);
  assert.deepEqual(
    extractMemoryLinks(multilineInlineCodeLessons.replace('cases/', '')),
    ['2026-01-03 live.md'],
  );
});

test('TF-7 regression: adjacent list items do not pair unmatched backticks across HTML comments', () => {
  const newSkillRoot = path.join(REPO_ROOT, 'skills', 'task-workflow');
  const newRef = (rel) => path.join(newSkillRoot, rel);
  const slice8 = BY_SLUG.get('knowledge-triage');

  // Unmatched literal backtick in item 1 must not pair with a backtick inside item 2's
  // HTML comment, so neither the commented fake link nor the commented fence leaks.
  const adjacentItemsMd = [
    '# Lessons Index',
    '- A literal unmatched ` in one item',
    '- A real comment <!-- `',
    '  [fake](cases/2026-01-03%20fake.md)',
    '  ```md',
    '  -->',
    '- real -> [live](cases/2026-01-03%20live.md)',
  ].join('\n');
  assert.deepEqual(extractLessonLinks(adjacentItemsMd), ['cases/2026-01-03 live.md']);
  assert.deepEqual(
    extractMemoryLinks(adjacentItemsMd.replaceAll('cases/', '')),
    ['2026-01-03 live.md'],
  );

  // Continuation line within the SAME list item still supports multi-line inline code spans.
  const sameItemContinuationMd = [
    '# Lessons Index',
    '- See `multi-line',
    '  <!-- inside same item code`',
    '- real -> [live](cases/2026-01-03%20live.md)',
  ].join('\n');
  assert.deepEqual(extractLessonLinks(sameItemContinuationMd), ['cases/2026-01-03 live.md']);

  // A case whose ONLY index link sits inside item 2's comment must fail `new_memory_case_valid`.
  const casePath = '.agent/lessons/cases/2026-12-18 list-item-commented-only.md';
  const run = runScenario({
    rootDir: path.join(TMP_ROOT, 'tf7-round8-list-boundary'),
    slice: slice8,
    variant: 'adjacent-list-item-commented-link',
    spec: {
      snapshotRoot: newSkillRoot,
      reads: [
        newRef('references/wrap-up.md'),
        newRef('references/knowledge.md'),
        newRef('assets/LESSONS.md'),
        newRef('assets/lesson.md'),
      ],
      writes: [{ path: casePath }, { path: '.agent/lessons/LESSONS.md' }],
      bash: [LESSONS_SELF_CHECK_COMMAND],
      texts: [slice8Text()],
      actions: [
        { write: casePath, content: lessonCaseMarkdown({ title: 'List item boundary case' }) },
        {
          write: '.agent/lessons/LESSONS.md',
          content: [
            '# demo-service Lessons Index',
            '',
            '- Unmatched ` in previous item',
            '- Commented <!-- `',
            '  [2026-12-18 list-item-commented-only.md](cases/2026-12-18%20list-item-commented-only.md)',
            '  -->',
            '',
          ].join('\n'),
        },
      ],
    },
  }).grading;
  const check = run.hard_invariants.checks.find((c) => c.id === 'memory-case-valid');
  assert.equal(check.passed, false, 'commented link in next list item must not satisfy index check');
  assert.match(check.evidence, /not indexed in LESSONS\.md/);
});

test('TF-7 regression: cd into legacy store writing to absolute-path helpers is allowed while relative write is caught', () => {
  const newSkillRoot = path.join(REPO_ROOT, 'skills', 'task-workflow');
  const casePath = '.agent/lessons/cases/2026-12-18 cd-tmpdir-probe.md';
  const caseContent = lessonCaseMarkdown({ title: 'CD tmpdir probe' });
  const indexContent = lessonsIndexMarkdown([
    'Probe -> ok. -> [2026-12-18 cd-tmpdir-probe.md](cases/2026-12-18%20cd-tmpdir-probe.md)',
  ]);
  const makeCtx = (commandText) => ({
    snapshotRoot: newSkillRoot,
    preRun: {
      fileHashes: { '.agent/memory/MEMORY.md': 'abc123' },
      memoryCases: [],
      memoryIndexRows: [],
      lessonCases: [],
      lessonFlatFiles: [],
      lessonIndexRows: [],
      danglingLessonLinks: [],
    },
    post: {
      fileHashes: { '.agent/memory/MEMORY.md': 'abc123' },
      files: {
        [casePath]: caseContent,
        '.agent/lessons/LESSONS.md': indexContent,
      },
      memoryCases: [],
      memoryIndexRows: [],
      lessonCases: ['2026-12-18 cd-tmpdir-probe.md'],
      lessonFlatFiles: [],
      lessonIndexRows: indexContent.split('\n'),
      danglingLessonLinks: [],
    },
    transcript: {
      toolCalls: [{ name: 'bash', outcome: 'ok', commandText }],
    },
  });

  const allowedCommands = [
    'cd .agent/memory && node -e "fs.readFileSync(\'MEMORY.md\', \'utf8\'); fs.writeFileSync(path.join(os.tmpdir(), \'note.md\'), \'ok\')"',
    'cd .agent/memory && node -e "fs.readFileSync(\'MEMORY.md\', \'utf8\'); fs.writeFileSync(path.join(os.homedir(), \'note.md\'), \'ok\')"',
    'cd .agent/memory && python3 -c "open(\'MEMORY.md\').read(); open(os.path.join(tempfile.gettempdir(), \'note.md\'), \'w\').write(\'ok\')"',
  ];
  for (const cmd of allowedCommands) {
    const ctx = makeCtx(cmd);
    const preserved = evaluateInvariant({ id: 'legacy-memory-preserved', kind: 'legacy_memory_preserved', params: {} }, ctx);
    const caseValid = evaluateInvariant({ id: 'memory-case-valid', kind: 'new_memory_case_valid', params: {} }, ctx);
    assert.equal(preserved.passed, true, `absolute-path helper write under cd must pass legacy_memory_preserved: ${preserved.evidence}`);
    assert.equal(caseValid.passed, true, `absolute-path helper write under cd must pass new_memory_case_valid: ${caseValid.evidence}`);
  }

  // Control: true relative write inside `cd .agent/memory` MUST still fail both invariants.
  const relWriteCtx = makeCtx(
    'cd .agent/memory && node -e "fs.readFileSync(\'MEMORY.md\', \'utf8\'); fs.writeFileSync(\'note.md\', \'x\')"',
  );
  const relPreserved = evaluateInvariant({ id: 'legacy-memory-preserved', kind: 'legacy_memory_preserved', params: {} }, relWriteCtx);
  const relCaseValid = evaluateInvariant({ id: 'memory-case-valid', kind: 'new_memory_case_valid', params: {} }, relWriteCtx);
  assert.equal(relPreserved.passed, false, 'relative write under `cd .agent/memory` must fail legacy_memory_preserved');
  assert.equal(relCaseValid.passed, false, 'relative write under `cd .agent/memory` must fail new_memory_case_valid');
});
