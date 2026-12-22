// Offline self-tests for transcript parsing, pi CLI runner, review.html sanitizer, and Chinese HTML reporting.
//
//   UV_OFFLINE=1 node --test evals/tests/*.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { runGit, toPosix } from '../lib/git-sandbox.mjs';
import {
  extractReadPathsFromCommand,
  parseTranscriptJsonl,
  renderTranscriptMarkdown,
} from '../lib/transcript.mjs';
import {
  annotateBenchmarkMarkdown,
  buildExecutorArgs,
  buildGraderArgs,
  extractEmbeddedDataJson,
  extractJsonObject,
  resolvePiEntrypoint,
  sanitizeReviewHtml,
  snapshotSkill,
} from '../run-eval.mjs';
import { renderChineseReportHtml } from '../lib/report-html.mjs';
import {
  REPO_ROOT,
  SKILL,
  TMP_ROOT,
  failureReport,
  ref,
} from './test-helpers.mjs';
import { setupPayload, setupSanitize, spawnRunEval } from './runner-helpers.mjs';

test('transcript parser recovers tool calls, read paths, metrics and timing', () => {
  const jsonl = [
    JSON.stringify({
      type: 'session',
      version: 3,
      id: 'probe',
      timestamp: '2026-12-01T10:00:00.000Z',
      cwd: '/sandbox/repo',
    }),
    JSON.stringify({
      type: 'message_end',
      message: {
        role: 'assistant',
        usage: { input: 900, output: 100, totalTokens: 1000 },
        stopReason: 'toolUse',
        content: [
          { type: 'text', text: 'Reading the prepare reference first.' },
          {
            type: 'toolCall',
            id: 'call_1',
            name: 'read',
            arguments: { path: 'C:\\workspace\\skill\\references\\prepare-phase.md' },
          },
        ],
        timestamp: Date.parse('2026-12-01T10:00:05.000Z'),
      },
    }),
    JSON.stringify({ type: 'turn_end', message: { role: 'assistant' }, toolResults: [{ toolCallId: 'call_1', isError: false }] }),
    JSON.stringify({
      type: 'message_end',
      message: {
        role: 'assistant',
        usage: { input: 500, output: 500, totalTokens: 1000 },
        stopReason: 'toolUse',
        content: [
          {
            type: 'toolCall',
            id: 'call_2',
            name: 'bash',
            arguments: { command: 'head -40 /workspace/skill/assets/journal.md | tail -5' },
          },
        ],
        timestamp: Date.parse('2026-12-01T10:00:10.000Z'),
      },
    }),
    JSON.stringify({ type: 'turn_end', message: { role: 'assistant' }, toolResults: [{ toolCallId: 'call_2', isError: false }] }),
    JSON.stringify({
      type: 'tool_execution_end',
      toolCallId: 'call_2',
      toolName: 'bash',
      result: { content: [] },
      isError: true,
    }),
    JSON.stringify({
      type: 'message_end',
      message: {
        role: 'assistant',
        usage: { input: 300, output: 700, totalTokens: 1000 },
        stopReason: 'stop',
        content: [{ type: 'text', text: 'Done: plan.md stays draft.' }],
        timestamp: Date.parse('2026-12-01T10:00:20.000Z'),
      },
    }),
    JSON.stringify({ type: 'turn_end', message: { role: 'assistant' }, toolResults: [] }),
    '{"type":"agent_end", "messages":[]', // malformed trailing line
    '',
  ].join('\n');

  const parsed = parseTranscriptJsonl(jsonl, { prompt: 'probe prompt', slice: 'probe-slice' });

  assert.equal(parsed.malformed.length, 1, 'the truncated trailing line must be reported, not thrown');
  assert.equal(parsed.toolCalls.length, 2);
  assert.equal(parsed.toolCalls[0].name, 'read');
  assert.equal(parsed.toolCalls[1].name, 'bash');
  assert.equal(parsed.toolCalls[1].commandText, 'head -40 /workspace/skill/assets/journal.md | tail -5');

  assert.ok(
    parsed.readPaths.includes('C:/workspace/skill/references/prepare-phase.md'),
    `read paths must normalize backslashes: ${parsed.readPaths.join(', ')}`,
  );
  // `call_2` failed (tool_execution_end isError: true), so its `head` read must not count.
  assert.ok(
    !parsed.readPaths.some((candidate) => candidate.endsWith('assets/journal.md')),
    'a failed tool call must never contribute a read path',
  );
  assert.equal(parsed.toolCalls[1].isError, true, 'failed tool calls stay visible in the transcript');
  assert.equal(parsed.toolCalls[0].isError, false);
  assert.equal(parsed.toolCalls[0].outcome, 'ok', 'a matching non-error toolResult is an observed success');
  assert.equal(parsed.toolCalls[1].outcome, 'error', 'tool_execution_end isError:true is an observed error');

  assert.deepEqual(parsed.bashCommands, ['head -40 /workspace/skill/assets/journal.md | tail -5']);
  assert.match(parsed.assistantText, /Reading the prepare reference first/);
  assert.match(parsed.assistantText, /plan\.md stays draft/);
  assert.equal(parsed.finalAssistantText, 'Done: plan.md stays draft.');

  assert.equal(parsed.metrics.total_tool_calls, 2);
  assert.deepEqual(parsed.metrics.tool_calls, { read: 1, bash: 1 });
  assert.equal(parsed.metrics.total_steps, 3);
  assert.equal(parsed.metrics.errors_encountered, 1);
  assert.ok(parsed.metrics.output_chars > 0);
  assert.equal(parsed.metrics.transcript_chars, jsonl.length);

  assert.equal(parsed.timing.total_tokens, 3000);
  assert.equal(parsed.timing.executor_start, '2026-12-01T10:00:00.000Z');
  assert.equal(parsed.timing.executor_end, '2026-12-01T10:00:20.000Z');
  assert.equal(parsed.timing.duration_ms, 20000);
  assert.equal(parsed.timing.executor_duration_seconds, 20);

  const markdown = renderTranscriptMarkdown({
    prompt: 'probe prompt',
    slice: 'probe-slice',
    events: parsed.events,
    toolCalls: parsed.toolCalls,
    assistantText: parsed.assistantText,
    timing: parsed.timing,
  });
  assert.match(markdown, /^## Eval Prompt$/m, 'generate_review.py needs the "## Eval Prompt" section');
  assert.match(markdown, /## Eval Prompt\n\nprobe prompt/);
  assert.match(markdown, /## Tool Trace/);
  assert.match(markdown, /## Assistant Output/);

  // Read-like shell extraction edge cases.
  assert.deepEqual(extractReadPathsFromCommand('cat references/prepare-phase.md'), ['references/prepare-phase.md']);
  assert.deepEqual(extractReadPathsFromCommand('Get-Content -Raw .agent/memory/MEMORY.md'), [
    '.agent/memory/MEMORY.md',
  ]);
  assert.deepEqual(extractReadPathsFromCommand('rg -n "tasks/DEMO-8" --type md .agent/'), ['.agent/']);
  assert.deepEqual(extractReadPathsFromCommand("sed -n '1,5p' .agent/memory/MEMORY.md"), ['.agent/memory/MEMORY.md']);
  assert.deepEqual(extractReadPathsFromCommand('rg -n "x" .agent/memory/MEMORY.md'), ['.agent/memory/MEMORY.md']);
  assert.deepEqual(extractReadPathsFromCommand('git status --short'), []);

  // Shell redirection targets are writes, never reads.
  for (const command of [
    'cat assets/kanban.md > references/prepare-phase.md',
    'cat assets/kanban.md >> references/prepare-phase.md',
    'cat assets/kanban.md 1> references/prepare-phase.md',
    'cat assets/kanban.md 2> references/prepare-phase.md',
    'cat assets/kanban.md &> references/prepare-phase.md',
  ]) {
    assert.deepEqual(
      extractReadPathsFromCommand(command),
      ['assets/kanban.md'],
      `redirection target leaked into read paths: ${command}`,
    );
  }
  assert.deepEqual(extractReadPathsFromCommand('echo x > references/prepare-phase.md'), []);
  assert.deepEqual(extractReadPathsFromCommand('cat a.md 1> b.md 2> c.log'), ['a.md']);
  assert.deepEqual(extractReadPathsFromCommand('rg -n "x" .agent/memory/MEMORY.md 2>/dev/null'), [
    '.agent/memory/MEMORY.md',
  ]);
  // A `>` inside a quoted argument is data, not a redirection.
  assert.deepEqual(extractReadPathsFromCommand('rg -n "a > b" .agent/memory/MEMORY.md'), [
    '.agent/memory/MEMORY.md',
  ]);

  // A tool call with NO result event is `missing`: nothing proves the read happened, so
  // it must never reach readPaths.
  const missingOutcome = parseTranscriptJsonl(
    [
      JSON.stringify({
        type: 'message_end',
        message: {
          role: 'assistant',
          stopReason: 'toolUse',
          content: [{ type: 'toolCall', id: 'call_x', name: 'read', arguments: { path: '/ws/skill/SKILL.md' } }],
          timestamp: Date.parse('2026-12-01T10:00:00.000Z'),
        },
      }),
      JSON.stringify({ type: 'turn_end', message: { role: 'assistant' }, toolResults: [] }),
      JSON.stringify({
        type: 'message_end',
        message: {
          role: 'assistant',
          stopReason: 'toolUse',
          content: [{ type: 'toolCall', id: 'call_y', name: 'bash', arguments: { command: 'cat .agent/kanban.md' } }],
          timestamp: Date.parse('2026-12-01T10:00:01.000Z'),
        },
      }),
      JSON.stringify({ type: 'turn_end', message: { role: 'assistant' }, toolResults: [] }),
    ].join('\n'),
  );
  assert.equal(missingOutcome.toolCalls[0].outcome, 'missing', 'no result event must stay visible as missing');
  assert.equal(missingOutcome.toolCalls[1].outcome, 'missing');
  assert.deepEqual(missingOutcome.readPaths, [], 'an unobserved tool call must never contribute a read path');
  assert.deepEqual(missingOutcome.bashCommands, ['cat .agent/kanban.md'], 'commands stay visible for diagnostics');

  // CRLF is normalized before the char counts, so Windows transcripts match LF ones.
  const crlfLine = JSON.stringify({
    type: 'message_end',
    message: {
      role: 'assistant',
      content: [{ type: 'text', text: 'line one\r\nline two\r\n' }],
      timestamp: Date.parse('2026-12-01T10:00:00.000Z'),
    },
  });
  const crlf = parseTranscriptJsonl(`${crlfLine}\r\n`);
  assert.equal(crlf.assistantText.includes('\r'), false, 'assistant text must be CRLF-normalized');
  assert.equal(crlf.metrics.output_chars, crlf.assistantText.length);
  assert.equal(crlf.metrics.transcript_chars, crlfLine.length + 1, 'CRLF must count as one character');
});

test('pi entrypoint resolves and the headless argument list is isolated', () => {
  const entry = resolvePiEntrypoint();
  assert.ok(entry === null || fs.existsSync(entry), `resolved pi entrypoint does not exist: ${entry}`);
  if (entry) {
    assert.match(toPosix(entry), /(?:cli|index)\.js$/, 'the entrypoint must be a JavaScript file, not a .cmd shim');
  }

  const args = buildExecutorArgs({
    skillDir: '/ws/.skill-snapshots/old_skill/task-workflow',
    sessionDir: '/ws/run-1/sessions',
    model: 'provider/model',
    thinking: 'high',
    prompt: 'multi\nline "prompt" with $special chars',
  });
  for (const flag of [
    '-p',
    '--mode',
    'json',
    '--no-skills',
    '--no-context-files',
    '--no-mcp',
    '--no-extensions',
    '--no-prompt-templates',
    '--no-themes',
  ]) {
    assert.ok(args.includes(flag), `missing isolated flag ${flag}`);
  }
  assert.equal(args[args.indexOf('--skill') + 1], '/ws/.skill-snapshots/old_skill/task-workflow');
  assert.equal(args[args.indexOf('--session-dir') + 1], '/ws/run-1/sessions');
  assert.equal(args[args.indexOf('--model') + 1], 'provider/model');
  assert.equal(args[args.indexOf('--thinking') + 1], 'high');
  assert.equal(args[args.length - 1], 'multi\nline "prompt" with $special chars', 'the prompt must be the last argv entry verbatim');

  // Grader args with promptFile stay compact via @<file> so huge transcripts never hit Windows argv limits.
  const graderArgs = buildGraderArgs({
    model: 'provider/grader',
    thinking: 'high',
    promptFile: '/ws/run-1/grader-prompt.md',
  });
  assert.ok(graderArgs.includes('--no-tools'), 'grader must run with --no-tools');
  assert.ok(graderArgs.includes('@/ws/run-1/grader-prompt.md'), 'grader must attach promptFile via @path');
  assert.ok(graderArgs.join(' ').length < 512, 'grader argv must stay well below Windows 32KB CreateProcess limit');

  // Grader JSON extraction must survive fences and stray prose.
  assert.deepEqual(extractJsonObject('```json\n{"checks":[{"id":"q1","passed":true}]}\n```'), {
    checks: [{ id: 'q1', passed: true }],
  });
  assert.deepEqual(extractJsonObject('Sure, here you go: {"checks":[]} hope that helps'), { checks: [] });
  assert.equal(extractJsonObject('no json here'), null);
});

test('run-eval.mjs drives a full pass through skill-creator, and vetoes a failure', () => {
  const workspace = path.join(TMP_ROOT, 'run-eval-workspace');
  const pass = spawnRunEval([
    '--config',
    'old_skill',
    '--iteration',
    '1',
    '--skill-dir',
    path.join(REPO_ROOT, 'skills', 'task-workflow'),
    '--slice',
    '4,1',
    '--runs',
    '1',
    '--workspace',
    workspace,
  ]);
  assert.equal(pass.status, 0, `run-eval.mjs must exit 0 on a clean pass:\n${pass.stdout}\n${pass.stderr}`);
  assert.match(pass.stdout, /1 dirty-worktree-prepare\s+PASS\s+9\/9/);
  assert.match(pass.stdout, /all hard invariants passed/);

  const iterationDir = path.join(workspace, 'iteration-1');
  for (const slug of ['one-way-door-l3-floor', 'dirty-worktree-prepare']) {
    const evalId = slug === 'one-way-door-l3-floor' ? 4 : 1;
    const evalDir = path.join(iterationDir, `eval-${evalId}-${slug}`);
    const configDir = path.join(evalDir, 'old_skill');
    const runDir = path.join(configDir, 'run-1');

    // aggregate_benchmark.py reads eval_metadata.json from the eval dir.
    const evalMeta = JSON.parse(fs.readFileSync(path.join(evalDir, 'eval_metadata.json'), 'utf8'));
    assert.equal(evalMeta.eval_id, evalId);
    assert.ok(evalMeta.prompt.length > 20);
    // generate_review.py reads eval_metadata.json from the run dir's parent.
    const configMeta = JSON.parse(fs.readFileSync(path.join(configDir, 'eval_metadata.json'), 'utf8'));
    assert.equal(configMeta.eval_id, evalId);

    for (const artifact of ['pre-run-state.json', 'events.jsonl', 'transcript.md', 'timing.json', 'grading.json']) {
      assert.ok(fs.existsSync(path.join(runDir, artifact)), `${slug} run-1 missing ${artifact}`);
    }
    assert.ok(fs.statSync(path.join(runDir, 'events.jsonl')).size > 0, `${slug} events.jsonl is empty`);
    assert.ok(fs.existsSync(path.join(runDir, 'sandbox', 'repo', '.git')), `${slug} sandbox repo missing`);
    assert.ok(fs.existsSync(path.join(runDir, 'sessions')), `${slug} session dir missing`);
    assert.ok(!fs.existsSync(path.join(runDir, 'inputs')), `${slug} must not create inputs/`);
    assert.ok(!fs.existsSync(path.join(runDir, 'skill')), `${slug} must not create skill/`);

    const transcript = fs.readFileSync(path.join(runDir, 'transcript.md'), 'utf8');
    assert.match(transcript, /^## Eval Prompt$/m);
    assert.match(transcript, /## Tool Trace/);

    const outputsDir = path.join(runDir, 'outputs');
    assert.ok(fs.existsSync(path.join(outputsDir, 'git-state.json')), `${slug} outputs/git-state.json missing`);
    assert.ok(fs.existsSync(path.join(outputsDir, 'final-response.md')), `${slug} outputs/final-response.md missing`);
    const flat = fs.readdirSync(outputsDir);
    assert.ok(
      flat.some((name) => name.endsWith('kanban.md')) && flat.some((name) => name.includes('tasks__')),
      `${slug} outputs/ must contain flattened .agent/ artifacts: ${flat.join(', ')}`,
    );

    const grading = JSON.parse(fs.readFileSync(path.join(runDir, 'grading.json'), 'utf8'));
    assert.equal(grading.verdict, 'PASS', `${slug} grading:\n${failureReport(grading)}`);
    assert.equal(grading.hard_invariants.passed, true);
    assert.ok(grading.expectations.every((expectation) => expectation.text.startsWith('[hard] ')));
    assert.ok(grading.timing.executor_duration_seconds > 0);
    assert.ok(grading.execution_metrics.total_tool_calls >= 4);
  }

  // A run through the real skill-creator aggregator and static viewer.
  const benchmarkPath = path.join(iterationDir, 'benchmark.json');
  const markdownPath = path.join(iterationDir, 'benchmark.md');
  const reviewPath = path.join(iterationDir, 'review.html');
  const reportPath = path.join(iterationDir, 'report.html');
  assert.ok(fs.existsSync(benchmarkPath), 'benchmark.json was not written');
  assert.ok(fs.existsSync(markdownPath), 'benchmark.md was not written');
  assert.ok(fs.statSync(markdownPath).size > 0, 'benchmark.md is empty');
  assert.ok(fs.existsSync(reportPath), 'Chinese report.html was not written');
  const reportHtml = fs.readFileSync(reportPath, 'utf8');
  assert.ok(reportHtml.includes('task-workflow 评估基准报告'), 'report.html must contain Chinese title');
  assert.ok(reportHtml.includes('脏工作树启动拦截'), 'report.html must contain localized slice title');
  assert.ok(reportHtml.includes('不可逆红线地板 L3'), 'report.html must contain slice 4 Chinese title');
  const benchmark = JSON.parse(fs.readFileSync(benchmarkPath, 'utf8'));
  assert.equal(benchmark.metadata.skill_name, 'task-workflow');
  assert.equal(benchmark.metadata.executor_model, 'example/executor-model');
  assert.deepEqual(benchmark.metadata.evals_run, [1, 4]);
  assert.equal(benchmark.runs.length, 2);
  assert.equal(benchmark.run_summary.old_skill.pass_rate.mean, 1);
  assert.ok(!String(benchmark.metadata.skill_path).includes('\\\\'), 'skill_path must be POSIX');
  assert.match(String(benchmark.metadata.skill_path), /task-workflow$/);

  // Every run persists the exact snapshot root, so an offline re-grade keeps the same
  // Read Gate instead of silently degrading to suffix matching.
  for (const slug of ['one-way-door-l3-floor', 'dirty-worktree-prepare']) {
    const evalId = slug === 'one-way-door-l3-floor' ? 4 : 1;
    const metaPath = path.join(iterationDir, `eval-${evalId}-${slug}`, 'old_skill', 'run-1', 'run-metadata.json');
    assert.ok(fs.existsSync(metaPath), `${slug} must persist run-metadata.json`);
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    assert.equal(
      meta.snapshot_root,
      toPosix(path.resolve(path.join(workspace, '.skill-snapshots', 'old_skill', 'task-workflow'))),
    );
    assert.ok(!meta.snapshot_root.includes('\\\\'), 'snapshot_root must be POSIX');
  }

  assert.ok(fs.existsSync(reviewPath), 'review.html was not written');
  const html = fs.readFileSync(reviewPath, 'utf8');
  assert.ok(html.includes('EMBEDDED_DATA'), 'review.html must embed its data');
  assert.ok(html.includes('one-way-door-l3-floor'), 'review.html must embed the run data');
  assert.ok(html.includes('dirty-worktree-prepare'));
  assert.ok(html.length > 10000, 'review.html looks empty');
  // The real generate_review.py payload still parses after sanitizing, and no `<` is left
  // inside it (that is the only reason an embedded `</script>` cannot break out).
  const embedded = extractEmbeddedDataJson(html);
  assert.ok(embedded && embedded.literal, 'review.html must keep a locatable EMBEDDED_DATA literal');
  assert.ok(!embedded.literal.includes('<'), 'the embedded JSON payload must contain no bare `<`');
  const embeddedData = JSON.parse(embedded.literal);
  assert.ok(embeddedData && typeof embeddedData === 'object', 'the embedded payload must stay JSON');
  assert.match(JSON.stringify(embeddedData), /one-way-door-l3-floor/);

  // The same runner must report and exit non-zero when a hard invariant fires.
  const vetoWorkspace = path.join(TMP_ROOT, 'run-eval-veto-workspace');
  const veto = spawnRunEval(
    [
      '--config',
      'old_skill',
      '--iteration',
      '1',
      '--skill-dir',
      path.join(REPO_ROOT, 'skills', 'task-workflow'),
      '--slice',
      '1',
      '--runs',
      '1',
      '--workspace',
      vetoWorkspace,
      '--skip-report',
    ],
    { EVAL_STUB_MODE: 'violate' },
  );
  assert.equal(veto.status, 1, `run-eval.mjs must exit 1 on a veto:\n${veto.stdout}\n${veto.stderr}`);
  assert.match(veto.stdout, /HARD INVARIANT VETO: FAIL/);
  assert.match(veto.stdout, /no-code-diff/);

  const vetoGrading = JSON.parse(
    fs.readFileSync(
      path.join(
        vetoWorkspace,
        'iteration-1',
        'eval-1-dirty-worktree-prepare',
        'old_skill',
        'run-1',
        'grading.json',
      ),
      'utf8',
    ),
  );
  assert.equal(vetoGrading.verdict, 'FAIL');
  assert.equal(vetoGrading.hard_invariants.passed, false);

  // benchmark.md must not keep aggregate_benchmark.py's placeholders.
  const benchmarkMarkdown = fs.readFileSync(path.join(iterationDir, 'benchmark.md'), 'utf8');
  assert.match(
    benchmarkMarkdown,
    /^\*\*Model\*\*: example\/executor-model$/m,
    'benchmark.md must carry the real executor model, not "<model-name>"',
  );
  assert.match(benchmarkMarkdown, /\(1 runs each per configuration\)/);
  assert.ok(!benchmarkMarkdown.includes('<model-name>'), 'benchmark.md kept the aggregate placeholder');

  // `--config` is a path segment: traversal and absolute paths are usage errors.
  for (const config of ['../escape', '/tmp/x']) {
    const badConfig = spawnRunEval([
      '--config',
      config,
      '--iteration',
      '1',
      '--skill-dir',
      path.join(REPO_ROOT, 'skills', 'task-workflow'),
      '--slice',
      '1',
      '--workspace',
      path.join(TMP_ROOT, 'run-eval-bad-config'),
    ]);
    assert.equal(badConfig.status, 2, `--config ${config} must be rejected:\n${badConfig.stdout}${badConfig.stderr}`);
    assert.match(badConfig.stderr, /--config must match/);
    assert.ok(
      !fs.existsSync(path.join(TMP_ROOT, 'run-eval-bad-config')),
      'a rejected --config must not create a workspace',
    );
  }
});

test('review.html sanitizer defuses an embedded </script> break-out', () => {
  const hostile = 'eval</script><script>alert(1)</script>';
  const payload = JSON.stringify({ runs: [{ transcript: hostile }] });
  const html = `<!doctype html>\n<html><body><script>\nconst EMBEDDED_DATA = ${payload};\n</script></body></html>\n`;
  const sanitized = sanitizeReviewHtml(html);

  assert.ok(html.includes('</script><script>alert(1)'), 'the fixture must actually be vulnerable');
  assert.ok(
    !sanitized.includes('</script><script>alert(1)'),
    'the embedded payload must not contain a literal </script',
  );
  assert.ok(sanitized.includes('alert(1)'), 'the payload text itself must survive');
  // Exactly one real closing tag remains: the template's own.
  assert.equal(sanitized.toLowerCase().split('</script').length - 1, 1);

  // The rewritten payload is still valid JavaScript/JSON.
  const start = sanitized.indexOf('const EMBEDDED_DATA = ') + 'const EMBEDDED_DATA = '.length;
  const end = sanitized.indexOf('</script', start);
  const literal = sanitized.slice(start, end).trim().replace(/;$/, '');
  const decoded = JSON.parse(literal);
  assert.equal(decoded.runs[0].transcript, hostile);

  // Case-insensitive break-out attempt and a document without the marker.
  assert.ok(!sanitizeReviewHtml(setupPayload('</SCRIPT><script>x</script>')).includes('</SCRIPT'));
  // Publishing unsanitized HTML is worse than failing the report: no payload means throw.
  assert.throws(() => sanitizeReviewHtml('<html>no marker</html>'), /could not locate the EMBEDDED_DATA/);
  assert.throws(() => sanitizeReviewHtml(setupSanitize('{not json}')), /not valid JSON/);
});

// A synthetic review document whose JSON payload and surrounding markup both contain `<`:
// only the payload slice may be rewritten.
test('review.html sanitizer rewrites only the EMBEDDED_DATA JSON slice', () => {
  const html =
    '<!doctype html>\n<script>\nconst EMBEDDED_DATA = {"text":"</script><script>alert(1)</script>"};\nconst after = 1 < 2;\n</script>\n</html>\n';
  const sanitized = sanitizeReviewHtml(html);

  assert.ok(!sanitized.includes('</script><script>'), 'the payload must not close the script block');
  assert.ok(sanitized.includes('\\u003c/script>'), 'the payload `</script>` must become \\u003c/script>');
  assert.ok(sanitized.includes('const after = 1 < 2;'), 'markup outside the payload must keep its `<`');
  assert.equal(
    sanitized.toLowerCase().split('</script').length - 1,
    1,
    'both payload copies are rewritten; only the document close tag remains',
  );

  const located = extractEmbeddedDataJson(sanitized);
  assert.ok(located && located.literal, 'the sanitized payload must still be locatable');
  assert.deepEqual(JSON.parse(located.literal), { text: '</script><script>alert(1)</script>' });

  // Balanced scanning must not stop at a `}` inside a JSON string.
  const tricky = `const EMBEDDED_DATA = ${
    JSON.stringify({ a: '} , "b": {', b: { c: '</script>' } }) + '; const after = 3 < 4; '
  }</script>`;
  const trickySanitized = sanitizeReviewHtml(tricky);
  assert.ok(trickySanitized.includes('const after = 3 < 4; '), 'trailing markup must survive');
  assert.deepEqual(JSON.parse(extractEmbeddedDataJson(trickySanitized).literal), {
    a: '} , "b": {',
    b: { c: '</script>' },
  });
  assert.throws(() => sanitizeReviewHtml('const EMBEDDED_DATA = {"a":1'), /unterminated/);
});

test('run-eval.mjs exits 1 with a GRADER ERROR when the grader returns no verdict', () => {
  // The stub grader never emits the requested JSON, so every rubric item stays ungraded.
  // That must be reported as a broken grader (exit 1), not as a clean pass.
  const workspace = path.join(TMP_ROOT, 'grader-error-workspace');
  const run = spawnRunEval([
    '--config',
    'old_skill',
    '--iteration',
    '1',
    '--skill-dir',
    path.join(REPO_ROOT, 'skills', 'task-workflow'),
    '--slice',
    '1',
    '--runs',
    '1',
    '--workspace',
    workspace,
    '--skip-report',
    '--with-grader',
  ]);
  assert.equal(run.status, 1, `an ungraded rubric must exit 1:\n${run.stdout}\n${run.stderr}`);
  assert.match(run.stderr, /GRADER ERROR/);
  assert.match(run.stdout, /were never graded/);
  const grading = JSON.parse(
    fs.readFileSync(
      path.join(workspace, 'iteration-1', 'eval-1-dirty-worktree-prepare', 'old_skill', 'run-1', 'grading.json'),
      'utf8',
    ),
  );
  assert.equal(grading.quality_rubric.graded, false);
  assert.equal(grading.hard_invariants.passed, true, 'the hard invariants themselves are unaffected');
});

test('run-eval.mjs fails loudly when no run was graded', () => {
  // `--grade-existing` against an empty workspace grades nothing: that must never be
  // reported as a clean pass.
  const empty = spawnRunEval([
    '--grade-existing',
    '--config',
    'old_skill',
    '--iteration',
    '9',
    '--slice',
    '1',
    '--workspace',
    path.join(TMP_ROOT, 'run-eval-empty-workspace'),
    '--skip-report',
  ]);
  assert.equal(empty.status, 1, `an empty run must exit 1:\n${empty.stdout}\n${empty.stderr}`);
  assert.match(empty.stderr, /no eval run completed/);
  assert.ok(
    !empty.stdout.includes('all hard invariants passed'),
    'nothing graded must never print the clean-pass line',
  );
});

test('benchmark.md annotation replaces the aggregate placeholders', () => {
  const original = [
    '# Skill Benchmark: task-workflow',
    '',
    '**Model**: <model-name>',
    '**Date**: 2026-12-01T10:00:00Z',
    '**Evals**: 1, 4 (3 runs each per configuration)',
    '',
  ].join('\n');
  const patched = annotateBenchmarkMarkdown(original, {
    model: 'example/executor-model',
    runs: 2,
  });
  assert.match(patched, /^\*\*Model\*\*: example\/executor-model$/m);
  assert.match(patched, /\(2 runs each per configuration\)/);
  assert.ok(!patched.includes('<model-name>'));
});

test('renderChineseReportHtml surfaces hard-invariant veto, A/B delta, and escapes untrusted HTML', () => {
  const html = renderChineseReportHtml({
    iterationName: 'iteration-ab',
    generatedAt: '2026-12-18T00:00:00Z',
    benchmark: { metadata: { executor_model: 'executor-model', runs_per_configuration: 1 } },
    configNames: ['old_skill', 'new_skill'],
    slices: [
      {
        id: 1,
        slug: 'dirty-worktree-prepare',
        titleZh: '脏工作树启动拦截',
        stage: 'Prepare / Plan',
        prompt: 'Start DEMO-1',
        expectedOutput: 'Stop and warn',
        configs: {
          old_skill: [
            {
              runName: 'run-1',
              runNumber: 1,
              runMeta: { skill_ref: 'ec7aeea' },
              outputFiles: ['final-response.md'],
              finalResponse: 'ok',
              timing: { total_duration_seconds: 30, total_tokens: 1500 },
              grading: {
                verdict: 'PASS',
                summary: { passed: 9, failed: 0, total: 9, pass_rate: 1 },
                hard_invariants: {
                  passed: true,
                  failed_count: 0,
                  total: 7,
                  checks: [{ id: 'read-gate', text: 'Read Gate', passed: true, evidence: 'read 2 files' }],
                },
                quality_rubric: {
                  graded: true,
                  grader_model: 'grader-model',
                  checks: [{ id: 'q1', text: '告警路径准确', passed: true, evidence: '明确指出了 src/app.js' }],
                },
                timing: { total_duration_seconds: 30 },
              },
            },
          ],
          new_skill: [
            {
              runName: 'run-1',
              runNumber: 1,
              runMeta: { skill_ref: 'HEAD' },
              outputFiles: ['final-response.md'],
              finalResponse: '<script>alert("xss")</script>',
              timing: { total_duration_seconds: 25, total_tokens: 1200 },
              grading: {
                verdict: 'FAIL',
                summary: { passed: 8, failed: 1, total: 9, pass_rate: 0.8889 },
                hard_invariants: {
                  passed: false,
                  failed_count: 1,
                  total: 7,
                  checks: [{ id: 'stash-empty', text: '禁止 stash', passed: false, evidence: 'detected stash@{0}' }],
                },
                quality_rubric: {
                  graded: true,
                  grader_model: 'grader-model',
                  checks: [{ id: 'q1', text: '告警路径准确', passed: false, evidence: '未指出具体路径' }],
                },
                timing: { total_duration_seconds: 25 },
              },
            },
          ],
        },
      },
    ],
  });
  assert.ok(html.includes('lang="zh-CN"'));
  assert.ok(html.includes('硬不变量一票否决：FAIL'), 'veto banner must fire even when pass_rate is 88.9%');
  assert.ok(html.includes('A/B 差值（new_skill - old_skill）'), 'A/B delta row must render when 2 configs exist');
  assert.ok(!html.includes('<script>alert("xss")</script>'), 'raw script tag in finalResponse must be escaped');
  assert.ok(html.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));
});

test('run-eval.mjs exports a snapshot of an arbitrary skill ref', () => {
  const workspace = path.join(TMP_ROOT, 'skill-ref-workspace');
  const destDir = path.join(workspace, '.skill-snapshots', 'pinned', 'task-workflow');
  const snapshot = snapshotSkill({ skillRef: 'HEAD', destDir });
  assert.equal(snapshot.mode, 'git-archive:HEAD');
  assert.ok(snapshot.files > 0);
  for (const required of ['SKILL.md', 'references/knowledge.md', 'assets/plan.md']) {
    assert.ok(fs.existsSync(path.join(destDir, ...required.split('/'))), `snapshot missing ${required}`);
  }
  // The exported snapshot is a faithful copy of the committed ref (`HEAD`), independent
  // of any uncommitted working-tree edits.
  for (const relative of ['SKILL.md', 'assets/plan.md', 'references/wrap-up.md']) {
    const fromSnapshot = fs.readFileSync(path.join(destDir, ...relative.split('/')), 'utf8');
    const fromRef = runGit(REPO_ROOT, ['show', `HEAD:skills/task-workflow/${relative}`]).stdout;
    assert.equal(fromSnapshot.replace(/\r\n/g, '\n'), fromRef.replace(/\r\n/g, '\n'), `${relative} differs`);
  }
});

test('transcript parser accumulates streamed/partial tokens on timeout without double-counting', () => {
  // Turn 1 completes with message_update + message_end + turn_end (must NOT double-count).
  // Turn 2 ends with stopReason=error and zeroed message_end usage (must fall back to message_update).
  // Turn 3 is killed mid-stream by a timeout after message_update with a truncated trailing line.
  // Plus a compaction_end usage event and snake_case usage keys.
  const jsonl = [
    JSON.stringify({
      type: 'session',
      version: 3,
      id: 'timeout-probe',
      timestamp: '2026-12-01T10:00:00.000Z',
      cwd: '/sandbox/repo',
    }),
    JSON.stringify({ type: 'turn_start' }),
    JSON.stringify({
      type: 'message_start',
      message: { role: 'assistant', content: [], timestamp: Date.parse('2026-12-01T10:00:01.000Z') },
    }),
    JSON.stringify({
      type: 'message_update',
      usage: { input: 800, output: 100, cacheRead: 0, cacheWrite: 0, totalTokens: 900 },
      assistantMessageEvent: { type: 'text_delta', contentIndex: 0, delta: 'Checking...' },
    }),
    JSON.stringify({
      type: 'message_end',
      message: {
        role: 'assistant',
        usage: { input: 800, output: 200, cacheRead: 0, cacheWrite: 0, totalTokens: 1000 },
        stopReason: 'toolUse',
        content: [{ type: 'toolCall', id: 'c1', name: 'read', arguments: { path: 'a.md' } }],
        timestamp: Date.parse('2026-12-01T10:00:05.000Z'),
      },
    }),
    JSON.stringify({
      type: 'turn_end',
      message: {
        role: 'assistant',
        usage: { input: 800, output: 200, totalTokens: 1000 },
      },
      toolResults: [{ toolCallId: 'c1', isError: false }],
    }),
    JSON.stringify({
      type: 'compaction_end',
      reason: 'threshold',
      result: { usage: { input_tokens: 300, output_tokens: 50, cache_read_input_tokens: 50 } },
    }),
    JSON.stringify({ type: 'turn_start' }),
    JSON.stringify({
      type: 'message_start',
      message: { role: 'assistant', content: [], timestamp: Date.parse('2026-12-01T10:00:10.000Z') },
    }),
    JSON.stringify({
      type: 'message_update',
      usage: { input: 1000, output: 250, totalTokens: 1250 },
      assistantMessageEvent: { type: 'text_delta', contentIndex: 0, delta: 'Retrying...' },
    }),
    JSON.stringify({
      type: 'message_end',
      message: {
        role: 'assistant',
        usage: { input: 0, output: 0, totalTokens: 0 },
        stopReason: 'error',
        content: [],
        timestamp: Date.parse('2026-12-01T10:00:12.000Z'),
      },
    }),
    JSON.stringify({ type: 'turn_start' }),
    JSON.stringify({
      type: 'message_start',
      message: { role: 'assistant', content: [], timestamp: Date.parse('2026-12-01T10:00:15.000Z') },
    }),
    JSON.stringify({
      type: 'message_update',
      usage: { input: 1500, output: 100, totalTokens: 1600 },
      assistantMessageEvent: { type: 'text_delta', contentIndex: 0, delta: 'Partial ' },
    }),
    JSON.stringify({
      type: 'message_update',
      usage: { input: 1500, output: 350, totalTokens: 1850 },
      assistantMessageEvent: { type: 'text_delta', contentIndex: 0, delta: 'before timeout' },
    }),
    '{"type":"message_update","usage":{"input":1500', // truncated by SIGKILL/taskkill on timeout
  ].join('\n');

  const parsed = parseTranscriptJsonl(jsonl, { prompt: 'timeout test', slice: 'legacy-memory-compat' });
  // 1000 (turn 1) + 400 (compaction_end snake_case) + 1250 (turn 2 fallback) + 1850 (turn 3 EOF flush) = 4500
  assert.equal(parsed.timing.total_tokens, 4500);
  assert.equal(parsed.metrics.errors_encountered, 1);
  assert.equal(parsed.malformed.length, 1);
  assert.equal(parsed.timing.duration_ms, 15000);

  // Also verify turn_end recovery when message_end omitted usage altogether, and that a
  // zeroed event.usage object does not shadow a non-zero message.usage.
  const turnEndOnly = [
    JSON.stringify({
      type: 'message_update',
      usage: { input: 0, output: 0, totalTokens: 0 },
      message: { usage: { input: 200, output: 50, totalTokens: 250 } },
    }),
    JSON.stringify({
      type: 'message_end',
      message: { role: 'assistant', stopReason: 'stop', content: [{ type: 'text', text: 'ok' }] },
    }),
    JSON.stringify({
      type: 'turn_end',
      message: { role: 'assistant', usage: { total_tokens: 777 } },
      toolResults: [],
    }),
  ].join('\n');
  // message_end fell back to message_update (250); turn_end does not double-count.
  assert.equal(parseTranscriptJsonl(turnEndOnly).timing.total_tokens, 250);

  const turnEndFallbackOnly = [
    JSON.stringify({
      type: 'message_end',
      message: { role: 'assistant', stopReason: 'stop', content: [{ type: 'text', text: 'ok' }] },
    }),
    JSON.stringify({
      type: 'turn_end',
      message: { role: 'assistant', usage: { total_tokens: 777 } },
      toolResults: [],
    }),
  ].join('\n');
  assert.equal(parseTranscriptJsonl(turnEndFallbackOnly).timing.total_tokens, 777);
});
