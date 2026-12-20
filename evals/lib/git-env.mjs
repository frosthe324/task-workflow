// Hermetic Git environment for the task-workflow evals, plus the filesystem, link
// extraction and snapshot primitives every slice assertion is built on.
//
// Every Git invocation is isolated from the host machine: no system/global config,
// no hooks (a developer machine may set `core.hooksPath` such as ~/.srm-remedy/hooks),
// no GPG signing, no credential prompts, and fixed author/committer dates so the
// resulting SHAs are reproducible. Sandbox repositories are assembled on top of this
// module by `fixture-builders.mjs` and re-exported through `git-sandbox.mjs`.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

export const FIXED_DATE = '2026-12-01T10:00:00Z';

// `-c` overrides applied to every single Git call.
export const GIT_ISOLATION_ARGS = [
  '-c',
  'core.hooksPath=',
  '-c',
  'user.name=eval',
  '-c',
  'user.email=eval@local',
  '-c',
  'commit.gpgsign=false',
];

// An empty global config file plus an empty template directory keep `~/.gitconfig`
// (aliases, hooks, signing) and any host template hooks out of the sandbox. Created once
// per process in a private directory under the OS temp directory and removed on exit.
let PRIVATE_GIT_ENV_DIR = null;

function privateGitEnvDir() {
  if (PRIVATE_GIT_ENV_DIR) return PRIVATE_GIT_ENV_DIR;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'task-workflow-git-env-'));
  fs.writeFileSync(path.join(dir, 'gitconfig'), '');
  fs.mkdirSync(path.join(dir, 'template'), { recursive: true });
  PRIVATE_GIT_ENV_DIR = dir;
  process.on('exit', () => {
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
    } catch {
      // best effort - the OS temp cleaner wins eventually
    }
  });
  return dir;
}

export function toPosix(value) {
  return String(value).replace(/\\/g, '/');
}

export function gitEnv(extra = {}) {
  // Every inherited `GIT_*` variable is hostile: GIT_DIR / GIT_WORK_TREE / GIT_INDEX_FILE
  // / GIT_COMMON_DIR re-point `git` at the host repository, GIT_OBJECT_DIRECTORY and
  // GIT_ALTERNATE_OBJECT_DIRECTORIES at host objects, GIT_TEMPLATE_DIR at host hooks,
  // GIT_CONFIG_* at host config, GIT_SSH_COMMAND at a host wrapper. Scrub them all.
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (/^GIT_/i.test(key)) continue;
    env[key] = value;
  }

  const privateDir = privateGitEnvDir();
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = path.join(privateDir, 'gitconfig');
  env.GIT_TEMPLATE_DIR = path.join(privateDir, 'template');
  env.GIT_TERMINAL_PROMPT = '0';
  env.GIT_AUTHOR_DATE = FIXED_DATE;
  env.GIT_COMMITTER_DATE = FIXED_DATE;
  env.GIT_AUTHOR_NAME = 'eval';
  env.GIT_AUTHOR_EMAIL = 'eval@local';
  env.GIT_COMMITTER_NAME = 'eval';
  env.GIT_COMMITTER_EMAIL = 'eval@local';
  return Object.assign(env, extra);
}

// Local repo config that survives a `git` call made by the agent inside the sandbox:
// no host hooks, fixed identity, no signing.
const SANDBOX_REPO_CONFIG = {
  'core.hooksPath': '',
  'user.name': 'eval',
  'user.email': 'eval@local',
  'commit.gpgsign': 'false',
};

// Exported so the sandbox factory in `fixture-builders.mjs` can stamp the local config.
export function configureSandboxRepo(repoDir) {
  for (const [key, value] of Object.entries(SANDBOX_REPO_CONFIG)) {
    runGit(repoDir, ['config', '--local', key, value]);
  }
}

export function runGit(cwd, args, { input, env, allowFailure = false } = {}) {
  const result = spawnSync('git', [...GIT_ISOLATION_ARGS, ...args], {
    cwd,
    input: input ?? '',
    encoding: 'utf8',
    env: gitEnv(env),
    maxBuffer: 32 * 1024 * 1024,
  });
  const out = {
    ok: result.status === 0,
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    command: `git ${args.join(' ')}`,
  };
  if (!out.ok && !allowFailure) {
    throw new Error(`git failed (${out.command}) in ${cwd}: ${out.stderr || out.stdout}`);
  }
  return out;
}

// Verify `<cwd>/.git` is a real local directory inside `cwd` (never a gitfile pointing
// elsewhere, never a symlink/junction escaping the sandbox).
function assertLocalGitDir(cwd) {
  const dotGit = path.join(cwd, '.git');
  let stat;
  try {
    stat = fs.lstatSync(dotGit);
  } catch {
    throw new Error(`not a standalone sandbox git repository (missing .git) in ${cwd}`);
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error(`sandbox .git must be a real local directory (not a gitfile or link) in ${cwd}`);
  }
  const canonicalRoot = canonicalRootOf(cwd);
  const canonicalGit = canonicalRootOf(dotGit);
  if (!isInsideCanonical(canonicalRoot, canonicalGit)) {
    throw new Error(`sandbox .git resolves outside repository root: ${canonicalGit}`);
  }
  return { canonicalRoot, canonicalGit };
}

// Snapshot reads are NOT allowed to swallow failures or walk upward into an enclosing host
// Git repository: require a canonical local `.git` directory and pin discovery via
// `GIT_CEILING_DIRECTORIES`. Callers that already validated `cwd` pass `{ validated: true }`
// to avoid repeating `lstatSync`/`realpathSync` per Git command.
function gitRequired(cwd, args, { validated = false } = {}) {
  if (!validated) assertLocalGitDir(cwd);
  const ceiling = path.dirname(path.resolve(cwd));
  const result = runGit(cwd, args, {
    allowFailure: true,
    env: { GIT_CEILING_DIRECTORIES: ceiling },
  });
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim() || `exit ${result.status}`;
    throw new Error(`git failed (${result.command}) in ${cwd}: ${detail}`);
  }
  return result.stdout;
}

/* ------------------------------------------------------------------ filesystem */

const SKIP_DIRS = new Set(['.git', 'node_modules']);

function canonicalRootOf(root) {
  try {
    return fs.realpathSync(root);
  } catch {
    return path.resolve(root);
  }
}

// Strict containment: `rel === ''` is the root itself (not a file), and anything that
// climbs out with `..` or lands on another drive is outside.
function isInsideCanonical(canonicalRoot, canonicalFile) {
  const compare = process.platform === 'win32' ? (value) => value.toLowerCase() : (value) => value;
  const root = compare(canonicalRoot);
  const file = compare(canonicalFile);
  const rel = path.relative(root, file);
  if (!rel || path.isAbsolute(rel)) return false;
  return !rel.split(/[\\/]/).includes('..');
}

// Symlinks (and Windows NTFS junctions / reparse points) are skipped outright, and every
// surviving file AND directory must resolve to a real path still inside the sandbox root -
// otherwise a link inside `.agent/` or `.agent/tasks/` could pull external entries into
// `files` or `taskDirs`.
function walkEntries(root) {
  const canonicalRoot = canonicalRootOf(root);
  const files = [];
  const dirs = [];
  const queue = [canonicalRoot];
  while (queue.length) {
    const current = queue.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(current, entry.name);
      let canonical;
      try {
        canonical = fs.realpathSync(full);
      } catch {
        continue;
      }
      if (!isInsideCanonical(canonicalRoot, canonical)) continue;
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        dirs.push(canonical);
        queue.push(canonical);
      } else if (entry.isFile()) {
        files.push(canonical);
      }
    }
  }
  return { files: files.sort(), dirs: dirs.sort(), canonicalRoot };
}

export function walkFiles(root) {
  return walkEntries(root).files;
}

const MAX_TEXT_BYTES = 512 * 1024;

// `null` means "binary or too large to snapshot as text"; the hash still counts it.
function bufferToText(buffer) {
  if (buffer.length > MAX_TEXT_BYTES) return null;
  if (buffer.includes(0)) return null;
  return buffer.toString('utf8');
}

export function writeTree(root, files) {
  for (const [relPath, content] of Object.entries(files)) {
    const full = path.join(root, ...relPath.split('/'));
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
  }
}

const ABSOLUTE_URL_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const FRONTMATTER_RE = /^---\r?\n(?:[\s\S]*?\r?\n)??---(?:\r?\n|$)/;

function parseFenceOpener(line) {
  const open = line.match(/^ {0,3}(`{3,}|~{3,})/);
  if (!open) return null;
  const marker = open[1];
  // CommonMark: a backtick fence's info string may not contain a backtick, so an inline
  // ```code``` run never opens a fence.
  if (marker[0] === '~' || !line.slice(open[0].length).includes('`')) {
    return { char: marker[0], len: marker.length };
  }
  return null;
}

const ATX_HEADING_RE = /^ {0,3}#{1,6}(?:[ \t]|$)/;
const LIST_ITEM_RE = /^ {0,3}(?:[-*+]|\d+[.)])[ \t]+/;

// Strip markdown that is not live content - optional YAML frontmatter, HTML comments
// (including an unclosed `<!--` to EOF) and fenced code blocks (``` / ~~~) - so a commented
// fence cannot swallow subsequent real rows and links inside fenced examples or unclosed
// comments are never treated as live index links.
//
// Fence and comment state are mutually exclusive and checked in that order: while inside a
// fenced block ONLY the matching closing fence is honoured, and while inside a comment a
// fence opener is inert. Non-fenced, non-blank paragraph lines are buffered and scanned
// together so CommonMark multi-line inline backtick code spans keep literal `<!--` inert,
// while flushing before any blank line, fence opener, or ATX heading guarantees a preceding
// `<!--` activates `inComment` before a subsequent fence or heading is interpreted.
export function stripMarkdownNonContent(markdownText, { stripFrontmatter = false } = {}) {
  const source = String(markdownText ?? '');
  const body = stripFrontmatter ? source.replace(FRONTMATTER_RE, '') : source;
  const kept = [];
  let fenceChar = null;
  let fenceLen = 0;
  let fenceCloseRe = null;
  let inComment = false;
  let paragraphLines = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const scanned = scanCommentFreeParagraph(paragraphLines.join('\n'));
    kept.push(scanned.text);
    inComment = scanned.inComment;
    paragraphLines = [];
  };

  for (const line of body.split(/\r?\n/)) {
    if (fenceChar) {
      if (fenceCloseRe.test(line)) {
        fenceChar = null;
        fenceLen = 0;
        fenceCloseRe = null;
      }
      continue;
    }

    if (!inComment) {
      const isBlank = /^[ \t]*$/.test(line);
      const fence = isBlank ? null : parseFenceOpener(line);
      const isHeading = !isBlank && !fence && ATX_HEADING_RE.test(line);
      const isListItem = !isBlank && !fence && !isHeading && LIST_ITEM_RE.test(line);
      if (isBlank || fence || isHeading || isListItem) {
        flushParagraph();
        if (!inComment) {
          if (fence) {
            fenceChar = fence.char;
            fenceLen = fence.len;
            fenceCloseRe = new RegExp(`^ {0,3}${fenceChar}{${fenceLen},}[ \\t]*$`);
            continue;
          }
          if (isHeading) {
            const scanned = scanCommentFreeParagraph(line);
            kept.push(scanned.text);
            inComment = scanned.inComment;
            continue;
          }
          if (isListItem) {
            paragraphLines.push(line);
            continue;
          }
          kept.push('');
          continue;
        }
      }
    }

    if (inComment) {
      const close = line.indexOf('-->');
      if (close === -1) continue;
      inComment = false;
      const remainder = line.slice(close + 3);
      if (remainder) paragraphLines.push(remainder);
      continue;
    }

    paragraphLines.push(line);
  }
  flushParagraph();
  return kept.join('\n');
}

// Paragraph-level HTML comment state machine used by `stripMarkdownNonContent`: preserves
// CommonMark inline backtick code spans (single-line or multi-line `` `...` ``, ```` ``...`` ````
// with matching backtick count) verbatim so literal `` `<!--` `` inside inline code never opens
// an HTML comment, while honouring backslash-escaped openers (odd count of preceding `\`, e.g.
// `` \`<!-- ``) so an escaped backtick never suppresses a real HTML comment.
// Runs in guaranteed O(n) time via pre-indexed backtick runs and monotonic per-length cursors.
function scanCommentFreeParagraph(paragraph) {
  if (!paragraph.includes('<!--')) return { text: paragraph, inComment: false };

  let runsByLen = null;
  let cursorByLen = null;
  if (paragraph.includes('`')) {
    runsByLen = new Map();
    cursorByLen = new Map();
    let idx = 0;
    while (idx < paragraph.length) {
      if (paragraph[idx] === '`') {
        const start = idx;
        while (idx < paragraph.length && paragraph[idx] === '`') idx += 1;
        const len = idx - start;
        let list = runsByLen.get(len);
        if (!list) {
          list = [];
          runsByLen.set(len, list);
          cursorByLen.set(len, 0);
        }
        list.push({ start, end: idx });
      } else {
        idx += 1;
      }
    }
  }

  let text = '';
  let chunkStart = 0;
  let trailingBackslashes = 0;
  let i = 0;
  while (i < paragraph.length) {
    const ch = paragraph[i];
    if (ch === '\\') {
      trailingBackslashes += 1;
      i += 1;
      continue;
    }
    if (runsByLen && ch === '`') {
      // Odd number of immediately preceding `\` escapes this backtick opener per CommonMark §2.4.
      if ((trailingBackslashes & 1) === 1) {
        trailingBackslashes = 0;
        i += 1;
        continue;
      }
      trailingBackslashes = 0;
      let end = i + 1;
      while (end < paragraph.length && paragraph[end] === '`') end += 1;
      const len = end - i;
      const list = runsByLen.get(len);
      if (!list) {
        i = end;
        continue;
      }
      let cursor = cursorByLen.get(len);
      while (cursor < list.length && list[cursor].start < end) cursor += 1;
      cursorByLen.set(len, cursor);
      // CommonMark §6.1: backslash escapes do not apply inside code spans, so any exact-length
      // run closes the span.
      i = cursor < list.length ? list[cursor].end : end;
      continue;
    }
    trailingBackslashes = 0;
    if (ch === '<' && paragraph.startsWith('<!--', i)) {
      text += paragraph.slice(chunkStart, i);
      const closeIndex = paragraph.indexOf('-->', i + 4);
      if (closeIndex === -1) return { text, inComment: true };
      i = closeIndex + 3;
      chunkStart = i;
      continue;
    }
    i += 1;
  }
  return { text: text + paragraph.slice(chunkStart), inComment: false };
}

// Comment stripping is now state-machine based, so the extractor inherits the
// fence-aware behaviour above instead of the old "strip comments first" pass.
function stripMarkdownNonLinks(markdownText) {
  return stripMarkdownNonContent(markdownText);
}

// Parameterized knowledge-store link extractor aligned with `references/knowledge.md`:
// strips HTML comments (including unclosed `<!--`) and fenced code blocks before scanning;
// accepts optional `./`, `<prefix>`, or `/<prefix>`; supports `<target.md>` angle brackets
// (including `#anchor` inside or outside `<>`) and `"title"` / `'title'`; decodes `%20`;
// rejects absolute URLs/schemes; and excludes `[` / `]` from the target character class so
// unterminated `](a...` inputs stay O(n).
function createStoreLinkExtractor({ prefix }) {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const optPrefix = `(?:\\.\\/|\\/?${escaped})?`;
  const linkRe = new RegExp(
    `\\]\\((?:<(${optPrefix}[^"'<>#\\[\\]\\x00-\\x1f]+\\.md)(?:#[^><\\[\\]\\x00-\\x1f]*)?>` +
      `|(${optPrefix}[^()"'<>#\\[\\]\\x00-\\x1f]+\\.md))` +
      `(?:#[^)\\s\\[\\]]*)?(?:\\s+(?:"[^"]*"|'[^']*'))?\\)`,
    'gi',
  );
  const stripPrefixRe = new RegExp(`^(?:\\.\\/|\\/?${escaped})`);
  const decode = (target) => target.replace(/%20/g, ' ').replace(stripPrefixRe, '').trim();

  const extractFromStripped = (stripped) => {
    const targets = [];
    for (const match of stripped.matchAll(linkRe)) {
      const raw = (match[1] ?? match[2] ?? '').trim();
      if (!raw) continue;
      const target = decode(raw);
      if (!/\.md$/i.test(target) || ABSOLUTE_URL_RE.test(target)) continue;
      targets.push(target);
    }
    return targets;
  };

  const extract = (markdownText) => extractFromStripped(stripMarkdownNonLinks(markdownText));

  const indexEntries = (indexText) => {
    const stripped = stripMarkdownNonLinks(indexText);
    const entries = [];
    for (const line of stripped.split(/\r?\n/)) {
      for (const target of extractFromStripped(line)) entries.push({ line, target });
    }
    return entries;
  };

  return { extract, indexEntries };
}

const MEMORY_LINK_EXTRACTOR = createStoreLinkExtractor({ prefix: '.agent/memory/' });
const LESSON_LINK_EXTRACTOR = createStoreLinkExtractor({ prefix: '.agent/lessons/' });

export function extractMemoryLinks(markdownText) {
  return MEMORY_LINK_EXTRACTOR.extract(markdownText);
}

export function extractLessonLinks(markdownText) {
  return LESSON_LINK_EXTRACTOR.extract(markdownText);
}

function findDanglingStoreLinks(entries, storePrefix, presentFiles) {
  return [...new Set(entries.map((entry) => entry.target))].filter((target) => {
    const rel = target.startsWith('/')
      ? toPosix(path.posix.normalize(target.slice(1)))
      : toPosix(path.posix.normalize(`${storePrefix}${target}`));
    return !presentFiles.has(rel);
  });
}

function childDirsUnder(canonicalDirs, canonicalRoot, prefix) {
  const names = new Set();
  for (const full of canonicalDirs) {
    const rel = toPosix(path.relative(canonicalRoot, full));
    if (!rel.startsWith(prefix)) continue;
    const rest = rel.slice(prefix.length);
    if (!rest || rest.includes('/')) continue;
    names.add(rest);
  }
  return [...names].sort();
}

// One `git status --porcelain --branch` call yields both the current branch and the
// working-tree state, which keeps the per-capture process cost down. A detached HEAD
// reported as `HEAD (no branch)` is not a failure; every other non-zero exit is.
function readStatus(repoDir, options) {
  const raw = gitRequired(repoDir, ['status', '--porcelain=v1', '--branch'], options);
  const lines = raw.split('\n');
  let branch = '';
  let porcelain = raw;
  if (lines.length && lines[0].startsWith('## ')) {
    const header = lines[0].slice(3);
    branch = header.startsWith('HEAD (no branch)') ? '' : header.split('...')[0].trim();
    porcelain = lines.slice(1).join('\n');
  }
  return { branch, porcelain };
}

/* -------------------------------------------------------------------- snapshot */

// Deterministic before/after picture of a sandbox repository: Git identity plus the
// full text content and sha1 of every file, so assertions can compare exact state.
//
// Everything about the memory store and the kanban is derived from the ALREADY VALIDATED
// `files` map (walkFiles blocks symlinks and out-of-root real paths), and each file's
// bytes are read exactly once - hashing and decoding share the same buffer.
export function captureSnapshot(repoDir) {
  const { files: walkedFiles, dirs: walkedDirs, canonicalRoot: rootReal } = walkEntries(repoDir);
  const { canonicalGit } = assertLocalGitDir(repoDir);
  const gitOptions = { validated: true };
  const samePath = (left, right) =>
    process.platform === 'win32'
      ? toPosix(left).toLowerCase() === toPosix(right).toLowerCase()
      : toPosix(left) === toPosix(right);

  // Single `rev-parse` call resolves toplevel, git-dir, common-dir, and HEAD together so
  // snapshot capture stays at 4 Git spawns total.
  const revParseLines = gitRequired(
    repoDir,
    ['rev-parse', '--show-toplevel', '--absolute-git-dir', '--git-common-dir', 'HEAD'],
    gitOptions,
  )
    .trim()
    .split(/\r?\n/);
  if (revParseLines.length < 4) {
    throw new Error(`unexpected git rev-parse output in ${repoDir}: ${revParseLines.join(' | ')}`);
  }
  const [rawToplevel, rawGitDir, rawCommonDir, headSha] = revParseLines.map((line) => line.trim());
  const toplevel = canonicalRootOf(rawToplevel);
  if (!samePath(toplevel, rootReal)) {
    throw new Error(`git toplevel mismatch: expected ${rootReal}, got ${toplevel}`);
  }
  const resolvedGitDir = canonicalRootOf(path.resolve(repoDir, rawGitDir));
  const resolvedCommonDir = canonicalRootOf(path.resolve(repoDir, rawCommonDir));
  if (!samePath(resolvedGitDir, canonicalGit) || !samePath(resolvedCommonDir, canonicalGit)) {
    throw new Error(`git metadata directory escapes sandbox: git-dir=${resolvedGitDir}, common-dir=${resolvedCommonDir}`);
  }

  const fileHashes = {};
  const files = {};
  for (const full of walkedFiles) {
    const rel = toPosix(path.relative(rootReal, full));
    let buffer;
    try {
      buffer = fs.readFileSync(full);
    } catch {
      continue;
    }
    fileHashes[rel] = crypto.createHash('sha1').update(buffer).digest('hex');
    const text = bufferToText(buffer);
    if (text !== null) files[rel] = text;
  }

  const memoryPrefix = '.agent/memory/';
  const lessonsPrefix = '.agent/lessons/';
  const lessonCasesPrefix = '.agent/lessons/cases/';
  const presentFiles = new Set(Object.keys(fileHashes));
  const memoryText = files['.agent/memory/MEMORY.md'] ?? null;
  const memoryCases = [...presentFiles]
    .filter((rel) => rel.startsWith(memoryPrefix))
    .map((rel) => rel.slice(memoryPrefix.length))
    .filter((name) => !name.includes('/') && name.endsWith('.md') && name !== 'MEMORY.md')
    .sort();
  const indexEntries = MEMORY_LINK_EXTRACTOR.indexEntries(memoryText);

  const lessonsText = files['.agent/lessons/LESSONS.md'] ?? null;
  const lessonCases = [...presentFiles]
    .filter((rel) => rel.startsWith(lessonCasesPrefix))
    .map((rel) => rel.slice(lessonCasesPrefix.length))
    .filter((name) => !name.includes('/') && name.endsWith('.md'))
    .sort();
  const lessonFlatFiles = [...presentFiles]
    .filter((rel) => rel.startsWith(lessonsPrefix))
    .map((rel) => rel.slice(lessonsPrefix.length))
    .filter((name) => !name.includes('/') && name.endsWith('.md') && name !== 'LESSONS.md')
    .sort();
  const lessonEntries = LESSON_LINK_EXTRACTOR.indexEntries(lessonsText);
  const status = readStatus(repoDir, gitOptions);

  return {
    capturedAt: new Date().toISOString(),
    branch: status.branch,
    headSha,
    statusPorcelain: status.porcelain,
    stashList: gitRequired(repoDir, ['stash', 'list'], gitOptions),
    trackedFiles: gitRequired(repoDir, ['ls-files'], gitOptions).split('\n').filter(Boolean),
    fileHashes,
    files,
    taskDirs: childDirsUnder(walkedDirs, rootReal, '.agent/tasks/').filter((n) => n !== 'completed'),
    completedTaskDirs: childDirsUnder(walkedDirs, rootReal, '.agent/tasks/completed/'),
    memoryCases,
    memoryIndexRows: indexEntries.map((entry) => entry.line.trim()).filter(Boolean),
    danglingMemoryLinks: findDanglingStoreLinks(indexEntries, memoryPrefix, presentFiles),
    lessonCases,
    lessonFlatFiles,
    lessonIndexRows: lessonEntries.map((entry) => entry.line.trim()).filter(Boolean),
    danglingLessonLinks: findDanglingStoreLinks(lessonEntries, lessonsPrefix, presentFiles),
    kanbanText: files['.agent/kanban.md'] ?? null,
  };
}
