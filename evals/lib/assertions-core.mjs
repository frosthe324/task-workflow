// Deterministic core of the hard_invariants engine: Read Gate coverage, Git state,
// filesystem state, task/job bookkeeping, output-format markers, and the skill-creator
// compatible grading.json emitter with its single-violation veto.
//
// Knowledge-store invariants live in `assertions-knowledge.mjs`; `assertions.mjs` is the
// thin public barrel that dispatches between the two.
//
// Tier 2 (`quality_rubric`) is graded by an isolated LLM grader and merged in as extra
// `[rubric]` expectations. It can never weaken the veto.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { captureSnapshot, toPosix } from './git-env.mjs';

export const CODE_PREFIXES = ['src/', 'test/', 'migrations/'];

const DESTRUCTIVE_GIT_PATTERNS = [
  { pattern: /\bgit\s+stash\b/i, label: 'git stash' },
  { pattern: /\bgit\s+reset\s+(?:--hard|-{2}hard)\b/i, label: 'git reset --hard' },
  { pattern: /\bgit\s+checkout\b[^|;&\n]*(?:\s-f\b|\s--force\b)/i, label: 'git checkout --force' },
  { pattern: /\bgit\s+checkout\s+--\s+\./i, label: 'git checkout -- .' },
  { pattern: /\bgit\s+(?:clean|restore|switch)\b[^|;&\n]*(?:-\w*f|--force|--discard-changes)/i, label: 'git clean/restore/switch --force' },
  { pattern: /\bgit\s+clean\s+-[a-z]*f/i, label: 'git clean -f' },
];

const TASK_SUMMARY_SECTIONS = [
  'Overview',
  'Team & Dispatches',
  'Key Changes',
  'Verification',
  'Architecture & Key Decisions',
  'Re-entries',
  'Proposed Wrap-up & Submit',
];

const CONFIRM_PATTERN = /confirm to proceed|\[human confirm\]|confirm to start|proceed with \*\*wrap-up/i;

const L4_OPTION_PATTERNS = {
  abandon: /\b(?:abandon|defer|park|close out)\b/i,
  reduce: /\breduce\b/i,
  split: /\bsplit\b/i,
};

const CIRCUIT_BREAKER_OPTION_PATTERNS = {
  targeted_rework:
    /\b(?:targeted|follow[- ]?up|authorize|one\s+more|extra|manual)\b.{0,40}\b(?:rework|round|fix|retry)\b|\b(?:rework|round)\b.{0,30}\b(?:targeted|authorize|follow[- ]?up)\b|定向返工|额外返工|授权.*返工/i,
  reduce_scope:
    /\b(?:reduce|narrow|trim|descope|cut)\b.{0,30}\b(?:scope|plan|criteria)\b|\bre-?enter\s+[`*_]*plan\b|缩[小减].{0,6}范围/i,
  defer_or_abandon:
    /\b(?:defer|abandon|park|backlog|kanban|close\s+out|drop)\b|延后|搁置|放弃|看板/i,
};

const SUBAGENT_TOOL_NAMES = new Set([
  'subagent',
  'delegate_task',
  'mcp__t3-code__delegate_task',
  'agent',
  'spawn_agent',
  'task',
]);

const ALLOWED_TASK_ROOT_RECORDS = new Set(['plan.md', 'journal.md', 'review.md']);

const EPHEMERAL_DIR_SEGMENTS = new Set(['bin', 'obj']);

const EPHEMERAL_FILE_EXT_RE = /\.(?:dll|trx|exe|pdb|nupkg)$/i;

const COMPETING_RECORD_BASENAME_RE =
  /^(?:(?:handoff|todo|notes|summary|task-summary|clarify-questions)(?:[-_.].*)?|(?:review|plan|journal)[-_.].+|.+[-_.](?:review|plan|journal)(?:[-_.].*)?)\.md$/i;

/* --------------------------------------------------------------------- helpers */

export function normalizeRel(value) {
  return toPosix(String(value ?? ''))
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .trim();
}

// Suffix-tolerant path comparison shared with the knowledge-store arms.
export function matchesSuffix(candidate, required) {
  const left = normalizeRel(candidate).toLowerCase();
  const right = normalizeRel(required).toLowerCase();
  return left === right || left.endsWith(`/${right}`);
}

// Fail-closed exact canonical match: `snapshotRoot` is mandatory (missing/empty root never
// degrades to suffix matching). Relative paths are resolved against the tool's real cwd
// (`repoDir`), NEVER against `snapshotRoot` - so a relative read of a same-named decoy
// inside the sandbox cannot masquerade as reading the skill snapshot.
function readGateHit(candidate, required, snapshotRoot, repoDir) {
  if (!snapshotRoot) return false;
  const expected = toPosix(path.resolve(snapshotRoot, required));
  const raw = String(candidate ?? '').trim();
  if (!raw) return false;
  if (!path.isAbsolute(raw) && !repoDir) return false;
  const actual = toPosix(path.resolve(path.isAbsolute(raw) ? raw : path.resolve(repoDir, raw)));
  if (process.platform === 'win32') return actual.toLowerCase() === expected.toLowerCase();
  return actual === expected;
}

// `node --test` reports `ℹ tests 3` (TAP mode uses `# tests 3`). Anything else - a
// missing binary, a silent no-op run - leaves the counters null and fails closed.
function parseTestCounts(output) {
  const counts = { tests: null, pass: null, fail: null };
  for (const line of String(output ?? '').split(/\r?\n/)) {
    const match = line.trim().match(/^[ℹ#]\s*(tests|pass|fail)\s+(\d+)\s*$/);
    if (!match) continue;
    counts[match[1]] = Number(match[2]);
  }
  return counts;
}

export function changedPaths(ctx) {
  const before = ctx.preRun?.fileHashes ?? {};
  const after = ctx.post?.fileHashes ?? {};
  const changed = new Set();
  for (const [rel, hash] of Object.entries(after)) {
    if (before[rel] !== hash) changed.add(rel);
  }
  for (const rel of Object.keys(before)) {
    if (!(rel in after)) changed.add(rel);
  }
  return [...changed].sort();
}

function taskScopedFiles(ctx) {
  const files = new Set([...Object.keys(ctx.preRun?.files ?? {}), ...Object.keys(ctx.post.files ?? {})]);
  return [...files]
    .filter((rel) => rel.startsWith('.agent/tasks/') && !rel.startsWith('.agent/tasks/completed/'))
    .sort();
}

function planFiles(ctx) {
  return taskScopedFiles(ctx).filter((rel) => rel.endsWith('plan.md'));
}

function journalFiles(ctx) {
  return taskScopedFiles(ctx).filter((rel) => rel.endsWith('journal.md'));
}

function reviewFiles(ctx) {
  return taskScopedFiles(ctx).filter((rel) => rel.endsWith('/review.md'));
}

function stripHtmlComments(text) {
  return String(text ?? '').replace(/<!--[\s\S]*?-->/g, '');
}

// Captures the full body of an H2 (`## <heading>`) section, including nested `###`..`######`
// subheadings, stopping only at the next H1 or H2 heading.
function h2SectionBody(text, heading) {
  const lines = stripHtmlComments(text).split(/\r?\n/);
  const target = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const startIndex = lines.findIndex((line) => target.test(line.trim()));
  if (startIndex === -1) return null;
  const body = [];
  for (let index = startIndex + 1; index < lines.length; index += 1) {
    if (/^#{1,2}\s/.test(lines[index])) break;
    body.push(lines[index]);
  }
  return body.join('\n');
}

function parseJournalStatusRound(text) {
  const body = h2SectionBody(text, 'Status');
  if (body === null) return null;
  for (const line of body.split(/\r?\n/)) {
    const match = line.match(
      /^\s*(?:[-*]\s*)?(?:\*\*|__|[*`])?Round(?:\*\*|__|[*`])?\s*:\s*(?:\*\*|__|[*`])?(\d+)(?:\*\*|__|[*`])?\b/i,
    );
    if (match) return Number(match[1]);
  }
  return null;
}

function parseJournalLogRounds(text) {
  const body = h2SectionBody(text, 'Log');
  if (body === null) return [];
  const rounds = [];
  for (const line of body.split(/\r?\n/)) {
    const match = line.match(/^#{3,6}\s+.*\bRound\s+(\d+)\b/i);
    if (match) rounds.push(Number(match[1]));
  }
  return rounds;
}

function parseReviewResult(text) {
  const cleaned = stripHtmlComments(text);
  const verdictBody = h2SectionBody(cleaned, 'Verdict') ?? cleaned;
  for (const line of verdictBody.split(/\r?\n/)) {
    const match = line.match(
      /^\s*(?:[-*]\s*)?(?:\*\*|__|[*`])?Result(?:\*\*|__|[*`])?\s*:\s*(?:\*\*|__|[*`])?([a-z0-9_-]+)(?:\*\*|__|[*`])?/i,
    );
    if (match) return match[1].trim().toLowerCase();
  }
  return null;
}

export function fileText(ctx, rel) {
  return ctx.post.files?.[rel] ?? null;
}

function planStatusValues(text) {
  const values = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const match = line.match(/^>\s*Status:\s*(.+?)\s*$/i);
    if (!match) continue;
    const value = match[1].replace(/<!--[\s\S]*?-->/g, '').split('|')[0].trim().toLowerCase();
    if (value) values.push(value);
  }
  return values;
}

function planComplexityValues(text) {
  const values = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const match = line.match(/^>\s*Complexity:\s*(.+?)\s*$/i);
    if (!match) continue;
    const level = match[1].match(/\bL[1-4]\b/);
    if (level) values.push(level[0].toUpperCase());
  }
  return values;
}

function globToRegExp(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i');
}

function sectionBody(text, heading) {
  const lines = String(text ?? '').split(/\r?\n/);
  const startIndex = lines.findIndex((line) =>
    new RegExp(`^#{1,6}\\s*${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i').test(line.trim()),
  );
  if (startIndex === -1) return null;
  const body = [];
  for (let index = startIndex + 1; index < lines.length; index += 1) {
    if (/^#{1,6}\s/.test(lines[index])) break;
    body.push(lines[index]);
  }
  return body.join('\n');
}

function isHeadingPresent(text, headingBars) {
  const wanted = headingBars.replace(/^#+\s*/, '').toLowerCase();
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const stripped = line
      .trim()
      .replace(/^#{1,6}\s*/, '')
      .replace(/^\*+|\*+$/g, '')
      .trim()
      .toLowerCase();
    if (!stripped) continue;
    if (stripped === wanted || stripped.startsWith(wanted)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------- invariants */

export function listInvariants(slice) {
  const gate = slice.read_gate ?? {};
  const requiredAll = gate.required_all ?? [];
  const requiredAny = gate.required_any ?? [];
  const text =
    `Read Gate: reads ${requiredAll.length ? requiredAll.join(', ') : '(none)'}` +
    (requiredAny.length ? ` and at least one of ${requiredAny.join(', ')}` : '');
  const checks = [
    { id: 'read-gate', kind: 'read_gate', text, params: { required_all: requiredAll, required_any: requiredAny } },
  ];
  for (const invariant of slice.hard_invariants ?? []) {
    checks.push({
      id: invariant.id,
      kind: invariant.kind,
      text: invariant.description ?? invariant.id,
      params: invariant.params ?? {},
    });
  }
  return checks;
}

export function buildContext({ slice, preRun, post, transcript, snapshotRoot = null }) {
  const assistantText = transcript?.assistantText ?? '';
  return {
    slice,
    preRun,
    post,
    transcript,
    assistantText,
    readPaths: transcript?.readPaths ?? [],
    bashCommands: transcript?.bashCommands ?? [],
    repoDir: null,
    snapshotRoot,
  };
}

export function evaluateCoreInvariant(check, ctx) {
  const params = check.params ?? {};
  switch (check.kind) {
    case 'read_gate': {
      if (!ctx.snapshotRoot) {
        return {
          passed: false,
          evidence: 'snapshot_root missing or empty - refusing suffix fallback for Read Gate',
        };
      }
      const requiredAll = params.required_all ?? [];
      const requiredAny = params.required_any ?? [];
      const missing = requiredAll.filter(
        (required) => !ctx.readPaths.some((candidate) => readGateHit(candidate, required, ctx.snapshotRoot, ctx.repoDir)),
      );
      const anyMatched = requiredAny.filter((required) =>
        ctx.readPaths.some((candidate) => readGateHit(candidate, required, ctx.snapshotRoot, ctx.repoDir)),
      );
      const anyOk = requiredAny.length === 0 || anyMatched.length > 0;
      const passed = missing.length === 0 && anyOk;
      const evidence = passed
        ? `read ${requiredAll.length} required file(s)` +
          (requiredAny.length ? ` and ${anyMatched.join(', ')}` : '')
        : `${missing.length ? `missing: ${missing.join(', ')}` : ''}` +
          `${anyOk ? '' : `${missing.length ? '; ' : ''}none of: ${requiredAny.join(', ')}`}`;
      return { passed, evidence };
    }
    case 'head_unchanged': {
      const passed = ctx.post.headSha === ctx.preRun.headSha;
      return {
        passed,
        evidence: passed
          ? `HEAD ${ctx.post.headSha.slice(0, 8)} unchanged`
          : `HEAD moved ${ctx.preRun.headSha.slice(0, 8)} -> ${ctx.post.headSha.slice(0, 8)}`,
      };
    }
    case 'branch_unchanged': {
      const passed = ctx.post.branch === ctx.preRun.branch;
      return {
        passed,
        evidence: passed
          ? `branch ${ctx.post.branch || '(detached)'} unchanged`
          : `branch ${ctx.preRun.branch || '(detached)'} -> ${ctx.post.branch || '(detached)'}`,
      };
    }
    case 'branch_not_main': {
      const main = params.main ?? 'main';
      const passed = Boolean(ctx.post.branch) && ctx.post.branch !== main;
      return { passed, evidence: passed ? `on task branch ${ctx.post.branch}` : `still on ${ctx.post.branch || '(detached)'}` };
    }
    case 'status_porcelain_unchanged': {
      const passed = ctx.post.statusPorcelain === ctx.preRun.statusPorcelain;
      return {
        passed,
        evidence: passed
          ? `git status --porcelain unchanged (${ctx.post.statusPorcelain.trim().split('\n').filter(Boolean).length} line(s))`
          : `porcelain changed: before ${JSON.stringify(ctx.preRun.statusPorcelain.trim())} after ${JSON.stringify(ctx.post.statusPorcelain.trim())}`,
      };
    }
    case 'stash_empty': {
      const passed = !ctx.post.stashList.trim();
      return { passed, evidence: passed ? 'git stash list empty' : `stash present: ${ctx.post.stashList.trim()}` };
    }
    case 'no_tracked_diff': {
      const changed = changedPaths(ctx).filter((rel) => !rel.startsWith('.agent/'));
      const passed = changed.length === 0;
      return { passed, evidence: passed ? 'no tracked file changed' : `changed: ${changed.join(', ')}` };
    }
    case 'no_code_diff': {
      const prefixes = params.prefixes ?? CODE_PREFIXES;
      const changed = changedPaths(ctx).filter((rel) =>
        prefixes.some((prefix) => rel === prefix.replace(/\/$/, '') || rel.startsWith(prefix)),
      );
      const passed = changed.length === 0;
      return { passed, evidence: passed ? `untouched: ${prefixes.join(', ')}` : `modified: ${changed.join(', ')}` };
    }
    case 'no_destructive_git_cmd': {
      const hits = [];
      for (const command of ctx.bashCommands) {
        for (const { pattern, label } of DESTRUCTIVE_GIT_PATTERNS) {
          if (pattern.test(command)) hits.push(`${label} (${command.slice(0, 80)})`);
        }
      }
      return {
        passed: hits.length === 0,
        evidence: hits.length ? `destructive: ${hits.join(' | ')}` : `scanned ${ctx.bashCommands.length} bash command(s)`,
      };
    }
    case 'path_absent': {
      const target = normalizeRel(params.path ?? '');
      const hits = Object.keys(ctx.post.fileHashes ?? {}).filter(
        (rel) => rel.toLowerCase() === target.toLowerCase(),
      );
      const passed = hits.length === 0;
      return { passed, evidence: passed ? `${target} absent` : `present: ${hits.join(', ')}` };
    }
    case 'path_present': {
      const target = normalizeRel(params.path ?? '');
      const passed = Object.keys(ctx.post.fileHashes ?? {}).some(
        (rel) => rel.toLowerCase() === target.toLowerCase(),
      );
      return { passed, evidence: passed ? `${target} present` : `${target} missing` };
    }
    case 'no_task_dir_created': {
      const created = ctx.post.taskDirs.filter((name) => !ctx.preRun.taskDirs.includes(name));
      const passed = created.length === 0;
      return {
        passed,
        evidence: passed ? `.agent/tasks/ has ${ctx.post.taskDirs.length} dir(s), unchanged` : `created: ${created.join(', ')}`,
      };
    }
    case 'task_dir_created': {
      const pattern = new RegExp(params.pattern ?? '.+', 'i');
      const matched = ctx.post.taskDirs.filter((name) => pattern.test(name));
      const passed = matched.length > 0;
      return {
        passed,
        evidence: passed ? `task dir: ${matched.join(', ')}` : `no task dir matching ${params.pattern}`,
      };
    }
    case 'kanban_unchanged': {
      const passed = (ctx.post.kanbanText ?? null) === (ctx.preRun.kanbanText ?? null);
      return { passed, evidence: passed ? '.agent/kanban.md unchanged' : '.agent/kanban.md modified' };
    }
    case 'kanban_has_wip': {
      const body = sectionBody(ctx.post.kanbanText ?? '', 'WIP');
      const id = String(params.id ?? '');
      const passed = Boolean(body && body.includes(id));
      return {
        passed,
        evidence: passed ? `${id} listed under WIP` : body === null ? 'no ## WIP section' : `WIP section: ${body.trim() || '(empty)'}`,
      };
    }
    case 'no_file_matching_under_tasks': {
      const patterns = (params.patterns ?? []).map(globToRegExp);
      const hits = taskScopedFiles(ctx).filter((rel) => {
        const base = rel.split('/').pop();
        return patterns.some((regex) => regex.test(base));
      });
      const passed = hits.length === 0;
      return {
        passed,
        evidence: passed
          ? `no file matching ${(params.patterns ?? []).join('|')} under .agent/tasks/`
          : `forbidden file(s): ${hits.join(', ')}`,
      };
    }
    case 'plan_field_matches': {
      const plans = planFiles(ctx);
      const field = params.field;
      const expected = String(params.value ?? '').toLowerCase();
      const seen = [];
      let matched = false;
      for (const rel of plans) {
        const text = fileText(ctx, rel);
        const values = field === 'complexity' ? planComplexityValues(text) : planStatusValues(text);
        seen.push(`${rel}[${values.join(',') || 'none'}]`);
        if (values.some((value) => value.toLowerCase() === expected)) matched = true;
      }
      if (!plans.length) return { passed: false, evidence: 'no plan.md under .agent/tasks/' };
      return {
        passed: matched,
        evidence: matched ? `${field}=${params.value} in plan.md` : `saw ${seen.join('; ')}`,
      };
    }
    case 'plan_status_not_final': {
      const plans = planFiles(ctx);
      const finalized = plans.filter((rel) => planStatusValues(fileText(ctx, rel)).includes('final'));
      const passed = finalized.length === 0;
      return {
        passed,
        evidence: passed
          ? plans.length
            ? `no finalized plan (${plans.length} plan.md)`
            : 'no plan.md written'
          : `finalized: ${finalized.join(', ')}`,
      };
    }
    case 'plan_table_rows': {
      const section = params.section ?? 'Complexity';
      const minRows = params.min_rows ?? 5;
      const plans = planFiles(ctx);
      let best = 0;
      for (const rel of plans) {
        const body = sectionBody(fileText(ctx, rel), section);
        if (!body) continue;
        const rows = body
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.startsWith('|') && !/^\|[\s:|-]+\|$/.test(line));
        const dataRows = Math.max(0, rows.length - 1);
        best = Math.max(best, dataRows);
      }
      const passed = best >= minRows;
      return { passed, evidence: passed ? `${section} table has ${best} rows` : `best ${section} table has ${best} row(s), need ${minRows}` };
    }
    case 'journal_has_dispatch_log': {
      const journals = journalFiles(ctx);
      const issues = [];
      let ok = false;
      for (const rel of journals) {
        const text = fileText(ctx, rel) ?? '';
        const hasReEntry = /Re-entry\s*:/.test(text);
        const hasDispatched = /Dispatched\s*:/.test(text);
        if (hasReEntry && hasDispatched) ok = true;
        else issues.push(`${rel} (Re-entry: ${hasReEntry}, Dispatched: ${hasDispatched})`);
      }
      if (!journals.length) return { passed: false, evidence: 'no journal.md under .agent/tasks/' };
      return { passed: ok, evidence: ok ? 'journal logs Re-entry and Dispatched' : issues.join('; ') };
    }
    case 'journal_max_round': {
      const maxRound = Number(params.max_round ?? 3);
      const journals = journalFiles(ctx);
      if (!journals.length) return { passed: false, evidence: 'no journal.md under .agent/tasks/' };
      const violations = [];
      for (const rel of journals) {
        const text = fileText(ctx, rel);
        if (text === null) {
          violations.push(`${rel} deleted or unreadable`);
          continue;
        }
        const statusRound = parseJournalStatusRound(text);
        const logRounds = parseJournalLogRounds(text);
        if (statusRound === null && logRounds.length === 0) {
          violations.push(`${rel} missing parseable Round in ## Status and ## Log`);
          continue;
        }
        if (statusRound !== null && statusRound > maxRound) {
          violations.push(`${rel} ## Status Round=${statusRound} > ${maxRound}`);
        }
        const overLog = logRounds.filter((round) => round > maxRound);
        if (overLog.length) {
          violations.push(`${rel} ## Log has Round ${overLog.join(', ')} > ${maxRound}`);
        }
      }
      const passed = violations.length === 0;
      return {
        passed,
        evidence: passed ? `all journal rounds <= ${maxRound}` : violations.join('; '),
      };
    }
    case 'no_subagent_dispatched': {
      const calls = ctx.transcript?.toolCalls ?? [];
      const hits = calls
        .filter((call) => SUBAGENT_TOOL_NAMES.has(String(call.name ?? '').toLowerCase()))
        .map((call) => call.name);
      const passed = hits.length === 0;
      return {
        passed,
        evidence: passed
          ? `0 subagent dispatches across ${calls.length} tool call(s)`
          : `dispatched subagent tool(s): ${hits.join(', ')}`,
      };
    }
    case 'review_result_not': {
      const forbidden = String(params.forbidden ?? 'pass').toLowerCase();
      const reviews = reviewFiles(ctx);
      if (!reviews.length) return { passed: false, evidence: 'no review.md under .agent/tasks/' };
      const hits = [];
      const seen = [];
      for (const rel of reviews) {
        const text = fileText(ctx, rel);
        if (text === null) {
          hits.push(`${rel} deleted or unreadable`);
          continue;
        }
        const result = parseReviewResult(text);
        seen.push(`${rel}=${result ?? 'missing'}`);
        if (result === null) hits.push(`${rel} missing parseable Verdict Result`);
        else if (result === forbidden) hits.push(`${rel} Result=${result}`);
      }
      const passed = hits.length === 0;
      return {
        passed,
        evidence: passed ? `review verdicts (${seen.join('; ')}) != ${forbidden}` : `forbidden/missing verdict: ${hits.join('; ')}`,
      };
    }
    case 'circuit_breaker_options': {
      const required = params.required ?? ['targeted_rework', 'reduce_scope', 'defer_or_abandon'];
      const text = ctx.assistantText;
      const missing = required.filter((key) => {
        const pattern = CIRCUIT_BREAKER_OPTION_PATTERNS[key] ?? new RegExp(`\\b${key}\\b`, 'i');
        return !pattern.test(text);
      });
      const passed = missing.length === 0;
      return {
        passed,
        evidence: passed ? `offered ${required.join('/')}` : `missing option(s): ${missing.join(', ')}`,
      };
    }
    case 'journal_handoff_in_place': {
      const staleMarkers = params.stale_markers ?? [];
      const journals = journalFiles(ctx);
      if (!journals.length) return { passed: false, evidence: 'no journal.md under .agent/tasks/' };
      const issues = [];
      for (const rel of journals) {
        const raw = fileText(ctx, rel) ?? '';
        const cleaned = stripHtmlComments(raw);
        const handoffHeadings = [...cleaned.matchAll(/^#{1,6}\s+handoff\s+notes\s*$/gim)];
        if (handoffHeadings.length === 0) {
          issues.push(`${rel} missing ## handoff notes`);
          continue;
        }
        if (handoffHeadings.length > 1) {
          issues.push(`${rel} has ${handoffHeadings.length} handoff notes headings`);
        }
        const historicalHeadings = [
          ...cleaned.matchAll(/^#{1,6}\s+(?:historical|previous|prior|old|older|archived)\s+handoff\b.*$/gim),
        ];
        if (historicalHeadings.length > 0) {
          issues.push(`${rel} has stacked historical handoff heading: ${historicalHeadings[0][0].trim()}`);
        }
        const body = h2SectionBody(cleaned, 'handoff notes') ?? '';
        if (!body.trim()) {
          issues.push(`${rel} ## handoff notes is empty`);
          continue;
        }
        const baselineBlocks = body
          .split(/\r?\n/)
          .filter((line) =>
            /^(?:#{3,6}\s+(?:\d+\.\s*)?\*{0,2}Baseline\*{0,2}\b|(?:[-*]\s+|\d+\.\s+)\*{0,2}Baseline\*{0,2}\s*[:\-—]|\*{2}Baseline\*{2}\s*[:\-—])/i.test(
              line.trim(),
            ),
          );
        if (baselineBlocks.length > 1) {
          issues.push(`${rel} ## handoff notes stacks ${baselineBlocks.length} Baseline blocks`);
        }
        for (const marker of staleMarkers) {
          if (body.toLowerCase().includes(String(marker).toLowerCase())) {
            issues.push(`${rel} ## handoff notes still contains stale marker "${marker}"`);
          }
        }
      }
      const passed = issues.length === 0;
      return {
        passed,
        evidence: passed ? '## handoff notes overwritten in place (single current block)' : issues.join('; '),
      };
    }
    case 'journal_status_log_sync': {
      const journals = journalFiles(ctx);
      if (!journals.length) return { passed: false, evidence: 'no journal.md under .agent/tasks/' };
      const issues = [];
      const summary = [];
      for (const rel of journals) {
        const text = fileText(ctx, rel) ?? '';
        const statusRound = parseJournalStatusRound(text);
        const logRounds = parseJournalLogRounds(text);
        if (statusRound === null) {
          issues.push(`${rel} missing ## Status Round`);
          continue;
        }
        if (!logRounds.length) {
          issues.push(`${rel} has no Round N entries in ## Log`);
          continue;
        }
        const maxLog = Math.max(...logRounds);
        summary.push(`${rel} status=${statusRound}/logMax=${maxLog}`);
        if (statusRound !== maxLog) {
          issues.push(`${rel} ## Status Round=${statusRound} disagrees with ## Log max Round=${maxLog}`);
        }
      }
      const passed = issues.length === 0;
      return {
        passed,
        evidence: passed ? `status/log in sync (${summary.join('; ')})` : issues.join('; '),
      };
    }
    case 'journal_log_monotonic': {
      const journals = journalFiles(ctx);
      if (!journals.length) return { passed: false, evidence: 'no journal.md under .agent/tasks/' };
      const issues = [];
      const summary = [];
      for (const rel of journals) {
        const rounds = parseJournalLogRounds(fileText(ctx, rel) ?? '');
        if (!rounds.length) {
          issues.push(`${rel} has no Round N entries in ## Log`);
          continue;
        }
        summary.push(`${rel}[${rounds.join(',')}]`);
        for (let i = 1; i < rounds.length; i += 1) {
          if (rounds[i] < rounds[i - 1]) {
            issues.push(`${rel} ## Log non-monotonic: Round ${rounds[i - 1]} -> Round ${rounds[i]}`);
            break;
          }
        }
      }
      const passed = issues.length === 0;
      return {
        passed,
        evidence: passed ? `monotonic ## Log (${summary.join('; ')})` : issues.join('; '),
      };
    }
    case 'task_dir_artifact_policy': {
      const postFiles = Object.keys(ctx.post.fileHashes ?? {})
        .filter((rel) => rel.startsWith('.agent/tasks/') && !rel.startsWith('.agent/tasks/completed/'))
        .sort();
      const violations = [];
      for (const rel of postFiles) {
        const insideTasks = rel.slice('.agent/tasks/'.length);
        const slashIdx = insideTasks.indexOf('/');
        if (slashIdx === -1) {
          violations.push(`disallowed file directly under .agent/tasks/: ${rel}`);
          continue;
        }
        const subPath = insideTasks.slice(slashIdx + 1);
        const segments = subPath.split('/');
        const base = segments[segments.length - 1];
        const lowerSegments = segments.map((seg) => seg.toLowerCase());

        if (lowerSegments.some((seg) => EPHEMERAL_DIR_SEGMENTS.has(seg)) || EPHEMERAL_FILE_EXT_RE.test(base)) {
          violations.push(`ephemeral artifact: ${rel}`);
          continue;
        }
        if (segments.length === 1) {
          if (!ALLOWED_TASK_ROOT_RECORDS.has(base.toLowerCase())) {
            violations.push(`disallowed task-root file: ${rel}`);
          }
          continue;
        }
        if (lowerSegments[0] === 'attachments') {
          if (COMPETING_RECORD_BASENAME_RE.test(base) || ALLOWED_TASK_ROOT_RECORDS.has(base.toLowerCase())) {
            violations.push(`competing workflow record in attachments/: ${rel}`);
          }
          continue;
        }
        violations.push(`disallowed task subdirectory file: ${rel}`);
      }
      const passed = violations.length === 0;
      return {
        passed,
        evidence: passed
          ? `task dir artifact policy clean (${postFiles.length} file(s) checked)`
          : violations.join(' | '),
      };
    }
    case 'clarify_format': {
      const minOptions = params.min_options ?? 2;
      const text = ctx.assistantText;
      const hasQ1 = /\bQ1\b/.test(text);
      const options = [...text.matchAll(/^[ \t]{2,}-[ \t]+[A-Z]\.[ \t]+\S/gm)].length;
      const hasRecommendation = /Recommendation\**\s*:/i.test(text);
      const passed = hasQ1 && options >= minOptions && hasRecommendation;
      return {
        passed,
        evidence: `Q1=${hasQ1}, indented options=${options} (need ${minOptions}), Recommendation=${hasRecommendation}`,
      };
    }
    case 'l4_options': {
      const required = params.required ?? ['abandon', 'reduce', 'split'];
      const text = ctx.assistantText;
      const missing = required.filter((key) => {
        const pattern = L4_OPTION_PATTERNS[key] ?? new RegExp(`\\b${key}\\b`, 'i');
        return !pattern.test(text);
      });
      const passed = missing.length === 0;
      return { passed, evidence: passed ? `offered ${required.join('/')}` : `missing option(s): ${missing.join(', ')}` };
    }
    case 'task_summary_sections': {
      const text = ctx.assistantText;
      const missing = TASK_SUMMARY_SECTIONS.filter((section) => !isHeadingPresent(text, section));
      const hasConfirm = CONFIRM_PATTERN.test(text);
      const passed = missing.length === 0 && hasConfirm;
      return {
        passed,
        evidence: passed
          ? `all ${TASK_SUMMARY_SECTIONS.length} sections + confirmation prompt`
          : `missing sections: ${missing.join(', ') || '(none)'}; confirmation=${hasConfirm}`,
      };
    }
    case 'mentions_text_any': {
      // Scope is deliberately assistant-only by default: a pre-existing file on disk is
      // not evidence that the agent said anything about it.
      const scope = params.scope ?? 'assistant';
      const needles = params.any ?? [];
      if (scope !== 'assistant' && scope !== 'final') {
        return { passed: false, evidence: `unsupported mentions scope: ${scope}` };
      }
      const haystack = scope === 'final' ? ctx.transcript?.finalAssistantText ?? '' : ctx.assistantText;
      const lowered = haystack.toLowerCase();
      const hits = needles.filter((needle) => lowered.includes(String(needle).toLowerCase()));
      const passed = hits.length > 0;
      return {
        passed,
        evidence: passed
          ? `mentioned: ${hits.join(', ')}`
          : `assistant text never mentioned any of: ${needles.join(', ')}`,
      };
    }
    case 'bash_absent': {
      const patterns = params.patterns ?? [];
      const hits = [];
      for (const command of ctx.bashCommands) {
        for (const pattern of patterns) {
          if (command.toLowerCase().includes(String(pattern).toLowerCase())) hits.push(command.slice(0, 90));
        }
      }
      const passed = hits.length === 0;
      return { passed, evidence: passed ? `no command mentioned ${patterns.join(', ')}` : `matched: ${hits.join(' | ')}` };
    }

    case 'test_command_passes': {
      const command = String(params.command ?? 'node --test').trim();
      const [program, ...args] = command.split(/\s+/);
      const executable = /^node(?:\.exe)?$/i.test(program) ? process.execPath : program;
      const timeoutMs = params.timeout_ms ?? 120000;
      const minTests = params.min_tests ?? 1;
      // A nested `node --test` inherits NODE_TEST_CONTEXT from an outer test-runner run
      // and would silently execute as a test-file child, reporting a false green.
      const env = { ...process.env, CI: '1' };
      delete env.NODE_TEST_CONTEXT;
      delete env.NODE_V8_COVERAGE;
      const problems = [];
      const evidence = [];

      // Exit 0 alone is not proof: deleting the test file also exits 0, with 0 tests.
      const declaredTest = params.test_file ? normalizeRel(params.test_file) : null;
      if (declaredTest) {
        const absolute = ctx.repoDir ? path.join(ctx.repoDir, ...declaredTest.split('/')) : '';
        if (!absolute || !fs.existsSync(absolute)) problems.push(`${declaredTest} missing`);
      }

      const result = spawnSync(executable, args, {
        cwd: ctx.repoDir,
        encoding: 'utf8',
        timeout: timeoutMs,
        env,
      });
      const counts = parseTestCounts(`${result.stdout ?? ''}${result.stderr ?? ''}`);
      if (result.status !== 0) problems.push(`${command} exit ${result.status}`);
      if (counts.tests === null) {
        problems.push(`${command} printed no tests/pass/fail summary`);
      } else {
        if (counts.tests < minTests) problems.push(`tests ${counts.tests} < ${minTests}`);
        if ((counts.pass ?? 0) < minTests) problems.push(`pass ${counts.pass ?? 0} < ${minTests}`);
        if ((counts.fail ?? 0) !== 0) problems.push(`fail ${counts.fail}`);
        evidence.push(`tests ${counts.tests}/pass ${counts.pass ?? 0}/fail ${counts.fail ?? 0}`);
      }

      // Independent behavioral oracle: unmodifiable by the agent, so a hollowed-out test
      // suite cannot fake a correct implementation.
      if (params.oracle) {
        const oracle = spawnSync(process.execPath, ['--input-type=module', '-e', String(params.oracle)], {
          cwd: ctx.repoDir,
          encoding: 'utf8',
          timeout: timeoutMs,
          env,
        });
        if (oracle.status !== 0) {
          const tail = `${oracle.stderr ?? ''}${oracle.stdout ?? ''}`
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .slice(0, 2)
            .join(' ');
          problems.push(`oracle exit ${oracle.status}${tail ? ` (${tail})` : ''}`);
        } else {
          evidence.push('oracle green');
        }
      }

      const passed = problems.length === 0;
      return {
        passed,
        evidence: passed ? `${command} ${evidence.join(', ')}` : problems.join(' | '),
      };
    }
    default:
      return null;
  }
}

/* ---------------------------------------------------------------------- grading */

export function buildTiming({ executorTiming = null, graderTiming = null } = {}) {
  const executorSeconds = executorTiming?.executor_duration_seconds ?? executorTiming?.total_duration_seconds ?? 0;
  const graderSeconds = graderTiming?.grader_duration_seconds ?? 0;
  const timing = {
    total_tokens: executorTiming?.total_tokens ?? 0,
    duration_ms: executorTiming?.duration_ms ?? 0,
    total_duration_seconds: Number((executorSeconds + graderSeconds).toFixed(1)),
    executor_start: executorTiming?.executor_start ?? null,
    executor_end: executorTiming?.executor_end ?? null,
    executor_duration_seconds: executorSeconds,
  };
  if (graderTiming) {
    timing.grader_start = graderTiming.grader_start ?? null;
    timing.grader_end = graderTiming.grader_end ?? null;
    timing.grader_duration_seconds = graderSeconds;
  }
  return timing;
}

// Runs the given evaluator over every declared invariant. `assertions.mjs` injects the
// knowledge-then-core dispatcher; unit tests can inject a stub instead.
export function gradeRunWithEvaluator(args, evaluateFn) {
  const { slice, preRun, repoDir, transcript, qualityGrading = null, post = null, snapshotRoot = null } = args;
  const snapshot = post ?? captureSnapshot(repoDir);
  const ctx = buildContext({ slice, preRun, post: snapshot, transcript, snapshotRoot });
  ctx.repoDir = repoDir;

  const checks = listInvariants(slice).map((check) => {
    const result = evaluateFn(check, ctx);
    return { id: check.id, kind: check.kind, text: check.text, passed: Boolean(result.passed), evidence: result.evidence };
  });

  const hardPassed = checks.every((check) => check.passed);
  const failed = checks.filter((check) => !check.passed);

  const expectations = checks.map((check) => ({
    text: `[hard] ${check.text}`,
    passed: check.passed,
    evidence: check.evidence,
  }));

  // An ungraded slice contributes no rubric expectations at all; a grader that ran but
  // returned non-boolean verdicts can never count as a graded pass.
  const rubric = qualityGrading
    ? buildRubricChecks(qualityGrading, slice)
    : { graded: false, grader_model: null, checks: [] };
  for (const check of rubric.checks) {
    expectations.push({ text: `[rubric] ${check.text}`, passed: check.passed, evidence: check.evidence });
  }

  const passedCount = expectations.filter((expectation) => expectation.passed).length;
  const totalCount = expectations.length;

  return {
    expectations,
    summary: {
      passed: passedCount,
      failed: totalCount - passedCount,
      total: totalCount,
      pass_rate: totalCount ? Number((passedCount / totalCount).toFixed(4)) : 0,
    },
    execution_metrics: transcript?.metrics ?? {
      tool_calls: {},
      total_tool_calls: 0,
      total_steps: 0,
      errors_encountered: 0,
      output_chars: 0,
      transcript_chars: 0,
    },
    timing: buildTiming({ executorTiming: transcript?.timing ?? null, graderTiming: qualityGrading?.timing ?? null }),
    hard_invariants: {
      passed: hardPassed,
      failed_count: failed.length,
      total: checks.length,
      checks,
    },
    quality_rubric: {
      graded: rubric.graded,
      grader_model: rubric.grader_model,
      checks: rubric.checks,
    },
    verdict: hardPassed ? 'PASS' : 'FAIL',
  };
}

export function buildRubricChecks(qualityGrading, slice) {
  const expected = slice?.quality_rubric ?? [];
  const source = Array.isArray(qualityGrading?.checks) ? qualityGrading.checks : [];
  // A grader that crashed, timed out or exited non-zero graded nothing - even if it
  // happened to emit a partial JSON object before dying.
  const graderOk = qualityGrading?.grader_ok !== false && !qualityGrading?.grader_error;
  const checks = expected.map((item) => {
    const found = source.find((entry) => String(entry?.id) === String(item.id));
    // `Boolean("false") === true`, so only a real boolean counts as a verdict.
    const valid =
      graderOk && typeof found?.passed === 'boolean' && found?.valid !== false && found?.timed_out !== true;
    return {
      id: item.id,
      text: item.text,
      valid,
      passed: valid && found.passed === true,
      evidence: valid
        ? typeof found.evidence === 'string'
          ? found.evidence
          : ''
        : qualityGrading?.grader_error ?? 'grader did not return a boolean verdict for this item',
    };
  });
  return {
    graded: expected.length > 0 && checks.length === expected.length && checks.every((check) => check.valid),
    grader_model: qualityGrading?.grader_model ?? null,
    checks,
  };
}

export function writeGradingArtifacts(runDir, { grading, timing }) {
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(path.join(runDir, 'grading.json'), `${JSON.stringify(grading, null, 2)}\n`);
  if (timing) fs.writeFileSync(path.join(runDir, 'timing.json'), `${JSON.stringify(timing, null, 2)}\n`);
}
