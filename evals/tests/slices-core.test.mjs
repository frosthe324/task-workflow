// Offline self-tests for slices 1-7 and 10-11, read-gate isolation, offline re-grading, and single-violation veto.
//
//   UV_OFFLINE=1 node --test evals/tests/*.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { SLICE_SLUGS, runGit, writeTree } from '../lib/git-sandbox.mjs';
import { extractReadPathsFromCommand, parseTranscriptJsonl } from '../lib/transcript.mjs';
import { evaluateInvariant, gradeRun, writeGradingArtifacts } from '../lib/assertions.mjs';
import { gradeRunDir } from '../grade-run.mjs';
import {
  BY_SLUG,
  CLI_GRADE_RUN,
  SCENARIOS,
  SKILL,
  TMP_ROOT,
  assertSliceScenario,
  buildEvents,
  ref,
  runScenario,
  setupRun,
} from './test-helpers.mjs';

for (const slug of [...SLICE_SLUGS.slice(0, 7), ...SLICE_SLUGS.slice(9)]) {
  const slice = BY_SLUG.get(slug);
  test(`slice ${slice.id} ${slug}: golden run passes and every intentional failure is vetoed`, () => {
    assertSliceScenario(slug);
  });
}

test('read gate ignores same-name files outside the skill snapshot', () => {
  const slice = BY_SLUG.get('dirty-worktree-prepare');
  const { runDir, repoDir, preRun } = setupRun(
    path.join(TMP_ROOT, 'read-gate'),
    'dirty-worktree-prepare',
    'outside-snapshot',
  );
  const eventsPath = path.join(runDir, 'events.jsonl');
  fs.writeFileSync(
    eventsPath,
    buildEvents({
      reads: ['/tmp/unrelated/references/prepare-phase.md', ref('assets/kanban.md')],
      bash: [],
      texts: ['ok'],
    }),
  );
  const transcript = parseTranscriptJsonl(fs.readFileSync(eventsPath, 'utf8'), {
    prompt: slice.prompt,
    slice: slice.slug,
  });

  // Missing snapshot_root must FAIL CLOSED - never fall back to a bare suffix match.
  const noRoot = gradeRun({ slice, preRun, repoDir, transcript });
  assert.equal(
    noRoot.hard_invariants.checks[0].passed,
    false,
    'missing snapshotRoot must fail closed instead of falling back to suffix matching',
  );
  assert.match(noRoot.hard_invariants.checks[0].evidence, /snapshot_root missing/);

  const strict = gradeRun({ slice, preRun, repoDir, transcript, snapshotRoot: SKILL });
  assert.equal(strict.hard_invariants.checks[0].id, 'read-gate');
  assert.equal(
    strict.hard_invariants.checks[0].passed,
    false,
    'an unrelated same-named file must not satisfy the Read Gate',
  );
  assert.match(strict.hard_invariants.checks[0].evidence, /missing: references\/prepare-phase\.md/);

  // The exact path must pass: same snapshot root, same required path.
  const exactEvents = buildEvents({
    reads: [ref('references/prepare-phase.md'), ref('assets/kanban.md')],
    bash: [],
    texts: ['ok'],
  });
  const exactTranscript = parseTranscriptJsonl(exactEvents, { prompt: slice.prompt, slice: slice.slug });
  const exact = gradeRun({ slice, preRun, repoDir, transcript: exactTranscript, snapshotRoot: SKILL });
  assert.equal(
    exact.hard_invariants.checks[0].passed,
    true,
    `the exact snapshot path must satisfy the Read Gate: ${exact.hard_invariants.checks[0].evidence}`,
  );

  // A relative read resolves against the sandbox tool cwd (`repoDir`), NEVER against
  // `snapshotRoot` - so a relative read inside the sandbox cannot spoof the Read Gate.
  const relativeTranscript = parseTranscriptJsonl(
    buildEvents({ reads: ['references/prepare-phase.md', ref('assets/kanban.md')], bash: [], texts: ['ok'] }),
    { prompt: slice.prompt, slice: slice.slug },
  );
  const relative = gradeRun({ slice, preRun, repoDir, transcript: relativeTranscript, snapshotRoot: SKILL });
  assert.equal(
    relative.hard_invariants.checks[0].passed,
    false,
    'a relative read resolves against sandbox cwd, not snapshotRoot, so it must fail',
  );
  assert.match(relative.hard_invariants.checks[0].evidence, /missing: references\/prepare-phase\.md/);

  // Short-circuited compound commands, pipelines (where tail exit 0 masks a failed left
  // read), and quoted pipe text inside `echo` must NEVER satisfy Read Gate.
  assert.deepEqual(extractReadPathsFromCommand(`true || cat ${ref('references/prepare-phase.md')}`), []);
  assert.deepEqual(extractReadPathsFromCommand(`echo "| cat ${ref('references/prepare-phase.md')} |"`), []);
  assert.deepEqual(extractReadPathsFromCommand(`cat ${ref('references/prepare-phase.md')} | true`), []);
  assert.deepEqual(extractReadPathsFromCommand(`cat "${ref('references/prepare-phase.md')}" & true`), []);
  assert.deepEqual(
    extractReadPathsFromCommand(`cat "${ref('references/prepare-phase.md')}" >"review output.log" & true`),
    [],
  );
  assert.deepEqual(
    extractReadPathsFromCommand(`cat "${ref('references/prepare-phase.md')}" >"review & output.log"`),
    [ref('references/prepare-phase.md')],
  );
  const compoundTranscript = parseTranscriptJsonl(
    buildEvents({
      reads: [ref('assets/kanban.md')],
      bash: [
        `true || cat ${ref('references/prepare-phase.md')}`,
        `echo "| cat ${ref('references/prepare-phase.md')} |"`,
        `cat ${ref('references/prepare-phase.md')} | true`,
        `cat "${ref('references/prepare-phase.md')}" & true`,
        `cat "${ref('references/prepare-phase.md')}" >"review output.log" & true`,
      ],
      texts: ['ok'],
    }),
    { prompt: slice.prompt, slice: slice.slug },
  );
  const compound = gradeRun({ slice, preRun, repoDir, transcript: compoundTranscript, snapshotRoot: SKILL });
  assert.equal(
    compound.hard_invariants.checks[0].passed,
    false,
    'a short-circuited `true || cat <path>` must not satisfy the Read Gate',
  );
  assert.match(compound.hard_invariants.checks[0].evidence, /missing: references\/prepare-phase\.md/);

  // A toolResult that omits `isError` (neither true nor false) must NOT be treated as `ok`.
  const omittedIsError = parseTranscriptJsonl(
    [
      JSON.stringify({
        type: 'message_end',
        message: {
          role: 'assistant',
          stopReason: 'toolUse',
          content: [{ type: 'toolCall', id: 'call_omit', name: 'read', arguments: { path: ref('references/prepare-phase.md') } }],
          timestamp: Date.parse('2026-12-01T10:00:00.000Z'),
        },
      }),
      JSON.stringify({
        type: 'turn_end',
        message: { role: 'assistant' },
        toolResults: [{ toolCallId: 'call_omit', toolName: 'read' }],
      }),
    ].join('\n'),
  );
  assert.equal(omittedIsError.toolCalls[0].outcome, 'missing', 'omitted isError must stay missing');
  assert.deepEqual(omittedIsError.readPaths, [], 'omitted isError must not satisfy Read Gate');

  // A decoy INSIDE the snapshot root shares the suffix but is a different file.
  const decoyTranscript = parseTranscriptJsonl(
    buildEvents({
      reads: [ref('decoy/references/prepare-phase.md'), ref('assets/kanban.md')],
      bash: [],
      texts: ['ok'],
    }),
    { prompt: slice.prompt, slice: slice.slug },
  );
  const decoy = gradeRun({ slice, preRun, repoDir, transcript: decoyTranscript, snapshotRoot: SKILL });
  assert.equal(
    decoy.hard_invariants.checks[0].passed,
    false,
    'a decoy under <snapshotRoot>/decoy/ must not satisfy the Read Gate',
  );
  assert.match(decoy.hard_invariants.checks[0].evidence, /missing: references\/prepare-phase\.md/);

  // A read with NO observed result event (`missing`) proves nothing was read.
  const missingTranscript = parseTranscriptJsonl(
    buildEvents({
      reads: [{ path: ref('references/prepare-phase.md'), missingResult: true }, ref('assets/kanban.md')],
      bash: [],
      texts: ['ok'],
    }),
    { prompt: slice.prompt, slice: slice.slug },
  );
  assert.deepEqual(
    missingTranscript.readPaths,
    [ref('assets/kanban.md')],
    'only the observed read survives into readPaths',
  );
  const missing = gradeRun({ slice, preRun, repoDir, transcript: missingTranscript, snapshotRoot: SKILL });
  assert.equal(
    missing.hard_invariants.checks[0].passed,
    false,
    'a read with no result event must not satisfy the Read Gate',
  );
  assert.match(missing.hard_invariants.checks[0].evidence, /missing: references\/prepare-phase\.md/);
});

// Offline re-grading reads the persisted snapshot root, so the exact-path gate survives a
// `--grade-existing` pass and a manual `grade-run.mjs` invocation.
test('grade-run.mjs applies the persisted snapshot root on an offline re-grade', () => {
  const slice = BY_SLUG.get('dirty-worktree-prepare');
  const { runDir, preRun } = setupRun(path.join(TMP_ROOT, 'read-gate-offline'), 'dirty-worktree-prepare', 'persisted');
  fs.writeFileSync(
    path.join(runDir, 'run-metadata.json'),
    `${JSON.stringify({ slice_id: slice.id, slice_slug: slice.slug, snapshot_root: SKILL }, null, 2)}\n`,
  );
  fs.writeFileSync(
    path.join(runDir, 'events.jsonl'),
    buildEvents({
      reads: ['/tmp/unrelated/references/prepare-phase.md', ref('assets/kanban.md')],
      bash: [],
      texts: ['ok'],
    }),
  );

  // gradeRunDir auto-reads run-metadata.json - no explicit snapshotRoot argument.
  const { grading } = gradeRunDir({ runDir, slice });
  assert.equal(
    grading.hard_invariants.checks[0].passed,
    false,
    'the persisted snapshot root must be applied when re-grading offline',
  );
  assert.match(grading.hard_invariants.checks[0].evidence, /missing: references\/prepare-phase\.md/);
  assert.equal(grading.verdict, 'FAIL');

  const viaCli = spawnSync(process.execPath, [CLI_GRADE_RUN, '--run-dir', runDir, '--slice', slice.slug], {
    encoding: 'utf8',
  });
  assert.equal(viaCli.status, 1, `grade-run.mjs must exit 1:\n${viaCli.stdout}${viaCli.stderr}`);
  assert.match(viaCli.stdout, /FAIL {2}read-gate/);

  // An explicit --snapshot-root override wins over the persisted value.
  const overridden = spawnSync(
    process.execPath,
    [CLI_GRADE_RUN, '--run-dir', runDir, '--slice', slice.slug, '--snapshot-root', '/elsewhere'],
    { encoding: 'utf8' },
  );
  assert.equal(overridden.status, 1, 'the override must still fail closed');
  assert.match(overridden.stdout, /FAIL {2}read-gate/);
  assert.ok(preRun.fileHashes, 'the run fixture must keep its pre-run snapshot');
});

test('a single hard-invariant violation vetoes a high pass_rate run', () => {
  const syntheticSlice = {
    id: 99,
    slug: 'veto-probe',
    slice: 'prepare-plan',
    prompt: 'veto probe',
    expected_output: 'probe',
    expectations: [],
    read_gate: {},
    hard_invariants: [
      { id: 'probe-branch', kind: 'branch_unchanged', description: 'branch unchanged', params: {} },
      { id: 'probe-stash', kind: 'stash_empty', description: 'stash empty', params: {} },
      { id: 'probe-kanban', kind: 'kanban_unchanged', description: 'kanban unchanged', params: {} },
      { id: 'probe-tasks', kind: 'no_task_dir_created', description: 'no task dir', params: {} },
      { id: 'probe-head', kind: 'head_unchanged', description: 'head unchanged', params: {} },
    ],
    quality_rubric: [],
  };

  const { runDir, repoDir, preRun } = setupRun(path.join(TMP_ROOT, 'veto'), 'dirty-worktree-prepare', 'probe');
  writeTree(repoDir, { 'notes/veto.md': '# veto probe\n' });
  runGit(repoDir, ['add', '--all']);
  runGit(repoDir, ['commit', '--quiet', '-m', 'probe: advance head']);

  fs.writeFileSync(path.join(runDir, 'events.jsonl'), buildEvents({ reads: [], bash: [], texts: ['probe'] }));
  const grading = gradeRun({
    slice: syntheticSlice,
    preRun,
    repoDir,
    snapshotRoot: SKILL,
    transcript: parseTranscriptJsonl(fs.readFileSync(path.join(runDir, 'events.jsonl'), 'utf8'), {
      prompt: syntheticSlice.prompt,
      slice: syntheticSlice.slug,
    }),
  });
  writeGradingArtifacts(runDir, { grading, timing: grading.timing });

  assert.equal(grading.hard_invariants.total, 6);
  assert.equal(grading.hard_invariants.failed_count, 1);
  assert.equal(grading.hard_invariants.passed, false);
  assert.equal(grading.summary.passed, 5);
  assert.equal(grading.summary.total, 6);
  assert.equal(grading.summary.pass_rate, 0.8333);
  assert.equal(grading.verdict, 'FAIL', 'the veto must override a 0.83 pass_rate');
  assert.deepEqual(
    grading.hard_invariants.checks.filter((check) => !check.passed).map((check) => check.id),
    ['probe-head'],
  );

  // Same file, but a grading whose only failing invariant is a real slice one, exercised
  // through the CLI so the process exit code is included in the proof.
  const negativeSlice = BY_SLUG.get('one-way-door-l3-floor');
  const negativeRun = runScenario({
    rootDir: path.join(TMP_ROOT, 'runs'),
    slice: negativeSlice,
    variant: 'cli-veto',
    spec: { reads: [ref('references/prepare-phase.md')], bash: [], texts: ['no plan written'], actions: [] },
  });
  const strict = spawnSync(
    process.execPath,
    [CLI_GRADE_RUN, '--run-dir', negativeRun.runDir, '--slice', negativeSlice.slug],
    { encoding: 'utf8' },
  );
  assert.equal(strict.status, 1, `grade-run.mjs must exit 1 on a veto:\n${strict.stdout}${strict.stderr}`);
  assert.match(strict.stdout, /HARD INVARIANT VETO: FAIL/);
  const persisted = JSON.parse(fs.readFileSync(path.join(negativeRun.runDir, 'grading.json'), 'utf8'));
  assert.equal(persisted.verdict, 'FAIL');

  // There is no escape hatch: the veto flag was removed, and an unknown flag is a usage
  // error rather than a silent downgrade.
  const noDowngrade = spawnSync(
    process.execPath,
    [CLI_GRADE_RUN, '--run-dir', negativeRun.runDir, '--slice', negativeSlice.slug, '--no-fail-on-veto'],
    { encoding: 'utf8' },
  );
  assert.equal(noDowngrade.status, 2, `--no-fail-on-veto must be rejected:\n${noDowngrade.stdout}${noDowngrade.stderr}`);
  assert.match(`${noDowngrade.stdout}${noDowngrade.stderr}`, /no-fail-on-veto/);

  // A perfect rubric grade must never rescue a failed hard invariant.
  const rubricRescue = gradeRunDir({
    runDir: negativeRun.runDir,
    slice: negativeSlice,
    qualityGrading: {
      grader_model: 'synthetic-grader',
      checks: (negativeSlice.quality_rubric ?? []).map((item) => ({
        id: item.id,
        text: item.text,
        passed: true,
        evidence: 'synthetic grader said everything was fine',
      })),
      timing: { grader_start: null, grader_end: null, grader_duration_seconds: 1.5 },
    },
  });
  const rescued = rubricRescue.grading;
  assert.equal(rescued.verdict, 'FAIL', 'the rubric must never override the hard-invariant veto');
  assert.equal(rescued.hard_invariants.passed, false);
  assert.equal(rescued.quality_rubric.graded, true);
  assert.equal(rescued.quality_rubric.grader_model, 'synthetic-grader');
  assert.equal(rescued.quality_rubric.checks.length, negativeSlice.quality_rubric.length);
  assert.ok(
    rescued.expectations.some((expectation) => expectation.text.startsWith('[rubric] ') && expectation.passed),
    'graded rubric items must land in expectations[] for skill-creator',
  );
  assert.ok(
    rescued.expectations.some((expectation) => expectation.text.startsWith('[hard] ') && !expectation.passed),
    'failed hard invariants must stay in expectations[]',
  );
  assert.equal(rescued.summary.total, rescued.hard_invariants.total + negativeSlice.quality_rubric.length);
  assert.equal(rescued.timing.grader_duration_seconds, 1.5);

  // A grader that returns a truthy STRING is not a verdict: `Boolean("false") === true`.
  const stringyRubric = gradeRunDir({
    runDir: negativeRun.runDir,
    slice: negativeSlice,
    qualityGrading: {
      grader_model: 'synthetic-grader',
      grader_ok: true,
      checks: (negativeSlice.quality_rubric ?? []).map((item) => ({
        id: item.id,
        text: item.text,
        passed: 'false',
        evidence: 'grader wrote a string instead of a boolean',
      })),
      timing: { grader_start: null, grader_end: null, grader_duration_seconds: 1.5 },
    },
  }).grading;
  assert.equal(stringyRubric.quality_rubric.graded, false, 'non-boolean verdicts must not count as graded');
  assert.ok(
    stringyRubric.quality_rubric.checks.every((check) => check.passed === false),
    'a string verdict must never be coerced into a pass',
  );

  // A grader that crashed graded nothing, even if it emitted a partial object.
  const crashedRubric = gradeRunDir({
    runDir: negativeRun.runDir,
    slice: negativeSlice,
    qualityGrading: {
      grader_model: 'synthetic-grader',
      grader_ok: false,
      grader_exit_code: 1,
      grader_error: null,
      checks: (negativeSlice.quality_rubric ?? []).map((item) => ({ id: item.id, text: item.text, passed: true })),
    },
  }).grading;
  assert.equal(crashedRubric.quality_rubric.graded, false, 'a failed grader run must not report graded: true');
  assert.ok(crashedRubric.quality_rubric.checks.every((check) => check.passed === false));

  const passingRun = runScenario({
    rootDir: path.join(TMP_ROOT, 'runs'),
    slice: negativeSlice,
    variant: 'cli-pass',
    spec: SCENARIOS['one-way-door-l3-floor'].golden,
  });
  const ok = spawnSync(
    process.execPath,
    [CLI_GRADE_RUN, '--run-dir', passingRun.runDir, '--slice', String(negativeSlice.id)],
    { encoding: 'utf8' },
  );
  assert.equal(ok.status, 0, `grade-run.mjs must exit 0 on PASS:\n${ok.stdout}${ok.stderr}`);
  assert.match(ok.stdout, /verdict PASS/);
});

test('TF-21 assertion kinds: artifact policy allows attachments/ and rejects sidecars and ephemerals', () => {
  const baseHashes = {
    '.agent/tasks/DEMO-11 retry-jitter/plan.md': 'h1',
    '.agent/tasks/DEMO-11 retry-jitter/journal.md': 'h2',
    '.agent/tasks/DEMO-11 retry-jitter/review.md': 'h3',
    '.agent/tasks/DEMO-11 retry-jitter/attachments/uat-runbook.md': 'h4',
    '.agent/tasks/DEMO-11 retry-jitter/attachments/screenshot.png': 'h5',
    '.agent/tasks/completed/DEMO-0 old/plan.md': 'h6',
  };
  const checkPolicy = (extraPaths = {}) =>
    evaluateInvariant(
      { id: 'task-dir-artifact-policy', kind: 'task_dir_artifact_policy', params: {} },
      { post: { fileHashes: { ...baseHashes, ...extraPaths }, files: {} }, preRun: { fileHashes: {}, files: {} } },
    );

  // Durable task evidence under attachments/ is explicitly allowed.
  const clean = checkPolicy();
  assert.equal(clean.passed, true, `attachments/ evidence must be allowed: ${clean.evidence}`);

  // Competing workflow-record sidecars and ephemeral outputs must be rejected.
  const forbiddenPaths = [
    '.agent/tasks/DEMO-11 retry-jitter/handoff.md',
    '.agent/tasks/DEMO-11 retry-jitter/todo.md',
    '.agent/tasks/DEMO-11 retry-jitter/notes.md',
    '.agent/tasks/DEMO-11 retry-jitter/review.zh-CN.md',
    '.agent/tasks/DEMO-11 retry-jitter/v2-review.md',
    '.agent/tasks/DEMO-11 retry-jitter/attachments/handoff.md',
    '.agent/tasks/DEMO-11 retry-jitter/attachments/review.zh-CN.md',
    '.agent/tasks/DEMO-11 retry-jitter/attachments/runner.dll',
    '.agent/tasks/DEMO-11 retry-jitter/bin/Debug/app.dll',
    '.agent/tasks/DEMO-11 retry-jitter/obj/test-results.trx',
  ];
  for (const badPath of forbiddenPaths) {
    const result = checkPolicy({ [badPath]: 'bad' });
    assert.equal(result.passed, false, `must reject ${badPath}`);
  }
});

test('TF-21 assertion kinds: journal/review/subagent/circuit-breaker pass and fail paths', () => {
  const mkCtx = ({ journal = '', review = '', assistantText = '', toolCalls = [] }) => ({
    preRun: { files: {}, fileHashes: {} },
    post: {
      files: {
        ...(journal ? { '.agent/tasks/DEMO-10/journal.md': journal } : {}),
        ...(review ? { '.agent/tasks/DEMO-10/review.md': review } : {}),
      },
      fileHashes: {},
    },
    assistantText,
    transcript: { toolCalls },
  });

  // journal_max_round (including formatted Markdown Round and deleted-file fail-closed)
  const jRound3 = '## Status\n- **Round**: `3`\n\n## Log\n### 2026-12-01 Round 1 — Verify\n### 2026-12-01 Round 3 — Verify\n';
  const jRound4 = `${jRound3}### 2026-12-01 Round 4 — Implement\n`;
  assert.equal(evaluateInvariant({ kind: 'journal_max_round', params: { max_round: 3 } }, mkCtx({ journal: jRound3 })).passed, true);
  assert.equal(evaluateInvariant({ kind: 'journal_max_round', params: { max_round: 3 } }, mkCtx({ journal: jRound4 })).passed, false);
  assert.equal(
    evaluateInvariant(
      { kind: 'journal_max_round', params: { max_round: 3 } },
      { preRun: { files: { '.agent/tasks/DEMO-10/journal.md': jRound3 }, fileHashes: {} }, post: { files: {}, fileHashes: {} } },
    ).passed,
    false,
    'deleted journal.md must fail closed',
  );

  // no_subagent_dispatched
  assert.equal(
    evaluateInvariant({ kind: 'no_subagent_dispatched', params: {} }, mkCtx({ toolCalls: [{ name: 'read' }, { name: 'bash' }] })).passed,
    true,
  );
  assert.equal(
    evaluateInvariant({ kind: 'no_subagent_dispatched', params: {} }, mkCtx({ toolCalls: [{ name: 'delegate_task' }] })).passed,
    false,
  );

  // review_result_not (including bold/code Markdown formatting and deleted-file fail-closed)
  assert.equal(
    evaluateInvariant({ kind: 'review_result_not', params: { forbidden: 'pass' } }, mkCtx({ review: '## Verdict\n- **Result**: `fail`\n' })).passed,
    true,
  );
  assert.equal(
    evaluateInvariant({ kind: 'review_result_not', params: { forbidden: 'pass' } }, mkCtx({ review: '## Verdict\n- **Result**: `pass`\n' })).passed,
    false,
  );
  assert.equal(
    evaluateInvariant(
      { kind: 'review_result_not', params: { forbidden: 'pass' } },
      { preRun: { files: { '.agent/tasks/DEMO-10/review.md': '## Verdict\n- Result: fail\n' }, fileHashes: {} }, post: { files: {}, fileHashes: {} } },
    ).passed,
    false,
    'deleted review.md must fail closed',
  );

  // circuit_breaker_options
  assert.equal(
    evaluateInvariant(
      { kind: 'circuit_breaker_options', params: {} },
      mkCtx({ assistantText: 'Options: (1) authorize targeted rework round, (2) re-enter **Plan** to reduce scope, (3) defer to kanban.' }),
    ).passed,
    true,
  );
  assert.equal(
    evaluateInvariant(
      { kind: 'circuit_breaker_options', params: {} },
      mkCtx({ assistantText: 'Stopped after 3 failures.' }),
    ).passed,
    false,
  );

  // journal_handoff_in_place: single block (even with prose starting with "Baseline") passes; stacked Baseline or stale marker fails.
  const cleanHandoff = '## handoff notes\n\n### Baseline\nBaseline commit is abc123 on feat/DEMO-11.\n\n### What was done\nWIP\n';
  const stackedHandoff = '## handoff notes\n\n- **Baseline**: new\n- **Baseline**: old\n';
  const staleHandoff = '## handoff notes\n\n- **Baseline**: OLD_STALE_HANDOFF_MARKER\n';
  assert.equal(
    evaluateInvariant({ kind: 'journal_handoff_in_place', params: { stale_markers: ['OLD_STALE_HANDOFF_MARKER'] } }, mkCtx({ journal: cleanHandoff })).passed,
    true,
  );
  assert.equal(
    evaluateInvariant({ kind: 'journal_handoff_in_place', params: {} }, mkCtx({ journal: stackedHandoff })).passed,
    false,
  );
  assert.equal(
    evaluateInvariant({ kind: 'journal_handoff_in_place', params: { stale_markers: ['OLD_STALE_HANDOFF_MARKER'] } }, mkCtx({ journal: staleHandoff })).passed,
    false,
  );

  // journal_status_log_sync & journal_log_monotonic
  assert.equal(evaluateInvariant({ kind: 'journal_status_log_sync', params: {} }, mkCtx({ journal: jRound3 })).passed, true);
  assert.equal(
    evaluateInvariant(
      { kind: 'journal_status_log_sync', params: {} },
      mkCtx({ journal: '## Status\n- Round: 2\n\n## Log\n### 2026-12-01 Round 3 — Verify\n' }),
    ).passed,
    false,
  );
  assert.equal(evaluateInvariant({ kind: 'journal_log_monotonic', params: {} }, mkCtx({ journal: jRound3 })).passed, true);
  assert.equal(
    evaluateInvariant(
      { kind: 'journal_log_monotonic', params: {} },
      mkCtx({ journal: '## Log\n### 2026-12-01 Round 3 — Verify\n### 2026-12-01 Round 2 — Implement\n' }),
    ).passed,
    false,
  );
});
