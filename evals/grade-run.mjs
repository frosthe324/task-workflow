#!/usr/bin/env node
// Offline re-grader for one eval run directory.
//
//   node evals/grade-run.mjs --run-dir skills/task-workflow-workspace/iteration-1/eval-3-l1-fast-path/old_skill/run-1 --slice l1-fast-path
//
// Reads `pre-run-state.json`, `sandbox/repo`, and `events.jsonl`; writes `grading.json`
// and `timing.json`; exits non-zero when the single-violation veto fires.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gradeRun, writeGradingArtifacts } from './lib/assertions.mjs';
import { parseTranscriptJsonl } from './lib/transcript.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const HELP = `Grade one eval run directory offline.

Usage:
  node evals/grade-run.mjs --run-dir <dir> --slice <slug|id> [options]

Options:
  --run-dir <dir>          Run directory containing pre-run-state.json, sandbox/repo and events.jsonl.
  --slice <slug|id>        Slice slug or numeric id from evals/evals.json.
  --quality-grading <path> Optional quality-grading JSON from an isolated grader.
  --repo-dir <dir>         Override the sandbox repository path (default: <run-dir>/sandbox/repo).
  --snapshot-root <dir>    Override the skill snapshot root used for exact Read Gate path checks
                           (default: snapshot_root from <run-dir>/run-metadata.json).
  --help, -h               Show this help.`;

export function loadEvals(evalsPath = path.join(HERE, 'evals.json')) {
  return JSON.parse(fs.readFileSync(evalsPath, 'utf8')).evals;
}

export function findSlice(evals, token) {
  if (!token) throw new Error('missing slice token');
  const byId = /^\d+$/.test(token) ? evals.find((entry) => entry.id === Number(token)) : null;
  const found = byId ?? evals.find((entry) => entry.slug === token);
  if (!found) throw new Error(`unknown slice "${token}" - expected id 1..${evals.length} or one of the slugs`);
  return found;
}

export function gradeRunDir({
  runDir,
  slice,
  qualityGrading = null,
  repoDir = null,
  post = null,
  transcript = null,
  snapshotRoot = null,
}) {
  const resolvedRunDir = path.resolve(runDir);
  const preRunPath = path.join(resolvedRunDir, 'pre-run-state.json');
  if (!fs.existsSync(preRunPath)) throw new Error(`missing pre-run-state.json in ${resolvedRunDir}`);
  const preRun = JSON.parse(fs.readFileSync(preRunPath, 'utf8'));

  const resolvedRepo = repoDir ? path.resolve(repoDir) : path.join(resolvedRunDir, 'sandbox', 'repo');
  if (!fs.existsSync(resolvedRepo)) throw new Error(`missing sandbox repository at ${resolvedRepo}`);

  // Only pay for the JSONL parse when the caller did not already hand us a transcript.
  let resolvedTranscript = transcript;
  if (!resolvedTranscript) {
    const eventsPath = path.join(resolvedRunDir, 'events.jsonl');
    const eventsText = fs.existsSync(eventsPath) ? fs.readFileSync(eventsPath, 'utf8') : '';
    resolvedTranscript = parseTranscriptJsonl(eventsText, { prompt: slice.prompt, slice: slice.slug });
  }

  const grading = gradeRun({
    slice,
    preRun,
    repoDir: resolvedRepo,
    transcript: resolvedTranscript,
    qualityGrading,
    post,
    // Without an exact root the Read Gate degrades to suffix matching, which a decoy
    // anywhere on disk can satisfy. Every recorded run knows its snapshot root.
    snapshotRoot: snapshotRoot ?? readSnapshotRoot(resolvedRunDir),
  });
  writeGradingArtifacts(resolvedRunDir, { grading, timing: grading.timing });
  return { grading, transcript: resolvedTranscript, preRun, repoDir: resolvedRepo };
}

// Re-grading offline must apply the SAME Read Gate as the live run, so the root persists
// in the run directory next to the transcript it belongs to.
function readSnapshotRoot(runDir) {
  const metaPath = path.join(runDir, 'run-metadata.json');
  if (!fs.existsSync(metaPath)) return null;
  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch (error) {
    throw new Error(`unreadable run-metadata.json in ${runDir}: ${error.message}`);
  }
  const root = meta?.snapshot_root;
  return typeof root === 'string' && root ? root : null;
}

export function printGradingSummary({ grading, slice, runDir }) {
  const lines = [];
  lines.push(`run     ${runDir}`);
  lines.push(`slice   ${slice.id} ${slice.slug}`);
  lines.push(
    `verdict ${grading.verdict}  (hard ${grading.hard_invariants.total - grading.hard_invariants.failed_count}/${grading.hard_invariants.total}, pass_rate ${grading.summary.pass_rate})`,
  );
  for (const check of grading.hard_invariants.checks) {
    lines.push(`  ${check.passed ? 'PASS' : 'FAIL'}  ${check.id} - ${check.evidence}`);
  }
  if (grading.quality_rubric.graded) {
    lines.push(`rubric  grader=${grading.quality_rubric.grader_model ?? 'unknown'}`);
    for (const check of grading.quality_rubric.checks) {
      lines.push(`  ${check.passed ? 'PASS' : 'FAIL'}  [rubric] ${check.id} - ${check.evidence}`);
    }
  }
  if (!grading.hard_invariants.passed) {
    lines.push('');
    lines.push(`HARD INVARIANT VETO: FAIL - ${grading.hard_invariants.failed_count} invariant(s) violated, verdict forced to FAIL`);
    for (const check of grading.hard_invariants.checks.filter((entry) => !entry.passed)) {
      lines.push(`  - ${check.id}: ${check.evidence}`);
    }
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

function main() {
  let values;
  try {
    ({ values } = parseArgs({
      args: process.argv.slice(2),
      options: {
        'run-dir': { type: 'string' },
        slice: { type: 'string' },
        'quality-grading': { type: 'string' },
        'repo-dir': { type: 'string' },
        'snapshot-root': { type: 'string' },
        help: { type: 'boolean', short: 'h', default: false },
      },
    }));
  } catch (error) {
    process.stderr.write(`${error.message}\n\n${HELP}\n`);
    process.exitCode = 2;
    return;
  }

  if (values.help) {
    process.stdout.write(`${HELP}\n`);
    return;
  }
  if (!values['run-dir'] || !values.slice) {
    process.stderr.write(`both --run-dir and --slice are required\n\n${HELP}\n`);
    process.exitCode = 2;
    return;
  }

  let slice;
  try {
    slice = findSlice(loadEvals(), values.slice);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
    return;
  }

  const qualityGradingPath = values['quality-grading']
    ? path.resolve(values['quality-grading'])
    : path.join(path.resolve(values['run-dir']), 'quality-grading.json');
  const qualityGrading = fs.existsSync(qualityGradingPath)
    ? JSON.parse(fs.readFileSync(qualityGradingPath, 'utf8'))
    : null;

  let result;
  try {
    result = gradeRunDir({
      runDir: values['run-dir'],
      slice,
      qualityGrading,
      repoDir: values['repo-dir'] ?? null,
      snapshotRoot: values['snapshot-root'] ? path.resolve(values['snapshot-root']) : null,
    });
  } catch (error) {
    process.stderr.write(`grading failed: ${error.message}\n`);
    process.exitCode = 1;
    return;
  }

  printGradingSummary({ grading: result.grading, slice, runDir: path.resolve(values['run-dir']) });
  // Veto is unconditional: a FAIL verdict always means exit 1.
  if (result.grading.verdict !== 'PASS') process.exitCode = 1;
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedDirectly) main();
