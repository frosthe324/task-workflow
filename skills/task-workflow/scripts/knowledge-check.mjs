#!/usr/bin/env node
// Deterministic knowledge-store checker for the `task-workflow` skill.
//
//   node skills/task-workflow/scripts/knowledge-check.mjs [--root <dir>] [--json]
//
// Mechanically enforces the invariants documented in `references/knowledge.md`:
// lessons index <-> case bidirectionality, `Scope & Anchors` existence, OKF v0.3
// frontmatter, ADR projection rules, and a read-only probe of the legacy
// `.agent/memory/` store. Replaceable shell snippets stay documented as the degraded
// fallback for hosts without Node.
//
// Strictly read-only: every scope only reads files, plus `git diff` / `git status` when
// `--base` is supplied. Every git call runs with `--no-optional-locks` (so `.git/index` is
// never refreshed or locked), with `-c core.fsmonitor=false`, and with a scrubbed `GIT_*`
// environment (so a caller's `GIT_DIR`/`GIT_WORK_TREE` can never redirect the check at
// another repository). `--base` is resolved through
// `rev-parse --verify --end-of-options <base>^{commit}` before it ever reaches an option
// position. Nothing is ever created, renamed, or deleted.
//
// Exit codes: 0 clean (warnings allowed), 1 blocking error(s), 2 usage/CLI error.

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

/* ------------------------------------------------------------------ constants */

const SCOPES = ['lessons', 'architecture', 'memory'];

// Native OKF v0.3 keys only - any other bare key is a hard error.
const OKF_NATIVE_KEYS = new Set(['type', 'status', 'tags', 'superseded_by']);

// `proposed` -> `draft`, `accepted` -> `stable`, `superseded` -> `deprecated`.
const OKF_STATUS_VALUES = ['draft', 'stable', 'deprecated'];

const REQUIRED_LESSON_HEADINGS = [
  '## Trigger context',
  '## Pitfalls & strategy',
  "## Why it's worth remembering",
  '## How to judge next time',
];

const VIEWS_HEADING = '## Current-State Views';
const ROSTER_HEADING = '## Active ADR Roster';
const DECISIONS_HEADING = '## Active Decisions';
const ANCHORS_HEADING = '## Scope & Anchors';

const CASE_NAME_RE = /^\d{4}-\d{2}-\d{2} \S.*\.md$/;
const EXTERNAL_TARGET_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const FENCE_OPENER_RE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING_RE = /^(#{1,2})\s+(.*)$/;
const BULLET_RE = /^\s*[-*]\s+/;
// Index files carry no frontmatter: a leading `---` fence is always a defect there.
const FRONTMATTER_FENCE_RE = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/;
// `rev-parse <base>^{commit}` must return a bare object id, never extra output.
const COMMIT_OID_RE = /^[0-9a-f]{40}$|^[0-9a-f]{64}$/i;

// Source/config file extensions worth checking for staleness inside the lesson store.
const SOURCE_PATH_RE =
  /(?:^|[\s(`'"[>,;])([A-Za-z0-9_+.-]+(?:\/[A-Za-z0-9_+.-]+)+\.(?:swift|tsx|ts|jsx|js|mjs|py|cs|go|rs|cpp|hpp|h|java|kt|rb|json|ya?ml|toml))/g;

// Only VCS/dependency directories are excluded from worktree traversal - anything else
// (e.g. `build/`, `dist/`) may legitimately be an anchor target.
const WALK_SKIP_DIRS = new Set(['.git', 'node_modules']);

const MEMORY_CASE_RE = /^\d{4}-\d{2}-\d{2}\b/;

/* -------------------------------------------------------------- small helpers */

const toPosix = (value) => String(value ?? '').replace(/\\/g, '/');

const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Read a file with CRLF normalized so Windows and Linux checkouts report identically.
function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

function isDirectory(target) {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function isRegularFile(target) {
  try {
    return fs.statSync(target).isFile();
  } catch {
    return false;
  }
}

function canonicalRoot(root) {
  try {
    return fs.realpathSync(root);
  } catch {
    return path.resolve(root);
  }
}

// Strict containment: the child must live under `parent`, never `..` out of it.
function isContained(parent, child) {
  const rel = path.relative(parent, child);
  if (!rel || path.isAbsolute(rel)) return false;
  return !rel.split(/[\\/]/).includes('..');
}

// Case-preserving repository-relative key. Only separators are normalized, so a
// case-mismatched link can never resolve against a differently cased file.
function pathKey(root, absolute) {
  const rel = path.relative(root, absolute);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return toPosix(absolute);
  return toPosix(rel);
}

// Path shown in reports: POSIX-relative inside `root`, POSIX-absolute outside.
function displayPath(root, absolute) {
  const rel = path.relative(root, absolute);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return toPosix(absolute);
  return toPosix(rel);
}

// Join a POSIX relative path onto an OS path without losing either flavour.
const joinRel = (base, rel) => path.join(base, ...String(rel).split('/'));

function issue(severity, code, file, message) {
  return { severity, code, file, message };
}

/* ------------------------------------------------------------ filesystem walk */

// Depth-first traversal that stops on the first `visit` returning `true`. Dirent-based,
// so symlinks are neither followed nor descended (no symlink loops, no escapes).
function walkTree(dir, visit) {
  if (!isDirectory(dir)) return false;
  const queue = [''];
  while (queue.length) {
    const rel = queue.pop();
    let entries;
    try {
      entries = fs.readdirSync(rel ? joinRel(dir, rel) : dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (WALK_SKIP_DIRS.has(entry.name)) continue;
        if (visit(childRel, true) === true) return true;
        queue.push(childRel);
      } else if (entry.isFile()) {
        if (visit(childRel, false) === true) return true;
      }
    }
  }
  return false;
}

// Recursively list files under `dir` as sorted POSIX-relative paths.
function listFiles(dir, filter = () => true) {
  const files = [];
  walkTree(dir, (rel, isDir) => {
    if (!isDir && filter(rel)) files.push(rel);
    return false;
  });
  return files.sort();
}

// Recursively list Markdown files under `dir` as POSIX-relative paths.
function listMarkdown(dir) {
  return listFiles(dir, (rel) => /\.md$/i.test(rel));
}

// Top-level Markdown files under `dir` (no recursion).
function listMarkdownTop(dir) {
  if (!isDirectory(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.md$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

/* ------------------------------------------------------------ markdown subset */

// Drop fenced code blocks and HTML comments (including an unclosed `<!--` running to
// EOF) so decoy links inside examples or comments never reach the link scanners.
function stripNonContent(text) {
  const kept = [];
  let fence = null;
  let inComment = false;
  for (const line of String(text ?? '').split('\n')) {
    if (fence) {
      if (new RegExp(`^ {0,3}${escapeRegExp(fence.char)}{${fence.length},}\\s*$`).test(line)) fence = null;
      continue;
    }
    let rest = line;
    if (inComment) {
      const close = rest.indexOf('-->');
      if (close === -1) continue;
      inComment = false;
      rest = rest.slice(close + 3);
    }
    for (;;) {
      const open = rest.indexOf('<!--');
      if (open === -1) break;
      const close = rest.indexOf('-->', open + 4);
      if (close === -1) {
        inComment = true;
        rest = rest.slice(0, open);
        break;
      }
      rest = rest.slice(0, open) + rest.slice(close + 3);
    }
    const opener = FENCE_OPENER_RE.exec(rest);
    if (opener) {
      fence = { char: opener[1][0], length: opener[1].length };
      continue;
    }
    kept.push(rest);
  }
  return kept.join('\n');
}

// Normalize a Markdown link destination into a POSIX path relative to the page.
// `%20` is decoded, `#anchor` / `"title"` are dropped, `<...>` is unwrapped, and
// external schemes return `null`. This is the ONLY link normalizer in this script.
function normalizeTarget(rawTarget) {
  let value = toPosix(rawTarget).trim();
  if (value.startsWith('<')) value = value.replace(/^</, '').replace(/>$/, '');
  if (EXTERNAL_TARGET_RE.test(value)) return null;
  return value.replace(/%20/g, ' ').trim();
}

// Resolve one ALREADY-NORMALIZED link target (see `extractLinks`) against the directory
// of the page that contains it. `extractLinks` is the single normalization point, so no
// caller normalizes the same target twice.
function resolveLinkTarget(baseDir, target) {
  return target ? { value: target, absolute: path.resolve(baseDir, target) } : null;
}

// Extract every `.md` link destination from comment/fence-free Markdown. Targets are
// returned ALREADY normalized (see `normalizeTarget`) and never empty, so consumers
// (`resolveLinkTarget`, `lessonCaseName`) do not normalize a second time.
function extractLinks(text) {
  const stripped = stripNonContent(text);
  const linkRe =
    /\]\((?:<([^"'<>[\]\x00-\x1f]+\.md)(?:#[^><[\]\x00-\x1f]*)?>|([^()"'<>#[\]\x00-\x1f]+\.md))(?:#[^)\s[\]]*)?(?:\s+(?:"[^"]*"|'[^']*'))?\)/gi;
  const targets = [];
  for (const match of stripped.matchAll(linkRe)) {
    const value = normalizeTarget(match[1] ?? match[2] ?? '');
    if (value) targets.push(value);
  }
  return targets;
}

// Body lines of a `## Heading` section from already comment-stripped Markdown.
function sectionBody(stripped, heading) {
  const lines = stripped.split('\n');
  const wanted = heading.trim().toLowerCase();
  const start = lines.findIndex((line) => line.trim().toLowerCase() === wanted);
  if (start === -1) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const match = HEADING_RE.exec(lines[i]);
    if (match && match[1].length <= 2) break;
    body.push(lines[i]);
  }
  return body.join('\n');
}

// Backticked anchors in a `## Scope & Anchors` bullet list.
function anchorItems(body) {
  if (body === null) return [];
  const items = [];
  for (const line of body.split('\n')) {
    if (!BULLET_RE.test(line)) continue;
    const match = /`([^`]+)`/.exec(line);
    if (match) items.push(match[1].trim());
  }
  return items.filter(Boolean);
}

/* ---------------------------------------------------------------- frontmatter */

const YAML_ESCAPES = {
  0: '\0',
  a: '\x07',
  b: '\b',
  t: '\t',
  '\t': '\t',
  n: '\n',
  v: '\v',
  f: '\f',
  r: '\r',
  e: '\x1b',
  ' ': ' ',
  '"': '"',
  '/': '/',
  '\\': '\\',
  N: '\u0085',
  _: '\u00a0',
  L: '\u2028',
  P: '\u2029',
};

// Parse ONE YAML scalar the way OKF expects: quote-aware, escape-strict, and quote
// syntax reported separately so callers can tell `[]` (a sequence) from `"[]"` (a
// string). Never strip quotes before a caller classifies the value.
function parseYamlScalar(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { ok: true, value: '', quoted: false };
  const quote = trimmed[0];
  if (quote !== '"' && quote !== "'") {
    const unquoted = trimmed.replace(/(?:^|\s+)#.*$/, '').trim();
    return { ok: true, value: unquoted, quoted: false };
  }
  let value = '';
  let index = 1;
  let closed = false;
  while (index < trimmed.length) {
    const char = trimmed[index];
    if (quote === '"' && char === '\\') {
      const esc = trimmed[index + 1];
      if (esc === undefined) return { ok: false, value, quoted: true, reason: 'dangling escape in quoted scalar' };
      if (Object.hasOwn(YAML_ESCAPES, esc)) {
        value += YAML_ESCAPES[esc];
        index += 2;
        continue;
      }
      if (esc === 'x' || esc === 'u' || esc === 'U') {
        const width = esc === 'x' ? 2 : esc === 'u' ? 4 : 8;
        const hex = trimmed.slice(index + 2, index + 2 + width);
        if (!new RegExp(`^[0-9a-fA-F]{${width}}$`).test(hex)) {
          return { ok: false, value, quoted: true, reason: `invalid YAML escape '\\${esc}'` };
        }
        // `String.fromCodePoint` THROWS `RangeError` above 0x10FFFF and on a lone
        // surrogate, so both bounds are checked FIRST: a malformed escape must surface as
        // a structured frontmatter error, never as an unhandled crash of the whole CLI.
        const codePoint = Number.parseInt(hex, 16);
        if (codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
          return { ok: false, value, quoted: true, reason: 'invalid unicode escape' };
        }
        value += String.fromCodePoint(codePoint);
        index += 2 + width;
        continue;
      }
      return { ok: false, value, quoted: true, reason: `invalid YAML escape '\\${esc}'` };
    }
    if (quote === "'" && char === "'" && trimmed[index + 1] === "'") {
      value += "'";
      index += 2;
      continue;
    }
    if (char === quote) {
      closed = true;
      index += 1;
      break;
    }
    value += char;
    index += 1;
  }
  if (!closed) return { ok: false, value, quoted: true, reason: 'unclosed quoted scalar' };
  const rest = trimmed.slice(index).trim();
  if (rest && !rest.startsWith('#')) {
    return { ok: false, value, quoted: true, reason: `unexpected trailing text after quoted scalar: ${rest.slice(0, 30)}` };
  }
  return { ok: true, value: value.trim(), quoted: true };
}

// Validate a YAML flow sequence (`[]` or `[a, b]`, optional trailing `# comment`).
function validateFlowSequence(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed.startsWith('[')) {
    return 'frontmatter tags must be a YAML flow sequence ([...]) or a block list of `- item` lines';
  }
  let quote = null;
  let close = -1;
  for (let i = 1; i < trimmed.length; i += 1) {
    const char = trimmed[i];
    if (quote) {
      if (quote === '"' && char === '\\') {
        i += 1;
        continue;
      }
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '[') return 'frontmatter tags must not nest a flow sequence';
    if (char === ']') {
      close = i;
      break;
    }
  }
  if (quote) return 'frontmatter tags flow sequence has an unclosed quote';
  if (close === -1) return 'frontmatter tags flow sequence is not closed with `]`';
  const rest = trimmed.slice(close + 1).trim();
  if (rest && !rest.startsWith('#')) {
    return `unexpected text after the tags flow sequence: ${rest.slice(0, 30)}`;
  }

  const inner = trimmed.slice(1, close);
  if (!inner.trim()) return null;
  const items = [];
  let item = '';
  let itemQuote = null;
  for (let i = 0; i < inner.length; i += 1) {
    const char = inner[i];
    if (itemQuote) {
      item += char;
      if (itemQuote === '"' && char === '\\') {
        item += inner[i + 1] ?? '';
        i += 1;
        continue;
      }
      if (char === itemQuote) itemQuote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      itemQuote = char;
      item += char;
      continue;
    }
    if (char === ',') {
      items.push(item);
      item = '';
      continue;
    }
    item += char;
  }
  if (itemQuote) return 'frontmatter tags flow sequence has an unclosed quote';
  items.push(item);
  // YAML 1.2 allows ONE trailing comma in a flow sequence (`[a, b,]`); dropping only the
  // final empty item keeps a leading or doubled comma (`[,]`, `[a,,b]`) an empty item.
  if (items.length > 1 && items[items.length - 1].trim() === '') items.pop();

  for (const entry of items) {
    const parsed = parseYamlScalar(entry);
    if (!parsed.ok) return parsed.reason;
    if (!parsed.value) return 'frontmatter tags flow sequence contains an empty item';
    if (!parsed.quoted && /[{}[\]]|:(?:\s|$)/.test(parsed.value)) {
      return `frontmatter tags item must be a plain scalar: ${entry.trim().slice(0, 30)}`;
    }
  }
  return null;
}

// Parse the leading `--- ... ---` block into raw (still quoted) native OKF values plus
// block-sequence items. `#` comments are allowed; `<!--` never is.
function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) {
    return {
      present: false,
      fields: new Map(),
      blockTags: [],
      problems: ['missing `--- ... ---` OKF frontmatter block'],
    };
  }
  const problems = [];
  const fields = new Map();
  const blockTags = [];
  let listKey = null;
  for (const rawLine of match[1].split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.includes('<!--')) {
      problems.push('HTML comment inside frontmatter (use `#` comments only)');
      continue;
    }
    const listItem = /^-\s+(\S.*)$/.exec(line);
    if (listItem) {
      if (listKey !== 'tags') {
        const rawTags = fields.get('tags');
        const tagsWasFlow = rawTags !== undefined && rawTags !== '' && !rawTags.startsWith('#');
        problems.push(
          tagsWasFlow
            ? `block sequence item mixed after a flow \`tags\` sequence: ${line.slice(0, 40)}`
            : `block sequence item without an open \`tags\` key: ${line.slice(0, 40)}`,
        );
        continue;
      }
      const parsed = parseYamlScalar(listItem[1]);
      if (!parsed.ok || !parsed.value || (!parsed.quoted && /[{}[\]]|:(?:\s|$)/.test(parsed.value))) {
        problems.push(`malformed tags item: ${line.slice(0, 40)}`);
        continue;
      }
      blockTags.push(parsed.value);
      continue;
    }
    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (!kv) {
      problems.push(`malformed frontmatter line: ${line.slice(0, 40)}`);
      listKey = null;
      continue;
    }
    const [, key, rawValue] = kv;
    if (!OKF_NATIVE_KEYS.has(key)) problems.push(`non-native OKF frontmatter key \`${key}\``);
    if (fields.has(key)) problems.push(`duplicate frontmatter key \`${key}\``);
    const value = rawValue.trim();
    fields.set(key, value);
    listKey = key === 'tags' && (value === '' || value.startsWith('#')) ? 'tags' : null;
  }
  return { present: true, fields, blockTags, problems };
}

// Validate one persisted knowledge doc against pure native OKF v0.3 for `expectedType`.
// Returns the parsed status so ADR callers never re-parse the same file.
function validateFrontmatter(text, expectedType) {
  const parsed = parseFrontmatter(text);
  if (!parsed.present) return { present: false, status: '', fields: parsed.fields, problems: parsed.problems };

  // Parsed exactly ONCE: status validation and the `superseded_by` rule share this scalar.
  const parsedStatus = parseYamlScalar(parsed.fields.get('status') ?? '');
  const status = parsedStatus.value ?? '';
  const problems = [...parsed.problems];
  const type = parseYamlScalar(parsed.fields.get('type') ?? '');
  if (!type.ok) problems.push(`frontmatter type is not a valid YAML scalar (${type.reason})`);
  else if (type.value !== expectedType) {
    problems.push(`frontmatter type must be '${expectedType}' (got '${type.value || 'missing'}')`);
  }

  if (!parsedStatus.ok) problems.push(`frontmatter status is not a valid YAML scalar (${parsedStatus.reason})`);
  else if (!OKF_STATUS_VALUES.includes(parsedStatus.value)) {
    problems.push(
      `frontmatter status must be one of ${OKF_STATUS_VALUES.join(' | ')} ` +
        `(got '${parsedStatus.value || 'missing'}')`,
    );
  }

  if (parsed.fields.has('tags')) {
    const rawTags = parsed.fields.get('tags');
    if (rawTags === '' || rawTags.startsWith('#')) {
      if (parsed.blockTags.length === 0) {
        problems.push('frontmatter tags block sequence must contain at least one item');
      }
    } else {
      const flowProblem = validateFlowSequence(rawTags);
      if (flowProblem) problems.push(flowProblem);
    }
  }

  if (parsed.fields.has('superseded_by')) {
    if (status !== 'deprecated') {
      problems.push(`superseded_by requires status: deprecated (got '${status || 'missing'}')`);
    } else {
      const parsedSuperseded = parseYamlScalar(parsed.fields.get('superseded_by'));
      if (!parsedSuperseded.ok) problems.push(`superseded_by is not a valid YAML scalar (${parsedSuperseded.reason})`);
      else if (!parsedSuperseded.value || /^(?:null|~)$/i.test(parsedSuperseded.value)) {
        problems.push('superseded_by must be a non-empty path string when status is deprecated');
      } else if (!parsedSuperseded.quoted && /[{}[\]]|:(?:\s|$)/.test(parsedSuperseded.value)) {
        problems.push('superseded_by must be a single plain or quoted path string (no flow/mapping syntax)');
      }
    }
  }

  return { present: true, status, fields: parsed.fields, problems };
}

/* ---------------------------------------------------------------- glob matcher */

const isGlobPattern = (value) => /[*?]/.test(value);

const splitSegments = (value) => toPosix(value).split('/').filter((segment) => segment !== '');

// `?` matches one character and `*` any run inside a SINGLE segment. Two-pointer scan,
// so there is no regex backtracking and no ReDoS even for `*a*a*a*a*a*a*b`.
function matchSegment(pattern, text) {
  let patternIndex = 0;
  let textIndex = 0;
  let starIndex = -1;
  let starTextIndex = 0;
  while (textIndex < text.length) {
    const patternChar = pattern[patternIndex];
    if (patternChar !== undefined && patternChar !== '*' && (patternChar === '?' || patternChar === text[textIndex])) {
      patternIndex += 1;
      textIndex += 1;
      continue;
    }
    if (patternChar === '*') {
      starIndex = patternIndex;
      starTextIndex = textIndex;
      patternIndex += 1;
      continue;
    }
    if (starIndex === -1) return false;
    patternIndex = starIndex + 1;
    starTextIndex += 1;
    textIndex = starTextIndex;
  }
  while (pattern[patternIndex] === '*') patternIndex += 1;
  return patternIndex === pattern.length;
}

// `**` spans zero or more whole segments; every other segment uses `matchSegment`.
function matchSegments(patterns, segments) {
  let patternIndex = 0;
  let segmentIndex = 0;
  let starIndex = -1;
  let starSegmentIndex = 0;
  while (segmentIndex < segments.length) {
    if (patternIndex < patterns.length && patterns[patternIndex] === '**') {
      starIndex = patternIndex;
      starSegmentIndex = segmentIndex;
      patternIndex += 1;
      continue;
    }
    if (patternIndex < patterns.length && matchSegment(patterns[patternIndex], segments[segmentIndex])) {
      patternIndex += 1;
      segmentIndex += 1;
      continue;
    }
    if (starIndex === -1) return false;
    patternIndex = starIndex + 1;
    starSegmentIndex += 1;
    segmentIndex = starSegmentIndex;
  }
  while (patternIndex < patterns.length && patterns[patternIndex] === '**') patternIndex += 1;
  return patternIndex === patterns.length;
}

const cleanAnchor = (anchor) => toPosix(anchor).trim().replace(/^\.\//, '').replace(/^\/+/, '');

// Canonical repo-relative POSIX key for one literal anchor, or `null` when the anchor is
// missing, escapes `root` lexically, escapes it after symlink resolution, or is not a file
// or directory. `path.resolve` collapses `./`, `..`, and doubled separators BEFORE either
// consumer sees the path, which is what makes `src/./api/` behave identically in the
// existence check and in the `--base` drift matcher.
function normalizeLiteralAnchor(root, rootReal, anchor) {
  const rootAbs = path.resolve(root);
  const absolute = path.resolve(rootAbs, cleanAnchor(anchor));
  if (!isContained(rootAbs, absolute)) return null;
  let real;
  try {
    real = fs.realpathSync(absolute);
  } catch {
    return null;
  }
  // A symlink that resolves outside `--root` is not a project anchor.
  if (!isContained(rootReal, real)) return null;
  if (!isRegularFile(real) && !isDirectory(real)) return null;
  return toPosix(path.relative(rootAbs, absolute)).replace(/\/+$/, '');
}

// Existence check for one `## Scope & Anchors` entry. Literal paths must stay inside the
// worktree (lexically AND after symlink resolution); globs short-circuit on the first hit.
function anchorExists(root, rootReal, anchor) {
  const cleaned = cleanAnchor(anchor);
  if (!cleaned || cleaned === '.') return true;
  if (!isGlobPattern(cleaned)) return normalizeLiteralAnchor(root, rootReal, cleaned) !== null;
  const patterns = splitSegments(cleaned.endsWith('/') ? `${cleaned}**` : cleaned);
  if (!patterns.length) return true;
  return walkTree(root, (rel) => matchSegments(patterns, splitSegments(rel)));
}

// Candidate matcher used by the drift pre-check, with the SAME semantics as the
// existence check: a literal directory anchor matches itself plus everything below it,
// and the literal comparison uses the exact canonical key `normalizeLiteralAnchor`
// produced, so `src/./api/` cannot match on existence and miss on drift.
function createAnchorMatcher(root, rootReal, anchor) {
  const cleaned = cleanAnchor(anchor);
  if (!cleaned || cleaned === '.') return null;
  if (isGlobPattern(cleaned)) {
    const patterns = splitSegments(cleaned.endsWith('/') ? `${cleaned}**` : cleaned);
    if (!patterns.length) return null;
    return (candidate) => matchSegments(patterns, splitSegments(candidate));
  }
  const target = normalizeLiteralAnchor(root, rootReal, cleaned);
  if (!target) return null;
  const isDir = isDirectory(path.resolve(root, target));
  return (candidate) => candidate === target || (isDir && candidate.startsWith(`${target}/`));
}

/* --------------------------------------------------------------- scope: lessons */

// Resolve an index/task link target (already normalized by `extractLinks` or
// `normalizeTarget`) to a `cases/<name>.md` name, or `null` when the link points outside
// the case store. Case is preserved: a `Cases/` or mistyped-cased link is reported as a
// dead link instead of silently matching a differently cased file.
function lessonCaseName(target, storePrefix) {
  const value = target ?? '';
  if (!value) return null;
  let rel = value.replace(/^\.\//, '').replace(/^\/+/, '');
  if (storePrefix && rel.startsWith(storePrefix)) rel = rel.slice(storePrefix.length);
  if (rel.startsWith('cases/')) rel = rel.slice('cases/'.length);
  if (!rel || rel.includes('/')) return null;
  return rel;
}

// Every `lessons/cases/<date> <slug>.md` reference mentioned by task records.
function taskLessonReferences(tasksDir) {
  const refs = new Set();
  if (!isDirectory(tasksDir)) return refs;
  const refRe = /[A-Za-z0-9_./-]*lessons\/cases\/\d{4}-\d{2}-\d{2}[^)"'`<>:;/\n]*?\.md/g;
  for (const rel of listMarkdown(tasksDir)) {
    // Windows-style separators in task records must normalize before scanning.
    const text = toPosix(stripNonContent(readText(joinRel(tasksDir, rel))));
    for (const match of text.matchAll(refRe)) {
      const normalized = normalizeTarget(match[0]);
      if (!normalized) continue;
      const name = normalized.slice(normalized.lastIndexOf('lessons/cases/') + 'lessons/cases/'.length);
      if (name && !name.includes('/')) refs.add(name);
    }
  }
  return refs;
}

// P90 of the judgment-line lengths in `LESSONS.md` (median hides a growing long tail).
function percentile90(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.9) - 1)];
}

function collectStaleSources(root, lessonsDir) {
  const stale = new Set();
  const casesDir = path.join(lessonsDir, 'cases');
  const markdownFiles = [
    ...listMarkdownTop(lessonsDir).map((name) => path.join(lessonsDir, name)),
    ...listMarkdown(casesDir).map((rel) => joinRel(casesDir, rel)),
  ];
  for (const absolute of markdownFiles) {
    for (const match of stripNonContent(readText(absolute)).matchAll(SOURCE_PATH_RE)) {
      const candidate = match[1];
      if (EXTERNAL_TARGET_RE.test(candidate) || /^[A-Za-z]:\//.test(candidate)) continue;
      if (candidate.startsWith('.')) continue;
      if (!isRegularFile(path.resolve(root, candidate))) stale.add(candidate);
    }
  }
  return [...stale].sort();
}

// Store prefix (POSIX, trailing slash) used to strip absolute store prefixes from links.
function relativeStorePrefix(root, dir) {
  const rel = path.relative(root, dir);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return '';
  return `${toPosix(rel).replace(/\/$/, '')}/`;
}

function checkLessons({ root, lessonsDir, tasksDir }) {
  const scope = {
    status: 'ok',
    dir: displayPath(root, lessonsDir),
    metrics: { cases: 0, judgmentP90Chars: 0 },
    issues: [],
  };
  const push = (severity, code, file, message) => scope.issues.push(issue(severity, code, file, message));
  const storePrefix = relativeStorePrefix(root, lessonsDir);
  const lessonsLabel = `${scope.dir}/`;
  const casesDir = path.join(lessonsDir, 'cases');
  const indexPath = path.join(lessonsDir, 'LESSONS.md');
  const indexFileRel = pathKey(root, indexPath);

  // Direction 1 needs the index; keep it available even when the store dir is absent.
  const present = isDirectory(lessonsDir);
  const caseFiles = present ? listMarkdown(casesDir) : [];
  const caseNames = new Set(caseFiles);
  scope.metrics.cases = caseFiles.length;

  const referenced = new Set();
  let indexText = null;
  if (present && isRegularFile(indexPath)) {
    indexText = readText(indexPath);
    // `LESSONS.md` is a pure index: OKF frontmatter belongs to case files only.
    if (FRONTMATTER_FENCE_RE.test(indexText)) {
      push(
        'error',
        'exempt-frontmatter',
        indexFileRel,
        '`LESSONS.md` is an index and must not carry OKF frontmatter (frontmatter belongs to case files)',
      );
    }
    for (const target of extractLinks(indexText)) {
      const name = lessonCaseName(target, storePrefix);
      if (!name) continue;
      referenced.add(name);
      if (!caseNames.has(name)) {
        push('error', 'lessons-dead-link', indexFileRel, `link target missing: cases/${name}`);
      }
    }
    const bulletLines = stripNonContent(indexText)
      .split('\n')
      .filter((line) => BULLET_RE.test(line))
      .map((line) => line.trim().length);
    scope.metrics.judgmentP90Chars = percentile90(bulletLines);
  } else if (present && caseFiles.length) {
    push('error', 'lessons-missing-index', lessonsLabel, 'cases exist but `LESSONS.md` is missing');
  }

  if (present) {
    // Flat case files must live in `cases/`, never beside the index. Only exact
    // `LESSONS.md` is exempt here (case-sensitively, and never other stores' index names).
    for (const name of listMarkdownTop(lessonsDir)) {
      if (name === 'LESSONS.md') continue;
      push('error', 'lessons-flat-case', `${lessonsLabel}${name}`, 'flat case file must move under `cases/`');
    }

    for (const name of caseFiles) {
      const fileRel = `${lessonsLabel}cases/${name}`;
      const absolute = joinRel(casesDir, name);
      if (!CASE_NAME_RE.test(name)) {
        push('error', 'lessons-case-name', fileRel, 'case filename must be `YYYY-MM-DD <slug>.md`');
      }
      const text = readText(absolute);
      for (const problem of validateFrontmatter(text, 'lesson').problems) {
        push('error', 'lessons-frontmatter', fileRel, problem);
      }
      const headings = new Set(
        stripNonContent(text)
          .split('\n')
          .map((line) => HEADING_RE.exec(line))
          .filter((match) => match && match[1].length === 2)
          .map((match) => `## ${match[2].trim()}`),
      );
      const missing = REQUIRED_LESSON_HEADINGS.filter((heading) => !headings.has(heading));
      if (missing.length) {
        push('error', 'lessons-heading-missing', fileRel, `missing required heading(s): ${missing.join(', ')}`);
      }
      if (!referenced.has(name)) {
        push('error', 'lessons-orphan-case', fileRel, 'case is not linked from `LESSONS.md`');
      }
    }

    for (const stale of collectStaleSources(root, lessonsDir)) {
      push(
        'warning',
        'lessons-stale-source-path',
        lessonsLabel,
        `referenced source file no longer exists: ${stale}`,
      );
    }
  }

  // Direction 2 runs even when the store dir is absent (task refs must resolve).
  for (const name of [...taskLessonReferences(tasksDir)].sort()) {
    if (!caseNames.has(name)) {
      push(
        'error',
        'lessons-task-dangling-ref',
        displayPath(root, tasksDir),
        `task records reference a missing case: cases/${name}`,
      );
    }
  }

  if (!present) scope.status = 'skipped';
  return scope;
}

/* ---------------------------------------------------------- scope: architecture */

// Every runtime git call is read-only, lock-free, and hermetic:
// - `--no-optional-locks` stops git from refreshing (and therefore writing) `.git/index`.
// - `core.fsmonitor=false` keeps a host fsmonitor daemon out of the read path.
const GIT_RUNTIME_ARGS = ['--no-optional-locks', '-c', 'core.fsmonitor=false'];

// Strip every inherited `GIT_*` variable (case-insensitively) so caller env vars such as
// `GIT_DIR`, `GIT_CONFIG_*`, or `GIT_TRACE*` can never redirect `--root` or write files.
function gitRuntimeEnv() {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (/^GIT_/i.test(key)) continue;
    env[key] = value;
  }
  return env;
}

function gitCapture(root, args) {
  const result = spawnSync('git', [...GIT_RUNTIME_ARGS, ...args], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    env: gitRuntimeEnv(),
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) return null;
  return result.stdout ?? '';
}

// Resolve `<base>` to a commit object id without letting it reach an option position:
// `--end-of-options` terminates option parsing, so `--base=--output=evil` cannot inject
// a git option, and a non-oid result is treated as unreadable.
function resolveBaseOid(root, base) {
  const result = spawnSync(
    'git',
    [...GIT_RUNTIME_ARGS, 'rev-parse', '--verify', '--end-of-options', `${base}^{commit}`],
    { cwd: root, encoding: 'utf8', windowsHide: true, env: gitRuntimeEnv() },
  );
  if (result.error || result.status !== 0) return null;
  const oid = (result.stdout ?? '').trim();
  return COMMIT_OID_RE.test(oid) ? oid : null;
}

// Changed + untracked paths against `<oid>`, read-only. Both queries are NUL-delimited
// (`-z`) so spaces, renames, and non-ASCII/Unicode paths are never C-quoted or mangled.
function changedWorktreePaths(root, oid) {
  const diff = gitCapture(root, ['diff', '--no-renames', '--name-only', '-z', oid, '--']);
  if (diff === null) return null;
  const changed = new Set();
  for (const record of diff.split('\0')) {
    if (record) changed.add(toPosix(record));
  }

  const status = gitCapture(root, ['status', '--porcelain=v1', '-z', '-uall']);
  if (status === null) return null;
  const records = status.split('\0');
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    if (record.length < 4) continue;
    const [x, y] = [record[0], record[1]];
    const relPath = record.slice(3);
    if (!relPath) continue;
    changed.add(toPosix(relPath));
    // Rename/copy records carry a second NUL-terminated original path.
    if (x === 'R' || x === 'C' || y === 'R' || y === 'C') index += 1;
  }
  return changed;
}

function checkArchitecture({ root, archDir, adrDir, base }) {
  const scope = {
    status: 'ok',
    archDir: displayPath(root, archDir),
    adrDir: displayPath(root, adrDir),
    metrics: { views: 0, adrs: 0 },
    issues: [],
  };
  const push = (severity, code, file, message) => scope.issues.push(issue(severity, code, file, message));

  const archPresent = isDirectory(archDir);
  const adrPresent = isDirectory(adrDir);
  if (!archPresent && !adrPresent) {
    scope.status = 'skipped';
    return scope;
  }
  const rootReal = canonicalRoot(root);
  const adrRootKey = adrPresent ? `${pathKey(root, adrDir).replace(/\/$/, '')}/` : null;

  // ADRs are parsed exactly ONCE; the same record drives projection and drift checks.
  const adrByKey = new Map();
  for (const rel of adrPresent ? listMarkdown(adrDir) : []) {
    const absolute = joinRel(adrDir, rel);
    const fileRel = pathKey(root, absolute);
    const { status, problems } = validateFrontmatter(readText(absolute), 'adr');
    for (const problem of problems) push('error', 'arch-frontmatter', fileRel, problem);
    adrByKey.set(fileRel, { fileRel, status });
  }
  scope.metrics.adrs = adrByKey.size;

  const viewFiles = archPresent
    ? listMarkdown(archDir).filter((rel) => {
        const absolute = path.resolve(archDir, rel);
        // Reserved index filename, compared CASE-SENSITIVELY: a distinct `architecture.md`
        // topic on a case-sensitive (Linux) worktree is a real view and must not be
        // silently swallowed by the index exclusion.
        if (rel === 'ARCHITECTURE.md') return false;
        return !(adrPresent && pathKey(root, absolute).startsWith(adrRootKey));
      })
    : [];
  const viewKeys = new Set(viewFiles.map((rel) => pathKey(root, path.resolve(archDir, rel))));
  scope.metrics.views = viewFiles.length;

  const indexPath = path.join(archDir, 'ARCHITECTURE.md');
  const indexPresent = archPresent && isRegularFile(indexPath);
  const indexFileRel = pathKey(root, indexPath);

  // A present store without its thin index is drift; so is a split layout whose ADR
  // directory exists but whose architecture index does not.
  if (!indexPresent && (viewFiles.length > 0 || adrByKey.size > 0)) {
    push('error', 'arch-missing-index', `${scope.archDir}/`, 'views or ADRs exist but `ARCHITECTURE.md` is missing');
  }

  // Shared ADR link classifier: dead link, draft/deprecated projection, or a target that
  // exists but is not part of the `--adr-dir` ADR set. Returns the exact-case target key.
  const classifyAdrLink = (absolute, fileRel, label, invalidCode) => {
    if (!absolute) return null;
    const key = pathKey(root, absolute);
    const known = adrByKey.get(key);
    if (known) {
      if (known.status === 'draft') {
        push('error', 'arch-draft-adr-projected', fileRel, `draft ADR must not be projected (${label})`);
      } else if (known.status === 'deprecated') {
        push('error', 'arch-deprecated-adr-active', fileRel, `deprecated ADR must not stay active (${label})`);
      }
      return key;
    }
    if (!isRegularFile(absolute)) {
      push('error', 'arch-dead-adr-link', fileRel, `link target missing: ${label}`);
      return key;
    }
    push(
      'error',
      invalidCode,
      fileRel,
      `link must reference an ADR under \`${scope.adrDir}\` (got ${label})`,
    );
    return key;
  };

  const rosterKeys = new Set();
  const viewLinkedKeys = new Set();
  let indexStripped = null;
  if (indexPresent) {
    const indexText = readText(indexPath);
    // `ARCHITECTURE.md` is a pure index: OKF frontmatter belongs to views and ADRs only.
    if (FRONTMATTER_FENCE_RE.test(indexText)) {
      push(
        'error',
        'exempt-frontmatter',
        indexFileRel,
        '`ARCHITECTURE.md` is an index and must not carry OKF frontmatter (frontmatter belongs to views and ADRs)',
      );
    }
    indexStripped = stripNonContent(indexText);
  }

  if (indexStripped !== null) {
    const viewsSection = sectionBody(indexStripped, VIEWS_HEADING);
    if (viewsSection !== null) {
      for (const target of extractLinks(viewsSection)) {
        const resolved = resolveLinkTarget(archDir, target);
        if (!resolved) continue;
        const key = pathKey(root, resolved.absolute);
        viewLinkedKeys.add(key);
        if (!viewKeys.has(key)) {
          push('error', 'arch-dead-view-link', indexFileRel, `link target missing: ${toPosix(target)}`);
        }
      }
    }

    const rosterSection = sectionBody(indexStripped, ROSTER_HEADING);
    if (rosterSection !== null) {
      for (const target of extractLinks(rosterSection)) {
        const resolved = resolveLinkTarget(archDir, target);
        if (!resolved) continue;
        const key = classifyAdrLink(resolved.absolute, indexFileRel, toPosix(target), 'arch-invalid-adr-ref');
        if (key) rosterKeys.add(key);
      }
    }
  }

  // Stable ADRs must be projected, with or without an index file: a split `--adr-dir`
  // without `--arch-dir` is reported as both a missing index and an unprojected ADR.
  for (const [key, info] of adrByKey) {
    if (info.status !== 'stable' || rosterKeys.has(key)) continue;
    push('error', 'arch-missing-stable-adr', info.fileRel, 'stable ADR missing from `## Active ADR Roster`');
  }

  const views = [];
  for (const rel of viewFiles) {
    const absolute = path.resolve(archDir, rel);
    const fileRel = pathKey(root, absolute);
    const text = readText(absolute);
    for (const problem of validateFrontmatter(text, 'architecture').problems) {
      push('error', 'arch-frontmatter', fileRel, problem);
    }
    const stripped = stripNonContent(text);

    const decisionKeys = [];
    for (const target of extractLinks(sectionBody(stripped, DECISIONS_HEADING) ?? '')) {
      const resolved = resolveLinkTarget(path.dirname(absolute), target);
      if (!resolved) continue;
      const key = classifyAdrLink(resolved.absolute, fileRel, toPosix(target), 'arch-view-invalid-adr-ref');
      if (key) decisionKeys.push(key);
    }

    const anchors = anchorItems(sectionBody(stripped, ANCHORS_HEADING));
    for (const anchor of anchors) {
      if (anchorExists(root, rootReal, anchor)) continue;
      const code = isGlobPattern(anchor) ? 'arch-anchor-empty-glob' : 'arch-anchor-missing';
      push('error', code, fileRel, `\`${anchor}\` matches nothing in the worktree`);
    }

    if (indexPresent && !viewLinkedKeys.has(fileRel)) {
      push('error', 'arch-orphan-view', fileRel, 'view is not linked from `ARCHITECTURE.md`');
    }

    views.push({
      fileRel,
      decisionKeys,
      matchers: anchors.map((anchor) => createAnchorMatcher(root, rootReal, anchor)).filter(Boolean),
    });
  }

  // Optional read-only drift pre-check against `<base>`.
  if (base) {
    const oid = resolveBaseOid(root, base);
    const changed = oid === null ? null : changedWorktreePaths(root, oid);
    if (changed === null) {
      push('warning', 'arch-base-unreadable', scope.archDir, `could not read git state against \`${base}\``);
    } else {
      for (const view of views) {
        if (!view.matchers.length) continue;
        // Suppression is per view: only THIS view or an ADR it actually links counts.
        if (changed.has(view.fileRel)) continue;
        if (view.decisionKeys.some((key) => changed.has(key))) continue;
        const overlapped = [...changed].some(
          (relPath) => relPath !== view.fileRel && view.matchers.some((matcher) => matcher(relPath)),
        );
        if (!overlapped) continue;
        push(
          'warning',
          'arch-anchor-drift',
          view.fileRel,
          `changed files overlap \`## Scope & Anchors\` without a view or ADR update (base \`${base}\`)`,
        );
      }
    }
  }

  return scope;
}

/* --------------------------------------------------------------- scope: memory */

// Legacy `.agent/memory/` is read-only forever: anomalies are advisory warnings only.
function checkMemory({ root, memoryDir }) {
  const scope = {
    status: 'ok',
    readOnly: true,
    nonBlocking: true,
    dir: displayPath(root, memoryDir),
    issues: [],
  };
  const warn = (code, file, message) => scope.issues.push(issue('warning', code, file, message));
  if (!isDirectory(memoryDir)) {
    scope.status = 'skipped';
    return scope;
  }
  const indexName = 'MEMORY.md';
  const indexPath = path.join(memoryDir, indexName);
  const dirLabel = `${scope.dir}/`;
  const cases = listMarkdownTop(memoryDir).filter((name) => MEMORY_CASE_RE.test(name));
  const caseSet = new Set(cases);

  if (!isRegularFile(indexPath)) {
    warn('legacy-memory-missing-index', dirLabel, '`MEMORY.md` index is missing');
    return scope;
  }

  const referenced = new Set();
  for (const target of extractLinks(readText(indexPath))) {
    const resolved = resolveLinkTarget(memoryDir, target);
    if (!resolved) continue;
    const name = resolved.value.replace(/^\.\//, '').replace(/^\/+/, '').replace(/^\.agent\/memory\//, '');
    if (!name || name.includes('/')) continue;
    referenced.add(name);
    if (!caseSet.has(name)) {
      warn('legacy-memory-dead-link', pathKey(root, indexPath), `link target missing: ${name}`);
    }
  }
  for (const name of cases) {
    if (referenced.has(name)) continue;
    warn('legacy-memory-orphan-case', `${dirLabel}${name}`, 'case is not linked from `MEMORY.md`');
  }
  return scope;
}

/* ---------------------------------------------------------------- orchestration */

function normalizeOptions(raw = {}) {
  const root = path.resolve(String(raw.root ?? process.cwd()));
  const resolveDir = (value) => path.resolve(root, String(value));
  const archDir = resolveDir(raw.archDir ?? '.agent/architecture');
  const only = Array.isArray(raw.only)
    ? raw.only.map((value) => String(value).trim().toLowerCase()).filter(Boolean)
    : String(raw.only ?? SCOPES.join(','))
        .split(',')
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean);
  return {
    root,
    lessonsDir: resolveDir(raw.lessonsDir ?? '.agent/lessons'),
    archDir,
    // `--adr-dir` overrides the default `<arch-dir>/adr` for split layouts.
    adrDir: raw.adrDir ? resolveDir(raw.adrDir) : path.join(archDir, 'adr'),
    tasksDir: resolveDir(raw.tasksDir ?? '.agent/tasks'),
    memoryDir: resolveDir(raw.memoryDir ?? '.agent/memory'),
    base: raw.base ? String(raw.base) : null,
    only: only.length ? only : [...SCOPES],
    json: Boolean(raw.json),
  };
}

// Run every enabled scope and return `{ report, exitCode }`. Pure read-only.
export function runKnowledgeCheck(rawOptions = {}) {
  const options = normalizeOptions(rawOptions);
  const scopes = {};
  if (options.only.includes('lessons')) {
    scopes.lessons = checkLessons(options);
  }
  if (options.only.includes('architecture')) {
    scopes.architecture = checkArchitecture(options);
  }
  if (options.only.includes('memory')) {
    scopes.memory = checkMemory(options);
  }

  const allIssues = Object.values(scopes).flatMap((scope) => scope.issues ?? []);
  const errors = allIssues.filter((entry) => entry.severity === 'error');
  const warnings = allIssues.filter((entry) => entry.severity === 'warning');
  const skipped = SCOPES.filter((name) => scopes[name]?.status === 'skipped');

  for (const [name, scope] of Object.entries(scopes)) {
    if (scope.status === 'skipped') continue;
    const blocking = name === 'memory' ? false : (scope.issues ?? []).some((entry) => entry.severity === 'error');
    scope.status = blocking ? 'fail' : 'ok';
  }

  const report = {
    ok: errors.length === 0,
    root: toPosix(options.root),
    summary: { errors: errors.length, warnings: warnings.length, skipped },
    scopes,
  };
  return { report, exitCode: errors.length ? 1 : 0 };
}

/* ----------------------------------------------------------------------- output */

const HELP = `Usage: node knowledge-check.mjs [options]

Deterministic, read-only knowledge-store check for the task-workflow skill.

Options:
  --root <dir>          repository root to inspect (default: cwd)
  --lessons-dir <dir>   lessons store (default: .agent/lessons)
  --arch-dir <dir>      architecture store (default: .agent/architecture)
  --adr-dir <dir>       ADR store (default: <arch-dir>/adr)
  --tasks-dir <dir>     task records for dangling refs (default: .agent/tasks)
  --memory-dir <dir>    legacy read-only memory store (default: .agent/memory)
  --base <git-ref>      add a read-only Scope & Anchors drift pre-check
  --only <csv>          subset of lessons,architecture,memory
  --json                emit the deterministic JSON report
  -h, --help            show this help

Exit codes: 0 clean, 1 blocking errors, 2 usage error.
`;

function formatHuman(report) {
  const lines = [];
  for (const [name, scope] of Object.entries(report.scopes)) {
    for (const entry of scope.issues ?? []) {
      lines.push(`  ${entry.severity} ${entry.code} ${entry.file}: ${entry.message}`);
    }
    lines.push(
      `  scope ${name}: ${scope.status}` +
        (scope.metrics ? ` (${Object.entries(scope.metrics).map(([key, value]) => `${key}=${value}`).join(', ')})` : ''),
    );
  }
  const blocking = report.summary.errors;
  const headline = report.ok
    ? `ok: knowledge check clean (${report.summary.warnings} warning(s))`
    : `fail: ${blocking} blocking error(s), ${report.summary.warnings} warning(s)`;
  return [headline, ...lines].join('\n');
}

/* -------------------------------------------------------------------------- CLI */

const VALUE_FLAGS = {
  '--root': 'root',
  '--lessons-dir': 'lessonsDir',
  '--arch-dir': 'archDir',
  '--adr-dir': 'adrDir',
  '--tasks-dir': 'tasksDir',
  '--memory-dir': 'memoryDir',
  '--base': 'base',
  '--only': 'only',
};

// Tokens that can never be the value of a value-taking flag. Any argument starting with
// `-` is a flag, never a value: `--arch-dir --bogus` (or a trailing `--root -x`) must be a
// usage error instead of silently consuming the next flag as a path. Values that legitimately
// begin with `-` go through the `--flag=value` form, which is parsed separately below.
function parseArgv(argv) {
  const options = { json: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = String(argv[index]);
    if (arg === '-h' || arg === '--help') {
      options.help = true;
      continue;
    }
    if (arg === '--json') {
      options.json = true;
      continue;
    }
    const eq = arg.indexOf('=');
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    const key = VALUE_FLAGS[flag];
    if (!key) return { error: `unknown argument: ${arg}` };
    if (eq === -1) {
      const next = argv[index + 1];
      if (next === undefined || next === '' || String(next).startsWith('-')) {
        return { error: `missing value for ${flag}` };
      }
      options[key] = String(next);
      index += 1;
      continue;
    }
    const value = arg.slice(eq + 1);
    if (value === '') return { error: `missing value for ${flag}` };
    options[key] = value;
  }
  if (options.help) return { options };
  const only = String(options.only ?? SCOPES.join(','))
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const unknownScope = only.find((value) => !SCOPES.includes(value));
  if (unknownScope) return { error: `unknown scope for --only: ${unknownScope}` };
  return { options: { ...options, only } };
}

function isReadableDirectory(target) {
  try {
    if (!fs.statSync(target).isDirectory()) return false;
    fs.accessSync(target, fs.constants.R_OK);
    fs.readdirSync(target);
    return true;
  } catch {
    return false;
  }
}

function isDirectInvocation() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    const self = pathToFileURL(fs.realpathSync(fileURLToPath(import.meta.url))).href;
    return pathToFileURL(fs.realpathSync(entry)).href === self;
  } catch {
    return false;
  }
}

function main(argv) {
  const parsed = parseArgv(argv);
  if (parsed.error) {
    console.error(`knowledge-check: ${parsed.error}`);
    console.error('run `node knowledge-check.mjs --help` for usage');
    return 2;
  }
  if (parsed.options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const root = path.resolve(String(parsed.options.root ?? process.cwd()));
  if (!isReadableDirectory(root)) {
    console.error(`knowledge-check: --root is not a readable directory: ${root}`);
    return 2;
  }
  const { report, exitCode } = runKnowledgeCheck({ ...parsed.options, root });
  if (parsed.options.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatHuman(report)}\n`);
  }
  return exitCode;
}

if (isDirectInvocation()) {
  process.exitCode = main(process.argv.slice(2));
}
