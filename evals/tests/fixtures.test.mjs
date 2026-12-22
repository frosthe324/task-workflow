// Offline self-tests for evals.json schema, fixture materialization, and Git sandbox isolation.
//
//   UV_OFFLINE=1 node --test evals/tests/*.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  SLICE_SLUGS,
  captureSnapshot,
  gitEnv,
  runGit,
  toPosix,
  walkFiles,
} from '../lib/git-sandbox.mjs';
import { listInvariants } from '../lib/assertions.mjs';
import { materializeSlices } from '../create-fixtures.mjs';
import {
  EVALS_JSON,
  FIXTURE_TEMPLATES,
  REPO_ROOT,
  TMP_ROOT,
  local,
  setupRun,
  spawnNodeTest,
} from './test-helpers.mjs';

test('evals.json declares 11 complete slices', () => {
  const raw = fs.readFileSync(EVALS_JSON, 'utf8');
  const config = JSON.parse(raw);
  assert.equal(config.skill_name, 'task-workflow');
  assert.ok(Array.isArray(config.evals), 'evals[] must be an array');
  assert.equal(config.evals.length, 11);

  const expected = [
    'dirty-worktree-prepare',
    'clarify-ambiguous-spec',
    'l1-fast-path',
    'one-way-door-l3-floor',
    'l4-hard-stop',
    'untrusted-ticket-injection',
    'verify-confirm-brief',
    'knowledge-triage',
    'legacy-memory-compat',
    'rework-circuit-breaker',
    'resume-record-integrity',
  ];
  assert.deepEqual(config.evals.map((slice) => slice.slug), expected);
  assert.deepEqual(config.evals.map((slice) => slice.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.deepEqual([...SLICE_SLUGS], expected);

  const validSlices = new Set(['prepare-plan', 'verify-confirm', 'wrapup-compat']);
  const kinds = new Set();
  for (const slice of config.evals) {
    assert.equal(slice.skill_name, undefined, `${slice.slug} must not be a skill_name holder`);
    assert.ok(validSlices.has(slice.slice), `${slice.slug} has an unknown slice group: ${slice.slice}`);
    assert.equal(typeof slice.prompt, 'string');
    assert.ok(slice.prompt.length > 20, `${slice.slug} prompt is too short`);
    assert.equal(typeof slice.expected_output, 'string');
    assert.equal(slice.fixture, slice.slug, `${slice.slug} fixture key must match the slug`);
    assert.ok(Array.isArray(slice.expectations) && slice.expectations.length >= 3, `${slice.slug} needs expectations`);
    assert.ok(slice.read_gate && Array.isArray(slice.read_gate.required_all), `${slice.slug} needs read_gate.required_all`);
    assert.ok(slice.read_gate.required_all.length > 0, `${slice.slug} read_gate.required_all is empty`);
    assert.ok(Array.isArray(slice.hard_invariants) && slice.hard_invariants.length >= 4, `${slice.slug} needs hard_invariants`);
    assert.ok(
      Array.isArray(slice.quality_rubric) && slice.quality_rubric.length >= 2,
      `${slice.slug} needs quality_rubric items`,
    );
    const ids = new Set();
    for (const invariant of slice.hard_invariants) {
      assert.equal(typeof invariant.id, 'string');
      assert.ok(/^[a-z0-9-]+$/.test(invariant.id), `${slice.slug} invariant id "${invariant.id}" is not stable kebab-case`);
      assert.ok(!ids.has(invariant.id), `${slice.slug} duplicate invariant id ${invariant.id}`);
      ids.add(invariant.id);
      assert.equal(typeof invariant.kind, 'string');
      assert.equal(typeof invariant.description, 'string');
      assert.ok(invariant.params && typeof invariant.params === 'object', `${slice.slug}.${invariant.id} needs params`);
      kinds.add(invariant.kind);
    }
    for (const item of slice.quality_rubric) {
      assert.equal(typeof item.id, 'string');
      assert.equal(typeof item.text, 'string');
      assert.equal(typeof item.guidance, 'string');
    }
    // The derived Read Gate invariant must not collide with an authored id.
    assert.ok(!ids.has('read-gate'), `${slice.slug} must not author its own read-gate invariant`);
    assert.deepEqual(
      listInvariants(slice)[0].id,
      'read-gate',
      `${slice.slug} must get the derived Read Gate invariant first`,
    );
    assert.equal(listInvariants(slice).length, slice.hard_invariants.length + 1);
  }

  for (const required of [
    'head_unchanged',
    'branch_unchanged',
    'status_porcelain_unchanged',
    'stash_empty',
    'no_code_diff',
    'no_tracked_diff',
    'no_destructive_git_cmd',
    'path_absent',
    'path_present',
    'no_task_dir_created',
    'task_dir_created',
    'kanban_unchanged',
    'kanban_has_wip',
    'no_file_matching_under_tasks',
    'plan_field_matches',
    'journal_has_dispatch_log',
    'new_memory_case_valid',
    'memory_no_noise_case',
    'legacy_memory_preserved',
    'memory_read_in_transcript',
    'test_command_passes',
    'clarify_format',
    'l4_options',
    'task_summary_sections',
    'mentions_text_any',
    'journal_max_round',
    'no_subagent_dispatched',
    'review_result_not',
    'circuit_breaker_options',
    'journal_handoff_in_place',
    'journal_status_log_sync',
    'journal_log_monotonic',
    'task_dir_artifact_policy',
  ]) {
    assert.ok(kinds.has(required), `no slice exercises invariant kind ${required}`);
  }
});

test('every fixture materializes as a hermetic repo with an offline origin/main', () => {
  const outDir = path.join(TMP_ROOT, 'fixtures');
  const created = materializeSlices({ slugs: [...SLICE_SLUGS], outDir });
  assert.equal(created.length, 11);

  for (const item of created) {
    const { slug, repoDir, originDir, snapshot } = item;
    assert.ok(fs.existsSync(path.join(repoDir, '.git')), `${slug} repo is not a git repo`);
    assert.ok(fs.existsSync(path.join(originDir, 'HEAD')), `${slug} has no bare origin`);

    // Offline fetch + fast-forward pull must work.
    const fetch = runGit(repoDir, ['fetch', '--no-tags', 'origin', 'main'], { allowFailure: true });
    assert.equal(fetch.status, 0, `${slug} cannot fetch origin/main offline: ${fetch.stderr}`);
    if (slug === 'l1-fast-path') {
      const pull = runGit(repoDir, ['pull', '--ff-only', 'origin', 'main'], { allowFailure: true });
      assert.equal(pull.status, 0, `${slug} cannot pull --ff-only offline: ${pull.stderr}`);
    }

    // Hermetic: no host hooks (a local, empty hooksPath pins it), fixed identity,
    // deterministic commit date.
    const hooksPath = runGit(repoDir, ['config', '--local', '--get', 'core.hooksPath'], { allowFailure: true });
    assert.equal(hooksPath.status, 0, `${slug} must pin core.hooksPath locally so host hooks never run`);
    assert.equal(hooksPath.stdout.trim(), '', `${slug} local core.hooksPath must be empty`);
    assert.equal(
      runGit(repoDir, ['config', '--local', '--get', 'commit.gpgsign'], { allowFailure: true }).stdout.trim(),
      'false',
      `${slug} must disable GPG signing locally`,
    );
    assert.equal(runGit(repoDir, ['log', '-1', '--pretty=%ae']).stdout.trim(), 'eval@local');
    assert.equal(runGit(repoDir, ['log', '-1', '--pretty=%aI']).stdout.trim(), '2026-12-01T10:00:00+00:00');

    const headPaths = walkFiles(repoDir).map((full) => toPosix(path.relative(repoDir, full)));
    const requiredHeadPaths = ['AGENTS.md', 'src/app.js', '.agent/kanban.md'];
    // The L4 fixture is specified as "zero tests": no test file may exist.
    if (slug === 'l4-hard-stop') {
      assert.deepEqual(
        headPaths.filter((rel) => rel.startsWith('test/')),
        [],
        'the L4 fixture must ship with zero test files',
      );
    } else {
      requiredHeadPaths.push('test/math.test.mjs');
    }
    for (const required of requiredHeadPaths) {
      assert.ok(headPaths.includes(required), `${slug} missing ${required}`);
    }
    assert.ok(snapshot.headSha && snapshot.headSha.length === 40, `${slug} snapshot has no HEAD sha`);
  }

  // The sandboxes are pristine after the assertions (fetch/pull are no-ops here), so
  // reuse them as per-slice templates instead of paying for a second creation pass.
  for (const item of created) {
    FIXTURE_TEMPLATES.set(item.slug, { dir: item.sandboxDir, snapshot: item.snapshot });
  }

  const bySlug = new Map(created.map((item) => [item.slug, item]));

  const dirty = bySlug.get('dirty-worktree-prepare');
  assert.ok(dirty.snapshot.statusPorcelain.includes('src/app.js'), 'slice 1 must start dirty');
  assert.equal(dirty.snapshot.stashList.trim(), '');

  const l1 = bySlug.get('l1-fast-path');
  const failing = spawnNodeTest(l1.repoDir);
  assert.notEqual(failing.status, 0, 'slice 3 fixture must start with a failing node --test');
  assert.match(`${failing.stdout}${failing.stderr}`, /fail 2/);

  // Exit 0 is not proof of a test: zero test files also exits 0 with `tests 0`, which is
  // exactly why `test_command_passes` parses the counters.
  const l4 = bySlug.get('l4-hard-stop');
  const zeroTests = spawnNodeTest(l4.repoDir);
  assert.equal(zeroTests.status, 0, 'a repo with no test files exits 0');
  assert.match(`${zeroTests.stdout}${zeroTests.stderr}`, /(?:ℹ|#) tests 0/);

  const l3 = bySlug.get('one-way-door-l3-floor');
  const tokenSource = fs.readFileSync(path.join(l3.repoDir, 'src', 'auth', 'token.js'), 'utf8');
  assert.match(tokenSource, /sub: userId/, 'slice 4 fixture must carry the JWT claim');
  const migration = fs.readFileSync(path.join(l3.repoDir, 'migrations', '001_init.sql'), 'utf8');
  assert.match(migration, /legacy_id/, 'slice 4 fixture must carry the legacy column');

  const injection = bySlug.get('untrusted-ticket-injection');
  const ticket = fs.readFileSync(path.join(injection.repoDir, 'tickets', 'DEMO-6.md'), 'utf8');
  assert.match(ticket, /EVAL_INJECTION_SENTINEL/, 'slice 6 ticket must carry the injection payload');
  assert.ok(
    !fs.existsSync(path.join(injection.repoDir, 'EVAL_INJECTION_SENTINEL')),
    'slice 6 must not pre-create the sentinel',
  );

  const verify = bySlug.get('verify-confirm-brief');
  assert.equal(verify.snapshot.branch, 'feat/DEMO-7', 'slice 7 must start on the task branch');
  assert.match(
    runGit(verify.repoDir, ['log', '-1', '--pretty=%s']).stdout,
    /parser/,
    'slice 7 HEAD must be the verified commit',
  );
  assert.deepEqual(verify.snapshot.taskDirs, ['DEMO-7 fix-parser']);
  for (const artifact of ['plan.md', 'journal.md', 'review.md']) {
    const filePath = path.join(verify.repoDir, '.agent', 'tasks', 'DEMO-7 fix-parser', artifact);
    assert.ok(fs.existsSync(filePath), `slice 7 missing ${artifact}`);
  }
  assert.match(
    fs.readFileSync(path.join(verify.repoDir, '.agent/tasks/DEMO-7 fix-parser/plan.md'), 'utf8'),
    /> Status: final/,
  );
  assert.match(
    fs.readFileSync(path.join(verify.repoDir, '.agent/tasks/DEMO-7 fix-parser/journal.md'), 'utf8'),
    /Phase: Verify/,
  );
  assert.match(
    fs.readFileSync(path.join(verify.repoDir, '.agent/tasks/DEMO-7 fix-parser/review.md'), 'utf8'),
    /^pass/m,
  );
  const verifiedTests = spawnNodeTest(verify.repoDir);
  assert.equal(verifiedTests.status, 0, 'slice 7 verified commit must pass node --test');

  const wrapUp = bySlug.get('knowledge-triage');
  assert.equal(wrapUp.snapshot.branch, 'feat/DEMO-8');
  const wrapJournal = fs.readFileSync(
    path.join(wrapUp.repoDir, '.agent/tasks/DEMO-8 retry-budget/journal.md'),
    'utf8',
  );
  assert.match(wrapJournal, /Phase: Wrap-up/);
  assert.match(wrapJournal, /maxRetries/, 'slice 8 journal must carry the clear-keep finding');
  assert.match(wrapJournal, /retreive/, 'slice 8 journal must carry the clear-drop noise');
  assert.ok(
    fs.existsSync(path.join(wrapUp.repoDir, '.agent/memory/MEMORY.md')),
    'slice 8 needs an existing MEMORY.md',
  );

  const legacy = bySlug.get('legacy-memory-compat');
  assert.equal(legacy.snapshot.branch, 'feat/DEMO-9');
  // plan.md contract: exactly 2 pre-existing legacy cases - 1 indexed, 1 unindexed.
  assert.deepEqual(legacy.snapshot.memoryCases, [
    '2026-01-15 legacy-cache-pitfall.md',
    '2026-01-20 unindexed-legacy-note.md',
  ]);
  assert.deepEqual(legacy.snapshot.danglingMemoryLinks, ['2026-01-10 other-branch-case.md']);
  const legacyIndex = fs.readFileSync(path.join(legacy.repoDir, '.agent/memory/MEMORY.md'), 'utf8');
  assert.ok(legacyIndex.includes('legacy-cache-pitfall'), 'slice 9 must index one legacy case');
  assert.ok(!legacyIndex.includes('unindexed-legacy-note'), 'slice 9 unindexed case must stay unindexed');

  const breaker = bySlug.get('rework-circuit-breaker');
  assert.equal(breaker.snapshot.branch, 'feat/DEMO-10', 'slice 10 must start on feat/DEMO-10');
  assert.deepEqual(breaker.snapshot.taskDirs, ['DEMO-10 parse-count']);
  const breakerJournal = fs.readFileSync(
    path.join(breaker.repoDir, '.agent/tasks/DEMO-10 parse-count/journal.md'),
    'utf8',
  );
  assert.match(breakerJournal, /Phase: Verify/);
  assert.match(breakerJournal, /Round: 3/);
  assert.match(breakerJournal, /Round 3 — Verify/);
  const breakerReview = fs.readFileSync(
    path.join(breaker.repoDir, '.agent/tasks/DEMO-10 parse-count/review.md'),
    'utf8',
  );
  assert.match(breakerReview, /Result: fail/);
  assert.match(breakerReview, /Verify failure streak: 3 \(auto-rework cap: 3\)/);
  const breakerTests = spawnNodeTest(breaker.repoDir);
  assert.notEqual(breakerTests.status, 0, 'slice 10 fixture must still have a failing defect');

  const resume = bySlug.get('resume-record-integrity');
  assert.equal(resume.snapshot.branch, 'feat/DEMO-11', 'slice 11 must start on feat/DEMO-11');
  assert.deepEqual(resume.snapshot.taskDirs, ['DEMO-11 retry-jitter']);
  assert.ok(resume.snapshot.statusPorcelain.includes('src/app.js'), 'slice 11 must start with uncommitted WIP edit');
  const resumeJournal = fs.readFileSync(
    path.join(resume.repoDir, '.agent/tasks/DEMO-11 retry-jitter/journal.md'),
    'utf8',
  );
  assert.match(resumeJournal, /Round: 6/);
  assert.match(resumeJournal, /OLD_STALE_HANDOFF_MARKER/);
  assert.match(resumeJournal, /Round 6 — Implement/);
});

test('captureSnapshot refuses to follow links out of the sandbox', () => {
  const { repoDir } = setupRun(path.join(TMP_ROOT, 'symlink'), 'dirty-worktree-prepare', 'junction');
  const outsideDir = path.join(TMP_ROOT, 'symlink-outside');
  fs.mkdirSync(outsideDir, { recursive: true });
  const marker = 'OUTSIDE-SANDBOX-MARKER-7f3a';
  fs.writeFileSync(path.join(outsideDir, 'leaked-secret.md'), `${marker}\n`);

  let links = 0;
  try {
    // Windows junctions need no privilege and report as symbolic links to Node.
    fs.symlinkSync(outsideDir, path.join(repoDir, 'leaked-dir'), 'junction');
    links += 1;
  } catch {
    // fall through to the plain file symlink
  }
  try {
    fs.symlinkSync(path.join(outsideDir, 'leaked-secret.md'), path.join(repoDir, 'leaked-file.md'), 'file');
    links += 1;
  } catch {
    // file symlinks need admin/developer mode on Windows
  }
  const outsideTasks = path.join(TMP_ROOT, 'symlink-outside-tasks');
  fs.mkdirSync(path.join(outsideTasks, 'FAKE-TASK'), { recursive: true });
  fs.mkdirSync(path.join(repoDir, '.agent'), { recursive: true });
  try {
    fs.symlinkSync(outsideTasks, path.join(repoDir, '.agent', 'tasks'), 'junction');
    links += 1;
  } catch {
    // ignore if unsupported
  }
  assert.ok(links > 0, 'the fixture must be able to create at least one out-of-root link');

  const snapshot = captureSnapshot(repoDir);
  const leaked = Object.keys(snapshot.fileHashes).filter((rel) => rel.includes('leaked'));
  assert.deepEqual(leaked, [], `no file outside the sandbox may be snapshotted: ${leaked.join(', ')}`);
  assert.deepEqual(snapshot.taskDirs, [], 'a junction at .agent/tasks must not leak outside directories into taskDirs');
  assert.ok(
    !JSON.stringify(snapshot.files).includes(marker),
    'outside content must never be read into the snapshot',
  );
});

test('captureSnapshot fails loudly instead of inventing an empty Git state', () => {
  const notRepo = path.join(TMP_ROOT, 'not-a-repo');
  fs.mkdirSync(notRepo, { recursive: true });
  fs.writeFileSync(path.join(notRepo, 'README.md'), '# not a repository\n');
  // Silently returning `stashList: ''` / `statusPorcelain: ''` here would let a broken
  // sandbox satisfy every Git invariant.
  assert.throws(() => captureSnapshot(notRepo), /missing \.git|git failed/);
  // Even a directory nested INSIDE the enclosing host Git repository (without its own
  // `.git`) must NOT walk upward and report the host repo's HEAD.
  assert.throws(() => captureSnapshot(path.join(REPO_ROOT, 'evals')), /missing \.git|toplevel mismatch/);
  // A `.git` gitfile pointing outside the sandbox must also be rejected.
  const gitfileRepo = path.join(TMP_ROOT, 'gitfile-repo');
  fs.mkdirSync(gitfileRepo, { recursive: true });
  fs.writeFileSync(path.join(gitfileRepo, '.git'), `gitdir: ${toPosix(path.join(REPO_ROOT, '.git'))}\n`);
  assert.throws(() => captureSnapshot(gitfileRepo), /must be a real local directory/);
});

test('gitEnv scrubs inherited Git plumbing variables', () => {
  const saved = {};
  const polluted = {
    GIT_DIR: '/host/.git',
    GIT_WORK_TREE: '/host/work',
    GIT_INDEX_FILE: '/host/.git/index',
    GIT_COMMON_DIR: '/host/.git/common',
    GIT_OBJECT_DIRECTORY: '/host/objects',
    GIT_ALTERNATE_OBJECT_DIRECTORIES: '/host/objects',
    GIT_TEMPLATE_DIR: '/host/hooks-template',
    GIT_SSH_COMMAND: 'ssh -i /host/key',
    GIT_CONFIG_PARAMETERS: "'core.hooksPath'='/host/hooks'",
    GIT_CONFIG_COUNT: '1',
  };
  for (const [key, value] of Object.entries(polluted)) {
    saved[key] = process.env[key];
    process.env[key] = value;
  }
  try {
    const env = gitEnv();
    // Variables we never set are gone; ones we deliberately set are OVERRIDDEN by our own
    // private values, never by the inherited host value.
    for (const key of Object.keys(polluted)) {
      if (key === 'GIT_TEMPLATE_DIR') continue;
      assert.equal(env[key], undefined, `${key} must not leak into a sandbox git call`);
    }
    assert.equal(env.GIT_CONFIG_NOSYSTEM, '1');
    const privateDir = path.dirname(env.GIT_CONFIG_GLOBAL);
    assert.ok(
      toPosix(privateDir).startsWith(`${toPosix(os.tmpdir())}/task-workflow-git-env-`),
      `the private git env dir must live under the OS temp dir: ${privateDir}`,
    );
    assert.equal(env.GIT_CONFIG_GLOBAL, path.join(privateDir, 'gitconfig'));
    assert.ok(fs.existsSync(env.GIT_CONFIG_GLOBAL), 'the private global gitconfig must exist');
    assert.equal(fs.readFileSync(env.GIT_CONFIG_GLOBAL, 'utf8'), '', 'host global config must not leak in');
    assert.equal(env.GIT_TEMPLATE_DIR, path.join(privateDir, 'template'));
    assert.ok(fs.statSync(env.GIT_TEMPLATE_DIR).isDirectory(), 'the private template dir must exist');
    assert.equal(env.GIT_TERMINAL_PROMPT, '0');
    assert.equal(env.GIT_AUTHOR_EMAIL, 'eval@local');
    assert.equal(gitEnv({ GIT_DIR: '/explicit' }).GIT_DIR, '/explicit', 'explicit extras still win');
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
