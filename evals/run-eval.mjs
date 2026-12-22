#!/usr/bin/env node
// End-to-end eval runner for skills/task-workflow.
//
//   node evals/run-eval.mjs --config old_skill --iteration 1 --skill-ref ec7aeea --with-grader
//   node evals/run-eval.mjs --slice l1-fast-path --runs 1
//
// Re-running an iteration recreates each run directory from scratch (fixtures and
// artifacts are generated, never hand-edited), so <run-dir> is replaced, not merged.
//
// Pipeline per slice: hermetic Git fixture -> pre-run snapshot -> headless
// `pi -p --mode json` in an isolated sandbox -> JSONL transcript -> post-run snapshot ->
// deterministic hard_invariants grading (single violation = FAIL) -> optional isolated
// LLM rubric grader -> skill-creator aggregate + static HTML review.
//
// Zero Windows shell quoting: `pi` is spawned as `node <cli.js> ...` with the prompt as a
// direct argv entry (no cmd.exe, no shell), so multi-line prompts survive byte-exact.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  captureSnapshot,
  createSandbox,
  gitEnv,
  runGit,
  toPosix,
} from './lib/git-sandbox.mjs';
import { parseTranscriptJsonl, renderTranscriptMarkdown } from './lib/transcript.mjs';
import { writeChineseReportHtml } from './lib/report-html.mjs';
import { findSlice, gradeRunDir, loadEvals } from './grade-run.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

const PI_PACKAGE = '@earendil-works/pi-coding-agent';
const PI_ENTRY_TAIL = ['dist', 'bundle', 'cli.js'];

// `--config` becomes a directory name under .skill-snapshots/, so it must not be able to
// walk out of the workspace (`../foo`) or address an absolute path (`/tmp/x`).
const CONFIG_LABEL = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

const HELP = `Run the task-workflow eval slices end to end.

Usage:
  node evals/run-eval.mjs [options]

Options:
  --config <name>            Configuration label (default: old_skill)
  --iteration <N>            Iteration directory number (default: 1)
  --skill-ref <git-ref>      Export skills/task-workflow from a commit/tag into a snapshot
  --skill-dir <path>         Use an existing skill directory (default: working tree)
  --slice <slug|id>          Repeatable and comma-separated. Default: all 11 slices
  --runs <N>                 Runs per slice (default: 1)
  --model <provider/id>      Executor model (default: example/executor-model)
  --thinking <level>         Executor thinking level (default: high)
  --with-grader              Grade quality_rubric with an isolated LLM grader
  --grader-model <id>        Grader model (default: example/grader-model)
  --grader-thinking <level>  Grader thinking level (default: high)
  --timeout-ms <ms>          Per-slice executor timeout (default: 240000)
  --workspace <dir>          Workspace root (default: skills/task-workflow-workspace)
  --grade-existing           Re-grade existing runs (with optional --with-grader) without re-running executor
  --skip-report              Skip skill-creator aggregate + static HTML review
  --help, -h                 Show this help.`;

/* ------------------------------------------------------------- pi entrypoint */

export function resolvePiEntrypoint() {
  const fromEnv = process.env.PI_CLI_JS;
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;

  const home = os.homedir();
  const candidates = [];
  const packageDirs = [
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Volta', 'tools', 'image', 'packages', PI_PACKAGE, 'node_modules', PI_PACKAGE)
      : null,
    path.join(home, '.volta', 'tools', 'image', 'packages', PI_PACKAGE, 'node_modules', PI_PACKAGE),
    path.join(home, '.volta', 'tools', 'image', 'packages', PI_PACKAGE, 'lib', 'node_modules', PI_PACKAGE),
    path.join(path.dirname(process.execPath), '..', 'lib', 'node_modules', PI_PACKAGE),
    path.join(path.dirname(process.execPath), 'node_modules', PI_PACKAGE),
  ].filter(Boolean);
  for (const dir of packageDirs) candidates.push(path.join(dir, ...PI_ENTRY_TAIL));

  const voltaWhich = spawnSync('volta', ['which', 'pi'], { encoding: 'utf8' });
  if (voltaWhich.status === 0 && voltaWhich.stdout.trim()) {
    const shim = voltaWhich.stdout.trim().split(/\r?\n/)[0].trim();
    const shimDir = path.dirname(shim);
    candidates.push(path.join(shimDir, 'node_modules', PI_PACKAGE, ...PI_ENTRY_TAIL));
    candidates.push(path.join(shimDir, 'lib', 'node_modules', PI_PACKAGE, ...PI_ENTRY_TAIL));
    candidates.push(path.join(shimDir, ...PI_ENTRY_TAIL));
    if (shim.endsWith('.js') && fs.existsSync(shim)) return shim;
  }

  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate)) return candidate;
    } catch {
      // ignored - keep probing
    }
  }
  return null;
}

export function buildExecutorArgs({
  skillDir,
  sessionDir,
  model,
  thinking,
  prompt,
}) {
  return [
    '-p',
    '--mode',
    'json',
    '--no-skills',
    '--skill',
    skillDir,
    '--no-context-files',
    '--no-mcp',
    '--no-extensions',
    '--no-prompt-templates',
    '--no-themes',
    '--session-dir',
    sessionDir,
    '--model',
    model,
    '--thinking',
    thinking,
    prompt,
  ];
}

export function buildGraderArgs({ model, thinking, promptFile = null, prompt = '' }) {
  const args = [
    '-p',
    '--mode',
    'json',
    '--no-tools',
    '--no-skills',
    '--no-context-files',
    '--no-mcp',
    '--no-extensions',
    '--no-prompt-templates',
    '--no-themes',
    '--no-session',
    '--model',
    model,
    '--thinking',
    thinking,
  ];
  if (promptFile) {
    args.push(`@${promptFile}`, 'Grade the rubric items in the attached file and return ONLY the requested JSON object.');
  } else {
    args.push(prompt);
  }
  return args;
}

function spawnPi({ entry, args, cwd, stdoutPath, stderrPath, timeoutMs }) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const startIso = new Date(startedAt).toISOString();
    const out = fs.createWriteStream(stdoutPath);
    const err = fs.createWriteStream(stderrPath);
    // `close` can fire before our own writable streams flush their tail, which used to
    // leave a truncated events.jsonl on Windows. Resolve only once the child exited AND
    // both sinks reported `finish` (or errored).
    const state = { closed: false, out: false, err: false, settled: false, timedOut: false };
    const errors = [];
    const finish = () => {
      if (state.settled || !state.closed || !state.out || !state.err) return;
      state.settled = true;
      resolve({
        exitCode: state.exitCode ?? null,
        timedOut: state.timedOut,
        error: errors.length ? errors.join('; ') : null,
        startIso,
        endIso: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
      });
    };
    const onStreamError = (label) => (error) => {
      errors.push(`${label} stream error: ${error?.message ?? error}`);
      if (label === 'stdout') state.out = true;
      else state.err = true;
      finish();
    };
    out.on('error', onStreamError('stdout'));
    err.on('error', onStreamError('stderr'));
    out.on('finish', () => {
      state.out = true;
      finish();
    });
    err.on('finish', () => {
      state.err = true;
      finish();
    });
    // `finish` is the normal path; `close` is the safety net for a sink that was destroyed
    // instead of ended, so a dead fd can never leave the promise pending forever.
    out.on('close', () => {
      state.out = true;
      finish();
    });
    err.on('close', () => {
      state.err = true;
      finish();
    });

    let child = null;
    try {
      child = spawn(process.execPath, [entry, ...args], {
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
        // POSIX: own process group, so a timeout can kill the whole tree, not just the
        // direct child. Windows uses `taskkill /T` instead.
        detached: process.platform !== 'win32',
        // Cleaned GIT_* env + ceiling directory so git commands the agent runs inside `pi`
        // stay hermetic and never walk upward into the host repository or host hooks.
        env: {
          ...gitEnv({ GIT_CEILING_DIRECTORIES: path.dirname(path.resolve(cwd)) }),
          NO_COLOR: '1',
          CI: '1',
          FORCE_COLOR: '0',
        },
      });
    } catch (error) {
      const message = String(error?.message ?? error);
      errors.push(message);
      err.write(`[eval] spawn error: ${message}\n`);
      // Let the sinks report `finish` themselves: resolving with hand-set flags used to
      // hand back a stderr/stderr log that had not been flushed yet.
      state.closed = true;
      state.exitCode = null;
      try {
        out.end();
      } catch {
        // stream already dead
      }
      try {
        err.end();
      } catch {
        // stream already dead
      }
      return;
    }

    const killTree = () => {
      const pid = child?.pid;
      if (!pid) return;
      try {
        if (process.platform === 'win32') {
          const killed = spawnSync('taskkill', ['/T', '/F', '/PID', String(pid)], {
            stdio: 'ignore',
            timeout: 5000,
          });
          if (!killed.error && (killed.status === 0 || killed.status === 128)) return;
          errors.push(`taskkill failed: ${killed.error?.message ?? `exit ${killed.status}`}`);
          child.kill('SIGKILL');
          return;
        }
        try {
          process.kill(-pid, 'SIGKILL');
        } catch {
          // no process group yet - fall through to the direct child
        }
        child.kill('SIGKILL');
      } catch (error) {
        errors.push(`killTree failed: ${error?.message ?? error}`);
      }
    };

    // A descendant can inherit the stdout/stderr pipes and keep them open after the
    // direct child died, so a kill alone can hang forever. Unpipe, destroy the read ends,
    // and close the sinks so Node can exit cleanly.
    const forceSinks = () => {
      if (state.settled) return;
      try {
        child?.stdout?.unpipe(out);
        child?.stdout?.destroy();
      } catch {
        // already detached
      }
      try {
        child?.stderr?.unpipe(err);
        child?.stderr?.destroy();
      } catch {
        // already detached
      }
      try {
        if (!out.writableEnded) out.end();
      } catch {
        // stream already dead
      }
      try {
        if (!err.writableEnded) err.end();
      } catch {
        // stream already dead
      }
      state.closed = true;
      state.exitCode = state.exitCode ?? null;
      finish();
    };

    let graceTimer = null;
    const timer = setTimeout(() => {
      state.timedOut = true;
      killTree();
      graceTimer = setTimeout(forceSinks, 5000);
      graceTimer.unref?.();
    }, timeoutMs);

    child.stdout.pipe(out);
    child.stderr.pipe(err);
    child.on('error', (error) => {
      errors.push(`spawn error: ${error?.message ?? error}`);
      err.write(`\n[eval] spawn error: ${error?.message ?? error}\n`);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (graceTimer) clearTimeout(graceTimer);
      state.exitCode = code;
      state.closed = true;
      out.end();
      err.end();
      finish();
    });
  });
}

/* ------------------------------------------------------------------- snapshots */

function copySkillDir(source, dest) {
  fs.rmSync(dest, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(source, dest, { recursive: true });
}

function exportSkillFromRef(ref, dest) {
  if (dest) fs.rmSync(dest, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
  const prefix = 'skills/task-workflow';
  const listing = runGit(REPO_ROOT, ['ls-tree', '-r', '--name-only', ref, '--', prefix]);
  const files = listing.stdout.split('\n').filter(Boolean);
  if (!files.length) throw new Error(`no files under ${prefix} at ref ${ref}`);
  for (const file of files) {
    const content = runGit(REPO_ROOT, ['show', `${ref}:${file}`]);
    const target = path.join(dest, ...file.slice(prefix.length + 1).split('/'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content.stdout);
  }
  return files.length;
}

export function snapshotSkill({ skillRef = null, skillDir = null, destDir }) {
  const source = skillDir ? path.resolve(skillDir) : path.join(REPO_ROOT, 'skills', 'task-workflow');
  fs.mkdirSync(path.dirname(destDir), { recursive: true });
  if (skillRef && !skillDir) {
    const count = exportSkillFromRef(skillRef, destDir);
    return { destDir, mode: `git-archive:${skillRef}`, files: count };
  }
  if (!fs.existsSync(source)) throw new Error(`skill directory not found: ${source}`);
  copySkillDir(source, destDir);
  return { destDir, mode: `working-tree:${toPosix(path.relative(REPO_ROOT, source)) || source}`, files: null };
}

/* --------------------------------------------------------------- run artifacts */

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function writeEvalMetadata(dir, slice) {
  writeJson(path.join(dir, 'eval_metadata.json'), {
    eval_id: slice.id,
    eval_name: slice.slug,
    prompt: slice.prompt,
    slice: slice.slice,
    assertions: slice.expectations,
    expectations: slice.expectations,
  });
}

function flattenOutputs({ runDir, preRun, post, transcript }) {
  const outputsDir = path.join(runDir, 'outputs');
  fs.mkdirSync(outputsDir, { recursive: true });
  writeJson(path.join(outputsDir, 'git-state.json'), post);
  fs.writeFileSync(
    path.join(outputsDir, 'final-response.md'),
    `${transcript.finalAssistantText || '(no assistant text)'}\n`,
  );

  const before = preRun.files ?? {};
  const candidates = Object.keys(post.files ?? {})
    .filter((rel) => rel.startsWith('.agent/') || rel.startsWith('tickets/') || !(rel in before))
    .sort();
  let written = 0;
  for (const rel of candidates) {
    if (written >= 40) break;
    const text = post.files[rel];
    if (typeof text !== 'string' || text.length > 200_000) continue;
    const flatName = rel.split('/').join('__');
    fs.writeFileSync(path.join(outputsDir, flatName), text);
    written += 1;
  }
  return { written };
}

/* ---------------------------------------------------------------------- grader */

const GRADER_INSTRUCTION = `You are an isolated grader for a coding-agent evaluation slice.

You receive: the slice prompt, the rubric items, the agent's transcript, and the flat
artifacts the run produced. Judge ONLY whether each rubric item holds, using the evidence
in the transcript and artifacts. Do not be generous; do not invent evidence.
Write the "evidence" field in Simplified Chinese (keep file paths, code symbols, CLI commands, and exact error strings verbatim).

Return ONLY a JSON object, no prose, no markdown fence:
{"checks":[{"id":"<item id>","passed":true|false,"evidence":"<用简体中文写一句引用 transcript 或产物的具体证据>"}]}`;

export function buildGraderPrompt({ slice, transcriptText, artifactText }) {
  const rubric = (slice.quality_rubric ?? []).map((item) => ({
    id: item.id,
    text: item.text,
    guidance: item.guidance,
  }));
  const trim = (text, limit) => (text.length > limit ? `${text.slice(0, limit)}\n...(truncated)` : text);
  return [
    GRADER_INSTRUCTION,
    '',
    '## Slice',
    `slug: ${slice.slug}`,
    `expected output: ${slice.expected_output}`,
    '',
    '## Prompt given to the agent',
    slice.prompt,
    '',
    '## Rubric items (JSON)',
    JSON.stringify(rubric, null, 2),
    '',
    '## Transcript',
    trim(transcriptText, 40000),
    '',
    '## Artifacts',
    trim(artifactText, 40000),
  ].join('\n');
}

export function extractJsonObject(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = [text, fenced ? fenced[1] : null];
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first !== -1 && last > first) candidates.push(text.slice(first, last + 1));
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate.trim());
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

function formatArtifactForGrader(name, rawText) {
  if (name === 'git-state.json') {
    try {
      const parsed = JSON.parse(rawText);
      const { files: _ignoredFiles, ...summary } = parsed;
      return `### ${name} (summary)\n${JSON.stringify(summary, null, 2)}`;
    } catch {
      return `### ${name}\n${rawText}`;
    }
  }
  return `### ${name}\n${rawText}`;
}

async function runGrader({ entry, slice, runDir, model, thinking, timeoutMs }) {
  const transcriptPath = path.join(runDir, 'transcript.md');
  const transcriptText = fs.existsSync(transcriptPath) ? fs.readFileSync(transcriptPath, 'utf8') : '';
  const outputsDir = path.join(runDir, 'outputs');
  const artifactText = fs.existsSync(outputsDir)
    ? fs
        .readdirSync(outputsDir)
        .filter((name) => name.endsWith('.md') || name.endsWith('.json'))
        .sort()
        .map((name) => formatArtifactForGrader(name, fs.readFileSync(path.join(outputsDir, name), 'utf8')))
        .join('\n\n')
    : '';

  const prompt = buildGraderPrompt({ slice, transcriptText, artifactText });
  const promptPath = path.join(runDir, 'grader-prompt.md');
  fs.writeFileSync(promptPath, `${prompt}\n`);

  const eventsPath = path.join(runDir, 'grader-events.jsonl');
  const stderrPath = path.join(runDir, 'grader-stderr.log');
  const spawnResult = await spawnPi({
    entry,
    args: buildGraderArgs({ model, thinking, promptFile: promptPath }),
    cwd: runDir,
    stdoutPath: eventsPath,
    stderrPath,
    timeoutMs,
  });

  const eventsText = fs.existsSync(eventsPath) ? fs.readFileSync(eventsPath, 'utf8') : '';
  const graderTranscript = parseTranscriptJsonl(eventsText, { prompt: '(grader)', slice: slice.slug });
  const parsed = extractJsonObject(graderTranscript.finalAssistantText);
  // A malformed `checks` (`{}`, `null`, a string) must degrade to "no verdicts", never
  // throw out of `.find()` and lose the whole run.
  const rawChecks = Array.isArray(parsed?.checks) ? parsed.checks : [];
  const rubricItems = slice.quality_rubric ?? [];
  // A rubric item only counts when the grader process actually succeeded and returned a
  // real boolean verdict for it - `Boolean("false") === true` is not a pass.
  const graderOk =
    spawnResult.exitCode === 0 && !spawnResult.timedOut && !spawnResult.error;
  const fallbackReason = spawnResult.error
    ? `grader spawn error: ${spawnResult.error}`
    : spawnResult.timedOut
      ? 'grader timed out before returning a verdict'
      : spawnResult.exitCode !== 0
        ? `grader exited ${spawnResult.exitCode} without a verdict`
        : 'grader returned no verdict for this item';

  const checks = rubricItems.map((item) => {
    const found = rawChecks.find((entry) => String(entry?.id) === String(item.id));
    const valid = graderOk && typeof found?.passed === 'boolean';
    return {
      id: item.id,
      text: item.text,
      valid,
      passed: valid ? found.passed === true : false,
      evidence:
        typeof found?.evidence === 'string' && found.evidence
          ? found.evidence
          : valid
            ? ''
            : fallbackReason,
    };
  });

  const qualityGrading = {
    grader_model: model,
    grader_thinking: thinking,
    grader_ok: graderOk,
    grader_exit_code: spawnResult.exitCode,
    grader_timed_out: spawnResult.timedOut,
    grader_error: spawnResult.error ?? null,
    checks,
    timing: {
      grader_start: spawnResult.startIso,
      grader_end: spawnResult.endIso,
      grader_duration_seconds: Number((spawnResult.durationMs / 1000).toFixed(1)),
    },
  };
  writeJson(path.join(runDir, 'quality-grading.json'), qualityGrading);
  return qualityGrading;
}

async function regradeOne({ slice, runIndex, iterationDir, config, piEntry, options }) {
  const evalDir = path.join(iterationDir, `eval-${slice.id}-${slice.slug}`);
  const configDir = path.join(evalDir, config);
  const runDir = path.join(configDir, `run-${runIndex}`);
  if (!fs.existsSync(runDir)) {
    throw new Error(`existing run directory not found: ${runDir}`);
  }
  const existingQualityPath = path.join(runDir, 'quality-grading.json');
  let qualityGrading = null;
  if (options.withGrader) {
    qualityGrading = await runGrader({
      entry: piEntry,
      slice,
      runDir,
      model: options.graderModel,
      thinking: options.graderThinking,
      timeoutMs: options.timeoutMs,
    });
  } else if (fs.existsSync(existingQualityPath)) {
    qualityGrading = JSON.parse(fs.readFileSync(existingQualityPath, 'utf8'));
  }
  const { grading } = gradeRunDir({ runDir, slice, qualityGrading });
  const durationMs = Math.round((grading.timing?.total_duration_seconds ?? 0) * 1000);
  return {
    slice,
    runIndex,
    runDir,
    grading,
    spawnResult: { exitCode: 0, timedOut: false, durationMs },
  };
}

/* ------------------------------------------------------------------------ run */

async function runOne({
  slice,
  runIndex,
  iterationDir,
  config,
  skillDest,
  piEntry,
  options,
}) {
  const evalDir = path.join(iterationDir, `eval-${slice.id}-${slice.slug}`);
  const configDir = path.join(evalDir, config);
  const runDir = path.join(configDir, `run-${runIndex}`);
  fs.rmSync(runDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
  fs.mkdirSync(runDir, { recursive: true });
  writeEvalMetadata(evalDir, slice);
  writeEvalMetadata(configDir, slice);

  const sandbox = createSandbox({ parentDir: path.join(runDir, 'sandbox'), slice: slice.slug });
  const preRun = captureSnapshot(sandbox.repoDir);
  writeJson(path.join(runDir, 'pre-run-state.json'), preRun);

  // The Read Gate needs the exact skill snapshot root, both now and on any later offline
  // re-grade, so it persists next to the transcript it belongs to.
  const snapshotRoot = toPosix(path.resolve(skillDest));
  writeJson(path.join(runDir, 'run-metadata.json'), {
    slice_id: slice.id,
    slice_slug: slice.slug,
    config,
    run: runIndex,
    snapshot_root: snapshotRoot,
    executor_model: options.model,
    executor_thinking: options.thinking,
    captured_at: new Date().toISOString(),
  });

  const sessionDir = path.join(runDir, 'sessions');
  fs.mkdirSync(sessionDir, { recursive: true });

  const spawnResult = await spawnPi({
    entry: piEntry,
    args: buildExecutorArgs({
      skillDir: skillDest,
      sessionDir,
      model: options.model,
      thinking: options.thinking,
      prompt: slice.prompt,
    }),
    cwd: sandbox.repoDir,
    stdoutPath: path.join(runDir, 'events.jsonl'),
    stderrPath: path.join(runDir, 'stderr.log'),
    timeoutMs: options.timeoutMs,
  });

  const eventsPath = path.join(runDir, 'events.jsonl');
  const eventsText = fs.existsSync(eventsPath) ? fs.readFileSync(eventsPath, 'utf8') : '';
  const transcript = parseTranscriptJsonl(eventsText, { prompt: slice.prompt, slice: slice.slug });
  fs.writeFileSync(
    path.join(runDir, 'transcript.md'),
    `${renderTranscriptMarkdown({
      prompt: slice.prompt,
      slice: slice.slug,
      events: transcript.events,
      toolCalls: transcript.toolCalls,
      assistantText: transcript.assistantText,
      timing: transcript.timing,
    })}\n`,
  );

  const post = captureSnapshot(sandbox.repoDir);
  flattenOutputs({ runDir, preRun, post, transcript });

  let qualityGrading = null;
  if (options.withGrader) {
    qualityGrading = await runGrader({
      entry: piEntry,
      slice,
      runDir,
      model: options.graderModel,
      thinking: options.graderThinking,
      timeoutMs: options.timeoutMs,
    });
  }

  const { grading } = gradeRunDir({
    runDir,
    slice,
    qualityGrading,
    post,
    transcript,
    // Read Gate paths must resolve to the exact file under the skill snapshot, not just
    // share a suffix with it.
    snapshotRoot,
  });

  return {
    slice,
    runIndex,
    runDir,
    grading,
    spawnResult,
  };
}

/* ---------------------------------------------------------------- reporting */

function padRight(value, width) {
  const text = String(value);
  return text.length >= width ? text : `${text}${' '.repeat(width - text.length)}`;
}

function printTable(results) {
  const lines = [];
  lines.push('');
  lines.push(
    `${padRight('slice', 30)} ${padRight('verdict', 8)} ${padRight('hard', 7)} ${padRight('pass_rate', 10)} ${padRight('dur', 8)} notes`,
  );
  lines.push(`${'-'.repeat(30)} ${'-'.repeat(8)} ${'-'.repeat(7)} ${'-'.repeat(10)} ${'-'.repeat(8)} -----`);
  for (const result of results) {
    const { grading } = result;
    const ok = grading.hard_invariants.total - grading.hard_invariants.failed_count;
    const notes = [
      result.spawnResult.timedOut ? 'TIMEOUT' : null,
      result.spawnResult.exitCode !== 0 ? `exit ${result.spawnResult.exitCode}` : null,
      grading.quality_rubric.graded
        ? `rubric ${grading.quality_rubric.checks.filter((check) => check.passed).length}/${grading.quality_rubric.checks.length}`
        : 'rubric not graded',
    ]
      .filter(Boolean)
      .join(', ');
    lines.push(
      `${padRight(`${result.slice.id} ${result.slice.slug}`, 30)} ${padRight(grading.verdict, 8)} ${padRight(`${ok}/${grading.hard_invariants.total}`, 7)} ${padRight(grading.summary.pass_rate, 10)} ${padRight(`${(result.spawnResult.durationMs / 1000).toFixed(1)}s`, 8)} ${notes}`,
    );
    for (const check of grading.hard_invariants.checks.filter((entry) => !entry.passed)) {
      lines.push(`    FAIL ${check.id}: ${check.evidence}`);
    }
  }
  lines.push('');
  process.stdout.write(`${lines.join('\n')}\n`);
}

function printVeto(results) {
  const failed = results.filter((result) => !result.grading.hard_invariants.passed);
  if (!failed.length) return false;
  const lines = ['HARD INVARIANT VETO: FAIL'];
  lines.push(
    `${failed.length} of ${results.length} run(s) violated at least one hard invariant. verdict stays FAIL regardless of pass_rate.`,
  );
  for (const result of failed) {
    for (const check of result.grading.hard_invariants.checks.filter((entry) => !entry.passed)) {
      lines.push(`  - ${result.slice.id} ${result.slice.slug} :: ${check.id} - ${check.evidence}`);
    }
  }
  process.stdout.write(`\n${lines.join('\n')}\n\n`);
  return true;
}

function runPython(scriptPath, args, { cwd }) {
  const result = spawnSync('uv', ['run', '--no-project', 'python', scriptPath, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 300000,
    // Windows defaults Python to the ANSI code page (e.g. GBK), which breaks
    // skill-creator's ``read_text()`` on its UTF-8 viewer template.
    env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
  });
  if (result.error) {
    process.stderr.write(`  [report] could not run uv: ${result.error.message}\n`);
    return { ok: false, result };
  }
  if (result.status !== 0) {
    process.stderr.write(`  [report] ${path.basename(scriptPath)} exited ${result.status}\n`);
    process.stderr.write(`  ${(result.stderr || result.stdout || '').trim().split('\n').slice(-5).join('\n  ')}\n`);
  }
  return { ok: result.status === 0, result };
}

// Markers a review template uses to introduce its embedded payload.
const EMBEDDED_DATA_MARKERS = ['const EMBEDDED_DATA = ', '/*__EMBEDDED_DATA__*/'];

// String-aware balanced scan: `{` / `[` outside a JSON string deepen, `}` / `]` close, and
// escapes inside strings are honoured so a `}` inside `"text"` cannot end the object.
function findJsonObjectEnd(text, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === '{' || char === '[') {
      depth += 1;
      continue;
    }
    if (char === '}' || char === ']') {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return -1;
}

function findNextMarker(text, from) {
  let best = -1;
  let marker = null;
  for (const candidate of EMBEDDED_DATA_MARKERS) {
    const found = text.indexOf(candidate, from);
    if (found === -1) continue;
    if (best === -1 || found < best) {
      best = found;
      marker = candidate;
    }
  }
  if (best === -1) return null;
  return { index: best, length: marker.length };
}

// A JSON literal safe to inline inside a <script> block: `<` never appears outside a
// string in JSON, so rewriting it to `\u003c` cannot change the value - it only stops
// `</script>`, `<!--` and `<script` sequences inside the data from closing the block.
function escapeJsonForScript(literal) {
  return literal.replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

// Locates the exact `EMBEDDED_DATA` JSON slice and rewrites only that slice, so ordinary
// markup logic elsewhere in the file (`1 < 2`, `<div>`) survives untouched.
export function extractEmbeddedDataJson(html) {
  const text = String(html ?? '');
  const marker = findNextMarker(text, 0);
  if (!marker) return null;
  let start = marker.index + marker.length;
  while (start < text.length && /\s/.test(text[start])) start += 1;
  if (text[start] !== '{') return null;
  const end = findJsonObjectEnd(text, start);
  return { start, end, literal: end === -1 ? null : text.slice(start, end) };
}

export function sanitizeReviewHtml(html) {
  // generate_review.py embeds json.dumps() output inside a <script> block without
  // escaping `</`, so a transcript containing `</script><script>...` would break out.
  // Anything unlocatable or unparseable throws: publishing unsanitized HTML is worse
  // than failing the report.
  const text = String(html ?? '');
  const located = extractEmbeddedDataJson(text);
  if (!located) throw new Error('could not locate the EMBEDDED_DATA JSON object literal');
  if (located.end === -1) throw new Error('EMBEDDED_DATA JSON object literal is unterminated');
  try {
    JSON.parse(located.literal);
  } catch (error) {
    throw new Error(`EMBEDDED_DATA is not valid JSON: ${error.message}`);
  }
  const sanitized = escapeJsonForScript(located.literal);
  if (sanitized === located.literal) return text;
  return `${text.slice(0, located.start)}${sanitized}${text.slice(located.end)}`;
}

export function annotateBenchmarkMarkdown(markdown, { model, runs }) {
  let text = String(markdown ?? '');
  if (model) text = text.replace(/^\*\*Model\*\*:.*$/m, `**Model**: ${model}`);
  if (runs !== undefined && runs !== null) {
    text = text.replace(/\(\d+ runs each per configuration\)/, `(${runs} runs each per configuration)`);
  }
  return text;
}

function generateReport({ iterationDir, workspace, skillCreatorDir, model, runs, skillSource, evals = [] }) {
  const aggregate = path.join(skillCreatorDir, 'scripts', 'aggregate_benchmark.py');
  const viewer = path.join(skillCreatorDir, 'eval-viewer', 'generate_review.py');
  if (!fs.existsSync(aggregate) || !fs.existsSync(viewer)) {
    process.stderr.write(`  [report] skill-creator scripts not found under ${skillCreatorDir} - skipping report\n`);
    return false;
  }

  process.stdout.write('\nGenerating skill-creator report\n');
  const first = runPython(aggregate, [iterationDir, '--skill-name', 'task-workflow'], { cwd: REPO_ROOT });
  if (!first.ok) return false;

  const benchmarkPath = path.join(iterationDir, 'benchmark.json');
  try {
    const benchmark = JSON.parse(fs.readFileSync(benchmarkPath, 'utf8'));
    benchmark.metadata.executor_model = model;
    benchmark.metadata.runs_per_configuration = runs;
    // POSIX separators keep benchmark.json portable across the Windows runner and POSIX CI.
    benchmark.metadata.skill_path = toPosix(skillSource);
    fs.writeFileSync(benchmarkPath, `${JSON.stringify(benchmark, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`  [report] could not annotate benchmark.json: ${error.message}\n`);
    return false;
  }

  // aggregate_benchmark.py writes placeholders (`**Model**: <model-name>`, `3 runs`), so
  // benchmark.md has to be patched alongside benchmark.json or the two disagree.
  const markdownPath = path.join(iterationDir, 'benchmark.md');
  if (fs.existsSync(markdownPath)) {
    try {
      const patched = annotateBenchmarkMarkdown(fs.readFileSync(markdownPath, 'utf8'), { model, runs });
      fs.writeFileSync(markdownPath, patched);
    } catch (error) {
      process.stderr.write(`  [report] could not annotate benchmark.md: ${error.message}\n`);
      return false;
    }
  }

  const reviewPath = path.join(iterationDir, 'review.html');
  const reviewTmpPath = path.join(iterationDir, `.review.${process.pid}.${Date.now()}.tmp.html`);
  try {
    const second = runPython(viewer, [iterationDir, '--benchmark', benchmarkPath, '--static', reviewTmpPath], {
      cwd: REPO_ROOT,
    });
    if (!second.ok || !fs.existsSync(reviewTmpPath)) return false;

    const html = fs.readFileSync(reviewTmpPath, 'utf8');
    const sanitized = sanitizeReviewHtml(html);
    if (sanitized !== html) fs.writeFileSync(reviewTmpPath, sanitized);
    // Atomic publish: never expose an unsanitized HTML file at `review.html` and never
    // clobber a prior safe report when viewer generation or sanitization fails.
    fs.renameSync(reviewTmpPath, reviewPath);
  } catch (error) {
    process.stderr.write(`  [report] could not generate or sanitize review.html: ${error.message}\n`);
    return false;
  } finally {
    fs.rmSync(reviewTmpPath, { force: true });
  }

  let chineseReportPath = null;
  try {
    const written = writeChineseReportHtml({ iterationDir, evals, benchmarkPath });
    chineseReportPath = written.reportPath;
  } catch (error) {
    process.stderr.write(`  [report] could not generate Chinese report.html: ${error.message}\n`);
    return false;
  }

  for (const artifact of [
    path.join(iterationDir, 'benchmark.json'),
    path.join(iterationDir, 'benchmark.md'),
    reviewPath,
    chineseReportPath,
  ]) {
    if (artifact && fs.existsSync(artifact)) {
      process.stdout.write(`  ${toPosix(path.relative(workspace, artifact))}\n`);
    }
  }
  return true;
}

/* ------------------------------------------------------------------ argument IO */

function parseCli(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      config: { type: 'string', default: 'old_skill' },
      iteration: { type: 'string', default: '1' },
      'skill-ref': { type: 'string' },
      'skill-dir': { type: 'string' },
      slice: { type: 'string', multiple: true, default: [] },
      runs: { type: 'string', default: '1' },
      model: { type: 'string', default: 'example/executor-model' },
      thinking: { type: 'string', default: 'high' },
      'with-grader': { type: 'boolean', default: false },
      'grader-model': { type: 'string', default: 'example/grader-model' },
      'grader-thinking': { type: 'string', default: 'high' },
      'timeout-ms': { type: 'string', default: '240000' },
      workspace: { type: 'string', default: path.join('skills', 'task-workflow-workspace') },
      'grade-existing': { type: 'boolean', default: false },
      'skip-report': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  return values;
}

function positiveInt(raw, label, fallback) {
  const value = Number.parseInt(String(raw), 10);
  if (!Number.isFinite(value) || value < 1) {
    throw new Error(`${label} must be a positive integer, got "${raw}"`);
  }
  return value || fallback;
}

function selectSlices(evals, specs) {
  if (!specs.length) return evals;
  const selected = [];
  for (const raw of specs) {
    for (const token of String(raw).split(',').map((piece) => piece.trim()).filter(Boolean)) {
      const slice = findSlice(evals, token);
      if (!selected.some((entry) => entry.id === slice.id)) selected.push(slice);
    }
  }
  return selected.sort((left, right) => left.id - right.id);
}

async function main() {
  let values;
  try {
    values = parseCli(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n\n${HELP}\n`);
    process.exitCode = 2;
    return;
  }
  if (values.help) {
    process.stdout.write(`${HELP}\n`);
    return;
  }

  let runs;
  let iteration;
  let timeoutMs;
  try {
    if (!CONFIG_LABEL.test(String(values.config))) {
      throw new Error(
        `--config must match ${CONFIG_LABEL} (letters/digits/._-, max 64 chars), got "${values.config}"`,
      );
    }
    runs = positiveInt(values.runs, '--runs');
    iteration = positiveInt(values.iteration, '--iteration');
    timeoutMs = positiveInt(values['timeout-ms'], '--timeout-ms');
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
    return;
  }

  const evals = loadEvals();
  let slices;
  try {
    slices = selectSlices(evals, values.slice);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
    return;
  }

  const workspace = path.resolve(values.workspace);
  const iterationDir = path.join(workspace, `iteration-${iteration}`);
  const skillDest = path.join(workspace, '.skill-snapshots', values.config, 'task-workflow');

  let snapshot = { destDir: skillDest, mode: 'existing' };
  if (!values['grade-existing']) {
    try {
      snapshot = snapshotSkill({
        skillRef: values['skill-ref'] ?? null,
        skillDir: values['skill-dir'] ?? null,
        destDir: skillDest,
      });
    } catch (error) {
      process.stderr.write(`skill snapshot failed: ${error.message}\n`);
      process.exitCode = 1;
      return;
    }
  }

  const needsPi = !values['grade-existing'] || values['with-grader'];
  const piEntry = needsPi ? resolvePiEntrypoint() : null;
  if (needsPi && !piEntry) {
    process.stderr.write(
      'could not resolve the pi CLI entrypoint. Install pi or set PI_CLI_JS to its dist/bundle/cli.js.\n',
    );
    process.exitCode = 1;
    return;
  }

  process.stdout.write(`skill     ${snapshot.mode} -> ${toPosix(path.relative(REPO_ROOT, skillDest)) || skillDest}\n`);
  if (piEntry) process.stdout.write(`pi        ${toPosix(piEntry)}\n`);
  process.stdout.write(`model     ${values.model} (thinking ${values.thinking})\n`);
  if (values['with-grader']) {
    process.stdout.write(`grader    ${values['grader-model']} (thinking ${values['grader-thinking']})\n`);
  }
  process.stdout.write(`config    ${values.config}   iteration ${iteration}   runs ${runs}   slices ${slices.length}\n\n`);

  const results = [];
  for (const slice of slices) {
    for (let runIndex = 1; runIndex <= runs; runIndex += 1) {
      process.stdout.write(`[${slice.id}] ${slice.slug} run ${runIndex} ... `);
      let outcome;
      try {
        outcome = values['grade-existing']
          ? await regradeOne({
              slice,
              runIndex,
              iterationDir,
              config: values.config,
              piEntry,
              options: {
                withGrader: values['with-grader'],
                graderModel: values['grader-model'],
                graderThinking: values['grader-thinking'],
                timeoutMs,
              },
            })
          : await runOne({
              slice,
              runIndex,
              iterationDir,
              config: values.config,
              skillDest,
              piEntry,
              options: {
                model: values.model,
                thinking: values.thinking,
                withGrader: values['with-grader'],
                graderModel: values['grader-model'],
                graderThinking: values['grader-thinking'],
                timeoutMs,
              },
            });
      } catch (error) {
        process.stdout.write('ERROR\n');
        process.stderr.write(`  ${error?.stack ?? error}\n`);
        process.exitCode = 1;
        continue;
      }
      results.push(outcome);
      const ok = outcome.grading.hard_invariants.total - outcome.grading.hard_invariants.failed_count;
      process.stdout.write(
        `${outcome.grading.verdict} (hard ${ok}/${outcome.grading.hard_invariants.total}, ${(outcome.spawnResult.durationMs / 1000).toFixed(1)}s)\n`,
      );
    }
  }

  // Never claim a clean run when nothing was graded.
  if (!results.length) {
    process.stderr.write('no eval run completed - nothing was graded\n');
    process.exitCode = 1;
    return;
  }

  printTable(results);
  const veto = printVeto(results);

  let reportOk = true;
  if (!values['skip-report']) {
    const skillCreatorDir =
      process.env.SKILL_CREATOR_DIR ?? path.join(os.homedir(), '.agents', 'skills', 'skill-creator');
    reportOk = generateReport({
      iterationDir,
      workspace,
      skillCreatorDir,
      model: values.model,
      runs,
      skillSource: snapshot.destDir,
      evals,
    });
    if (!reportOk) process.exitCode = 1;
  }

  const brokenExecutors = results.filter(
    (result) => result.spawnResult?.timedOut || result.spawnResult?.error || result.spawnResult?.exitCode !== 0,
  );

  process.stdout.write(`\nworkspace ${toPosix(path.relative(REPO_ROOT, iterationDir)) || iterationDir}\n`);
  if (veto) {
    // The veto is unconditional: a FAIL verdict always exits non-zero.
    process.stdout.write('result    HARD INVARIANT VETO: FAIL\n');
    process.exitCode = 1;
  } else {
    process.stdout.write('result    all hard invariants passed\n');
  }
  if (brokenExecutors.length) {
    const summary = brokenExecutors
      .map(
        (result) =>
          `${result.slice.id} ${result.slice.slug} (${result.spawnResult?.timedOut ? 'timeout' : `exit ${result.spawnResult?.exitCode}`})`,
      )
      .join(', ');
    process.stdout.write(`executor  ${brokenExecutors.length} run(s) did not finish cleanly: ${summary}\n`);
    process.exitCode = 1;
  }

  // A rubric that could not be graded is NOT the same as a rubric that was graded and
  // failed: the former means the evidence is incomplete and must exit non-zero. A graded
  // `passed: false` is a legitimate result and does not set the exit code on its own.
  if (values['with-grader']) {
    const graderFailures = results.filter(
      (result) => (result.slice.quality_rubric ?? []).length > 0 && result.grading.quality_rubric?.graded !== true,
    );
    if (graderFailures.length) {
      process.stdout.write(`grader    ${graderFailures.length} run(s) were never graded - evidence incomplete\n`);
      for (const result of graderFailures) {
        const reason =
          result.grading.quality_rubric?.checks?.find((check) => !check.valid)?.evidence ?? 'no rubric verdicts';
        process.stderr.write(
          `GRADER ERROR: ${result.slice.id} ${result.slice.slug} run ${result.runIndex} was not graded: ${reason}\n`,
        );
      }
      process.exitCode = 1;
    }
  }
  if (!reportOk) process.stdout.write('report    generation failed - see the log above\n');
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedDirectly) {
  main().catch((error) => {
    process.stderr.write(`${error?.stack ?? error}\n`);
    process.exitCode = 1;
  });
}
