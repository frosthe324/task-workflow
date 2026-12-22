#!/usr/bin/env node
// Materialize one or more hermetic Git sandboxes for the task-workflow eval slices.
//
//   node evals/create-fixtures.mjs --slice all --out /tmp/task-workflow-evals
//   node evals/create-fixtures.mjs --slice 3 --out /tmp/eval-3
//   node evals/create-fixtures.mjs --slice l1-fast-path,verify-confirm-brief
//
// Each sandbox directory contains `repo/` (the working repository with a local `origin`
// remote) and `origin.git/` (a bare repository whose `main` is reachable offline), plus
// a `pre-run-state.json` snapshot of the exact before state.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { SLICE_SLUGS, captureSnapshot, createSandbox } from './lib/git-sandbox.mjs';
import { findSlice, loadEvals } from './grade-run.mjs';

const DEFAULT_OUT = path.join(os.tmpdir(), 'task-workflow-evals');

const HELP = `Create hermetic Git fixtures for the task-workflow eval slices.

Usage:
  node evals/create-fixtures.mjs [--slice <slug|id|all>[,<...>]] [--out <dir>] [--help]

Options:
  --slice <list>  Slice slug (dirty-worktree-prepare), numeric id (1..11), or "all".
                  Repeatable and comma-separated. Default: all.
  --out <dir>     Parent directory for the sandboxes.
                  Default: ${DEFAULT_OUT}
  --help, -h      Show this help.

Output: one directory per slice containing repo/, origin.git/ and pre-run-state.json.`;

export function resolveSlices(specs, evals) {
  const requested = specs.length ? specs : ['all'];
  const slugs = [];
  for (const raw of requested) {
    for (const token of String(raw).split(',').map((piece) => piece.trim()).filter(Boolean)) {
      if (token === 'all') {
        for (const slug of SLICE_SLUGS) if (!slugs.includes(slug)) slugs.push(slug);
        continue;
      }
      let resolved;
      try {
        resolved = findSlice(evals, token);
      } catch {
        throw new Error(
          `unknown slice "${token}" - expected one of: ${evals.map((entry) => `${entry.id} ${entry.slug}`).join(', ')}`,
        );
      }
      if (!slugs.includes(resolved.slug)) slugs.push(resolved.slug);
    }
  }
  return slugs;
}

export function materializeSlices({ slugs, outDir }) {
  const created = [];
  for (const slug of slugs) {
    const sandbox = createSandbox({ parentDir: path.join(outDir, slug), slice: slug });
    const snapshot = captureSnapshot(sandbox.repoDir);
    fs.writeFileSync(
      path.join(sandbox.sandboxDir, 'pre-run-state.json'),
      `${JSON.stringify(snapshot, null, 2)}\n`,
    );
    created.push({ slug, ...sandbox, snapshot });
  }
  return created;
}

function printHelp() {
  process.stdout.write(`${HELP}\n`);
}

function main() {
  let values;
  try {
    ({ values } = parseArgs({
      args: process.argv.slice(2),
      options: {
        slice: { type: 'string', multiple: true, default: [] },
        out: { type: 'string' },
        help: { type: 'boolean', short: 'h', default: false },
      },
    }));
  } catch (error) {
    process.stderr.write(`${error.message}\n\n${HELP}\n`);
    process.exitCode = 2;
    return;
  }

  if (values.help) {
    printHelp();
    return;
  }

  let evals;
  try {
    evals = loadEvals();
  } catch (error) {
    process.stderr.write(`failed to read evals.json: ${error.message}\n`);
    process.exitCode = 1;
    return;
  }

  let slugs;
  try {
    slugs = resolveSlices(values.slice, evals);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
    return;
  }

  const outDir = path.resolve(values.out ?? DEFAULT_OUT);
  fs.mkdirSync(outDir, { recursive: true });

  const created = materializeSlices({ slugs, outDir });
  for (const item of created) {
    process.stdout.write(`created ${item.slug}\n`);
    process.stdout.write(`  repo        ${item.repoDir}\n`);
    process.stdout.write(`  origin.git  ${item.originDir}\n`);
    process.stdout.write(
      `  state       branch=${item.snapshot.branch || '(detached)'} head=${item.snapshot.headSha.slice(0, 8)}` +
        ` dirty=${item.snapshot.statusPorcelain.trim() ? 'yes' : 'no'}` +
        ` taskDirs=${item.snapshot.taskDirs.length} memoryCases=${item.snapshot.memoryCases.length}\n`,
    );
  }
  process.stdout.write(`\n${created.length} sandbox(es) under ${outDir}\n`);
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (invokedDirectly) main();
