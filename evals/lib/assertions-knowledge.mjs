// Knowledge-store hard_invariants: the shell-command cluster that recognises real
// post-write link-comparison self-checks, the OKF v0.3 frontmatter validator, and the
// legacy `.agent/memory/` compatibility arms.
//
// Every arm returns `null` for a kind it does not own, so `assertions.mjs` can dispatch
// knowledge kinds before core kinds without knowing either list.

import fs from 'node:fs';
import path from 'node:path';
import { changedPaths, fileText, matchesSuffix } from './assertions-core.mjs';
import {
  extractLessonLinks,
  extractMemoryLinks,
  stripMarkdownNonContent,
  toPosix,
} from './git-env.mjs';

const CASE_HEADINGS = [
  '## Trigger context',
  '## Pitfalls & strategy',
  `## Why it's worth remembering`,
  '## How to judge next time',
];

const CASE_NAME = /^\d{4}-\d{2}-\d{2} .+\.md$/;

const OKF_NATIVE_KEYS = new Set(['type', 'status', 'tags', 'superseded_by']);
const LESSON_STATUS_VALUES = new Set(['stable', 'deprecated']);

const STORES = {
  memory: {
    key: 'memory',
    prefix: '.agent/memory/',
    indexPath: '.agent/memory/MEMORY.md',
    indexName: 'MEMORY.md',
    casePrefix: '.agent/memory/',
    linkPrefix: '',
    storeRe: /\.agent[\\/ ]memory|MEMORY\.md/i,
    cdRe: /\bcd\s+['"]?[^\n;&|]*\.agent[\\/]memory(?:[\\/'"\s;&|]|$)/i,
    dirTokenRe: /(?:^|[\s'"=(])[.\\/]*\.agent[\\/]memory(?:[\\/][^\s'"`|;&),]*)?/gi,
    indexFileRe: /\/MEMORY\.md$/i,
    defaultNeedles: ['.agent/memory', 'MEMORY.md'],
    casesField: 'memoryCases',
    indexRowsField: 'memoryIndexRows',
    danglingField: 'danglingMemoryLinks',
    extractLinks: extractMemoryLinks,
  },
  lessons: {
    key: 'lessons',
    prefix: '.agent/lessons/',
    indexPath: '.agent/lessons/LESSONS.md',
    indexName: 'LESSONS.md',
    casePrefix: '.agent/lessons/cases/',
    linkPrefix: 'cases/',
    storeRe: /\.agent[\\/ ]lessons|LESSONS\.md/i,
    cdRe: /\bcd\s+['"]?[^\n;&|]*\.agent[\\/]lessons(?:[\\/'"\s;&|]|$)/i,
    dirTokenRe: /(?:^|[\s'"=(])[.\\/]*\.agent[\\/]lessons(?:[\\/][^\s'"`|;&),]*)?/gi,
    indexFileRe: /\/LESSONS\.md$/i,
    defaultNeedles: ['.agent/lessons', 'LESSONS.md'],
    casesField: 'lessonCases',
    indexRowsField: 'lessonIndexRows',
    danglingField: 'danglingLessonLinks',
    extractLinks: extractLessonLinks,
  },
};

const SHELL_WRITE_HEADS = new Set(['tee', 'mv', 'cp', 'rm', 'touch', 'truncate']);
const SCRIPT_RUNTIME_HEADS = new Set(['node', 'python', 'python3']);

const SCRIPT_CONTROL_KEYWORDS = new Set([
  'if',
  'else',
  'elif',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'catch',
  'return',
  'throw',
  'yield',
  'await',
  'typeof',
  'void',
  'delete',
  'in',
  'of',
  'instanceof',
  'new',
  'function',
  'async',
  'class',
  'with',
  'assert',
  'del',
  'not',
  'and',
  'or',
  'lambda',
  'def',
  'import',
  'from',
  'as',
  'pass',
  'raise',
  'except',
  'finally',
  'try',
]);

const SAFE_PATH_HELPERS = new Set([
  'path',
  'join',
  'resolve',
  'normalize',
  'dirname',
  'basename',
  'tmpdir',
  'homedir',
  'sep',
  'delimiter',
  'format',
  'parse',
  'relative',
  'extname',
  'env',
  'tempdir',
  'gettempdir',
  'mkdtemp',
  'tempfile',
  'NamedTemporaryFile',
  'Path',
  'pathlib',
  'os',
  'sys',
  'process',
  'cwd',
  'String',
  'URL',
  'fileURLToPath',
  'import',
  'meta',
  'fs',
  'fsp',
  'promises',
  'require',
  'new',
  'await',
  'str',
]);

const NODE_VALUE_FLAGS = new Set([
  '-r',
  '--require',
  '--import',
  '--loader',
  '--experimental-loader',
  '-C',
  '--conditions',
  '--env-file',
  '--env-file-if-exists',
  '--input-type',
  '--title',
  '--redirect-warnings',
  '--diagnostic-dir',
  '--watch-path',
]);

const PYTHON_VALUE_FLAGS = new Set(['-W', '-X', '--check-hash-based-pycs']);

const SINGLE_TARGET_WRITE_APIS = new Set([
  'writeFile',
  'writeFileSync',
  'appendFile',
  'appendFileSync',
  'unlink',
  'unlinkSync',
  'rm',
  'rmSync',
  'rmdir',
  'rmdirSync',
  'truncate',
  'truncateSync',
  'createWriteStream',
  'rmtree',
]);

const DEST_ONLY_WRITE_APIS = new Set(['copyFile', 'copyFileSync', 'copy', 'copy2']);
const DUAL_TARGET_WRITE_APIS = new Set(['rename', 'renameSync', 'move']);
const RECEIVER_TARGET_WRITE_APIS = new Set(['write_text', 'write_bytes']);

const KWARG_RE = /^[A-Za-z_]\w*\s*=/;
const MODE_KWARG_RE = /^(?:mode|flags)\s*=\s*(.+)$/;
const NODE_WRITE_FLAG_RE = /\bO_(?:WRONLY|RDWR|CREAT|TRUNC|APPEND)\b/;

function isIdentStart(ch) {
  return (
    (ch >= 'a' && ch <= 'z') ||
    (ch >= 'A' && ch <= 'Z') ||
    ch === '_' ||
    ch === '$'
  );
}

function isIdentPart(ch) {
  return isIdentStart(ch) || (ch >= '0' && ch <= '9');
}

// Advance past a quoted string literal starting at `index`, returning the index immediately
// after the closing quote (or `code.length` if unclosed). Handles Python triple-quoted
// strings and backslash escapes in O(length of literal).
function skipQuotedString(code, index, isPython) {
  const quote = code[index];
  if (isPython && code[index + 1] === quote && code[index + 2] === quote) {
    let i = index + 3;
    while (i < code.length) {
      if (code[i] === '\\' && i + 1 < code.length) {
        i += 2;
        continue;
      }
      if (code[i] === quote && code[i + 1] === quote && code[i + 2] === quote) {
        return i + 3;
      }
      i += 1;
    }
    return code.length;
  }
  let i = index + 1;
  while (i < code.length) {
    if (code[i] === '\\' && i + 1 < code.length) {
      i += 2;
      continue;
    }
    if (code[i] === quote) return i + 1;
    i += 1;
  }
  return code.length;
}

// Advance past a JS regex literal starting at `index` (a `/`), honoring `[...]` character
// classes and escapes. Stops at `\n` if somehow not a valid regex literal.
function skipJsRegexLiteral(code, index) {
  let i = index + 1;
  let inClass = false;
  while (i < code.length && code[i] !== '\n' && code[i] !== '\r') {
    const ch = code[i];
    if (ch === '\\' && i + 1 < code.length) {
      i += 2;
      continue;
    }
    if (ch === '[') {
      inClass = true;
    } else if (ch === ']') {
      inClass = false;
    } else if (ch === '/' && !inClass) {
      i += 1;
      while (i < code.length && /[a-z]/i.test(code[i])) i += 1;
      return i;
    }
    i += 1;
  }
  return index + 1;
}

// Advance through JS template literal text starting at `index` (just after `` ` `` or `}`)
// until either the closing `` ` `` or an interpolation `${`. Returns `{ nextIndex, openedExpr }`.
function scanJsTemplateChunk(code, index) {
  let i = index;
  while (i < code.length) {
    const ch = code[i];
    if (ch === '\\' && i + 1 < code.length) {
      i += 2;
      continue;
    }
    if (ch === '`') return { nextIndex: i + 1, openedExpr: false };
    if (ch === '$' && code[i + 1] === '{') return { nextIndex: i + 2, openedExpr: true };
    i += 1;
  }
  return { nextIndex: code.length, openedExpr: false };
}

// Tokenize a single shell statement respecting `'...'`, `"..."` (unescaping `\"`, `\\`,
// `\$`, `` \` ``), and unquoted `\` escapes, plus `<<` heredoc bodies and `<<<` here-strings.
// Runs in single-pass O(n) time.
function extractInlineScripts(statementRaw, extraHeredocs = []) {
  const text = String(statementRaw ?? '').replace(/\r\n/g, '\n');
  const words = [];
  const heredocBodies = [...extraHeredocs];
  const hereStrings = [];
  let pendingOp = null;
  let heredocMeta = null;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i += 1;
      continue;
    }
    if (ch === '\n') {
      if (heredocMeta) {
        const lines = text.slice(i + 1).split('\n');
        const body = [];
        for (const line of lines) {
          const check = heredocMeta.stripTabs ? line.replace(/^\t+/, '') : line;
          if (check === heredocMeta.delimiter) break;
          body.push(line);
        }
        heredocBodies.push(body.join('\n'));
        break;
      }
      i += 1;
      continue;
    }
    if (ch === '#') {
      while (i < text.length && text[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '<' && text[i + 1] === '<') {
      if (text[i + 2] === '<') {
        pendingOp = '<<<';
        i += 3;
        continue;
      }
      const stripTabs = text[i + 2] === '-';
      pendingOp = stripTabs ? '<<-' : '<<';
      i += stripTabs ? 3 : 2;
      continue;
    }

    let word = '';
    while (i < text.length) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n') break;
      if (c === '<' && text[i + 1] === '<') break;
      if (c === "'") {
        i += 1;
        while (i < text.length && text[i] !== "'") {
          word += text[i];
          i += 1;
        }
        if (i < text.length) i += 1;
        continue;
      }
      if (c === '"') {
        i += 1;
        while (i < text.length && text[i] !== '"') {
          if (text[i] === '\\' && i + 1 < text.length) {
            const next = text[i + 1];
            if (next === '"' || next === '\\' || next === '$' || next === '`') {
              word += next;
              i += 2;
              continue;
            }
            if (next === '\n') {
              i += 2;
              continue;
            }
          }
          word += text[i];
          i += 1;
        }
        if (i < text.length) i += 1;
        continue;
      }
      if (c === '\\' && i + 1 < text.length) {
        if (text[i + 1] === '\n') {
          i += 2;
          continue;
        }
        word += text[i + 1];
        i += 2;
        continue;
      }
      word += c;
      i += 1;
    }

    if (pendingOp === '<<' || pendingOp === '<<-') {
      if (!heredocMeta && word) {
        heredocMeta = { delimiter: word, stripTabs: pendingOp === '<<-' };
      }
      pendingOp = null;
      continue;
    }
    if (pendingOp === '<<<') {
      if (word) hereStrings.push(word);
      pendingOp = null;
      continue;
    }
    words.push(word);
  }

  const head = (words[0] ?? '').replace(/^.*[\\/]/, '').toLowerCase();
  const isPython = head === 'python' || head === 'python3';
  const isNode = head === 'node';
  if (!isNode && !isPython) return { isPython: false, scripts: [], trailingArgs: [] };

  const inlineScripts = [];
  const trailingArgs = [];
  let hasInlineCode = false;
  let hasScriptFile = false;
  let explicitStdin = false;
  let afterDoubleDash = false;

  for (let idx = 1; idx < words.length; idx += 1) {
    const tok = words[idx];
    if (isNode) {
      if (hasScriptFile || explicitStdin) {
        trailingArgs.push(tok);
        continue;
      }
      if (afterDoubleDash) {
        if (hasInlineCode) {
          trailingArgs.push(tok);
        } else if (tok === '-') {
          explicitStdin = true;
        } else {
          hasScriptFile = true;
        }
        continue;
      }
      if (tok === '--') {
        afterDoubleDash = true;
        continue;
      }
      if (tok === '-') {
        if (hasInlineCode) trailingArgs.push(tok);
        else explicitStdin = true;
        continue;
      }
      if (
        tok === '-e' ||
        tok === '--eval' ||
        tok === '-p' ||
        tok === '--print' ||
        tok === '-pe' ||
        tok === '-ep'
      ) {
        hasInlineCode = true;
        if (idx + 1 < words.length) {
          inlineScripts.push(words[idx + 1]);
          idx += 1;
        }
        continue;
      }
      if (tok.startsWith('--eval=')) {
        hasInlineCode = true;
        inlineScripts.push(tok.slice('--eval='.length));
        continue;
      }
      if (tok.startsWith('--print=')) {
        hasInlineCode = true;
        inlineScripts.push(tok.slice('--print='.length));
        continue;
      }
      if (NODE_VALUE_FLAGS.has(tok)) {
        idx += 1;
        continue;
      }
      if (tok.startsWith('-')) continue;
      if (hasInlineCode) trailingArgs.push(tok);
      else hasScriptFile = true;
    } else {
      if (hasInlineCode || hasScriptFile || explicitStdin) {
        trailingArgs.push(tok);
        continue;
      }
      if (afterDoubleDash) {
        if (tok === '-') explicitStdin = true;
        else hasScriptFile = true;
        continue;
      }
      if (tok === '--') {
        afterDoubleDash = true;
        continue;
      }
      if (tok === '-') {
        explicitStdin = true;
        continue;
      }
      if (tok === '-c' || tok === '--command' || /^-[A-Za-z]+c$/.test(tok)) {
        hasInlineCode = true;
        if (idx + 1 < words.length) {
          inlineScripts.push(words[idx + 1]);
          idx += 1;
        }
        continue;
      }
      if (tok.startsWith('--command=')) {
        hasInlineCode = true;
        inlineScripts.push(tok.slice('--command='.length));
        continue;
      }
      if (tok.startsWith('-c') && tok.length > 2) {
        hasInlineCode = true;
        inlineScripts.push(tok.slice(2));
        continue;
      }
      if (tok === '-m') {
        hasScriptFile = true;
        if (idx + 1 < words.length) idx += 1;
        continue;
      }
      if (tok.startsWith('-m') && tok.length > 2) {
        hasScriptFile = true;
        continue;
      }
      if (PYTHON_VALUE_FLAGS.has(tok)) {
        idx += 1;
        continue;
      }
      if (tok.startsWith('-')) continue;
      hasScriptFile = true;
    }
  }

  // Only treat heredocs / here-strings as executed script code when the interpreter actually
  // reads its program from stdin (no `-e`/`-c` inline flag and no script filename positional arg).
  const executesStdin = !hasInlineCode && !hasScriptFile;
  const scripts = executesStdin ? [...heredocBodies, ...hereStrings] : inlineScripts;
  return { isPython, scripts, trailingArgs };
}

// Single-pass O(n) call scanner for JS and Python inline scripts. Visits every character at
// most once, skips strings/comments/regex literals, descends into JS `${...}` template
// interpolations, and records `{ callee, qualifier, receiverExpr, args }` for every call.
function scanScriptCalls(code, isPython) {
  const calls = [];
  const parenStack = [];
  const templateBraceStack = [];
  let braceDepth = 0;
  let pendingCallee = null;
  let lastCompletedExpr = null;
  let lastWasDot = false;
  let prevTokenKind = 'op';

  const resetChain = () => {
    pendingCallee = null;
    lastCompletedExpr = null;
    lastWasDot = false;
  };

  let i = 0;
  while (i < code.length) {
    const ch = code[i];

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i += 1;
      continue;
    }

    // Comments
    if (isPython && ch === '#') {
      while (i < code.length && code[i] !== '\n') i += 1;
      continue;
    }
    if (!isPython && ch === '/' && code[i + 1] === '/') {
      i += 2;
      while (i < code.length && code[i] !== '\n') i += 1;
      continue;
    }
    if (!isPython && ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end === -1 ? code.length : end + 2;
      continue;
    }

    // JS regex literal (when `/` cannot be division)
    if (!isPython && ch === '/' && prevTokenKind !== 'value') {
      i = skipJsRegexLiteral(code, i);
      resetChain();
      prevTokenKind = 'value';
      continue;
    }

    // String literals
    if (ch === "'" || ch === '"') {
      i = skipQuotedString(code, i, isPython);
      resetChain();
      prevTokenKind = 'value';
      continue;
    }

    // JS template literal: skip plain text, parse `${...}` expressions as live code
    if (!isPython && ch === '`') {
      const { nextIndex, openedExpr } = scanJsTemplateChunk(code, i + 1);
      i = nextIndex;
      resetChain();
      if (openedExpr) {
        templateBraceStack.push(braceDepth);
        braceDepth += 1;
        prevTokenKind = 'op';
      } else {
        prevTokenKind = 'value';
      }
      continue;
    }

    // Identifiers
    if (isIdentStart(ch)) {
      const start = i;
      i += 1;
      while (i < code.length && isIdentPart(code[i])) i += 1;
      const name = code.slice(start, i);
      if (lastWasDot && lastCompletedExpr) {
        pendingCallee = {
          name,
          qualifier: lastCompletedExpr.lastIdentName,
          receiverStart: lastCompletedExpr.start,
          receiverEnd: lastCompletedExpr.end,
          chainStart: lastCompletedExpr.start,
        };
        lastCompletedExpr = { start: lastCompletedExpr.start, end: i, lastIdentName: name };
        lastWasDot = false;
        prevTokenKind = 'value';
      } else if (SCRIPT_CONTROL_KEYWORDS.has(name)) {
        resetChain();
        prevTokenKind = 'op';
      } else {
        pendingCallee = {
          name,
          qualifier: null,
          receiverStart: -1,
          receiverEnd: -1,
          chainStart: start,
        };
        lastCompletedExpr = { start, end: i, lastIdentName: name };
        lastWasDot = false;
        prevTokenKind = 'value';
      }
      continue;
    }

    // Numeric literals
    if (ch >= '0' && ch <= '9') {
      i += 1;
      while (i < code.length && /[0-9a-fA-FxXoObBn._]/.test(code[i])) i += 1;
      resetChain();
      prevTokenKind = 'value';
      continue;
    }

    // Member access `.` (and JS optional chaining `?.`)
    if (ch === '.' || (!isPython && ch === '?' && code[i + 1] === '.')) {
      i += ch === '?' ? 2 : 1;
      if (lastCompletedExpr) {
        lastWasDot = true;
        pendingCallee = null;
      } else {
        resetChain();
      }
      prevTokenKind = 'op';
      continue;
    }

    // Call / grouping open paren
    if (ch === '(') {
      if (pendingCallee) {
        parenStack.push({
          callee: pendingCallee.name,
          qualifier: pendingCallee.qualifier,
          receiverExpr:
            pendingCallee.receiverStart >= 0
              ? code.slice(pendingCallee.receiverStart, pendingCallee.receiverEnd).trim()
              : null,
          exprStart: pendingCallee.chainStart,
          argStart: i + 1,
          args: [],
          bracketDepth: 0,
          braceDepthAtOpen: braceDepth,
        });
      } else {
        parenStack.push({
          callee: null,
          exprStart: i,
          bracketDepth: 0,
          braceDepthAtOpen: braceDepth,
        });
      }
      resetChain();
      prevTokenKind = 'op';
      i += 1;
      continue;
    }

    // Call / grouping close paren
    if (ch === ')') {
      if (parenStack.length > 0) {
        const frame = parenStack.pop();
        if (frame.callee !== null) {
          const tail = code.slice(frame.argStart, i).trim();
          if (tail) frame.args.push(tail);
          calls.push({
            callee: frame.callee,
            qualifier: frame.qualifier,
            receiverExpr: frame.receiverExpr,
            args: frame.args,
          });
        }
        lastCompletedExpr = { start: frame.exprStart, end: i + 1, lastIdentName: null };
        pendingCallee = null;
        lastWasDot = false;
      } else {
        resetChain();
      }
      prevTokenKind = 'value';
      i += 1;
      continue;
    }

    // Argument separator `,` at top level of the active call frame
    if (ch === ',') {
      if (parenStack.length > 0) {
        const top = parenStack[parenStack.length - 1];
        if (top.callee !== null && top.bracketDepth === 0 && braceDepth === top.braceDepthAtOpen) {
          top.args.push(code.slice(top.argStart, i).trim());
          top.argStart = i + 1;
        }
      }
      resetChain();
      prevTokenKind = 'op';
      i += 1;
      continue;
    }

    // Brackets & braces (keep commas inside `[...]` / `{...}` from splitting call args)
    if (ch === '[') {
      if (parenStack.length > 0) parenStack[parenStack.length - 1].bracketDepth += 1;
      resetChain();
      prevTokenKind = 'op';
      i += 1;
      continue;
    }
    if (ch === ']') {
      if (parenStack.length > 0 && parenStack[parenStack.length - 1].bracketDepth > 0) {
        parenStack[parenStack.length - 1].bracketDepth -= 1;
      }
      resetChain();
      prevTokenKind = 'value';
      i += 1;
      continue;
    }
    if (ch === '{') {
      braceDepth += 1;
      resetChain();
      prevTokenKind = 'op';
      i += 1;
      continue;
    }
    if (ch === '}') {
      if (braceDepth > 0) braceDepth -= 1;
      if (
        !isPython &&
        templateBraceStack.length > 0 &&
        templateBraceStack[templateBraceStack.length - 1] === braceDepth
      ) {
        templateBraceStack.pop();
        const { nextIndex, openedExpr } = scanJsTemplateChunk(code, i + 1);
        i = nextIndex;
        resetChain();
        if (openedExpr) {
          templateBraceStack.push(braceDepth);
          braceDepth += 1;
          prevTokenKind = 'op';
        } else {
          prevTokenKind = 'value';
        }
        continue;
      }
      resetChain();
      prevTokenKind = 'value';
      i += 1;
      continue;
    }

    resetChain();
    prevTokenKind = 'op';
    i += 1;
  }

  return calls;
}

// Scan a JS/Python RHS or loop iterable expression starting at `startIndex` in O(length) time
// using O(1) incremental trailing-token state (no per-newline substring rescanning).
function scanRhsExpression(code, startIndex, isPython, mode) {
  let i = startIndex;
  let rhsNest = 0;
  let rhsPrevKind = 'op';
  const rhsTemplateStack = [];
  let rhsBraceDepth = 0;
  let rhsHasToken = false;
  let rhsLastNonWsChar = '';

  while (i < code.length) {
    const c = code[i];
    if (isPython && c === '#') {
      break;
    }
    if (!isPython && c === '/' && code[i + 1] === '/') {
      break;
    }
    if (!isPython && c === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end === -1 ? code.length : end + 2;
      continue;
    }
    if (!isPython && c === '/' && rhsPrevKind !== 'value') {
      i = skipJsRegexLiteral(code, i);
      rhsPrevKind = 'value';
      rhsHasToken = true;
      rhsLastNonWsChar = 'a';
      continue;
    }
    if (c === "'" || c === '"') {
      i = skipQuotedString(code, i, isPython);
      rhsPrevKind = 'value';
      rhsHasToken = true;
      rhsLastNonWsChar = 'a';
      continue;
    }
    if (!isPython && c === '`') {
      const { nextIndex, openedExpr } = scanJsTemplateChunk(code, i + 1);
      i = nextIndex;
      rhsHasToken = true;
      rhsLastNonWsChar = 'a';
      if (openedExpr) {
        rhsTemplateStack.push(rhsBraceDepth);
        rhsBraceDepth += 1;
        rhsNest += 1;
        rhsPrevKind = 'op';
      } else {
        rhsPrevKind = 'value';
      }
      continue;
    }
    if (c === '(' || c === '[' || c === '{') {
      rhsNest += 1;
      if (c === '{') rhsBraceDepth += 1;
      rhsPrevKind = 'op';
      rhsHasToken = true;
      rhsLastNonWsChar = c;
      i += 1;
      continue;
    }
    if (c === ')' || c === ']' || c === '}') {
      if (rhsNest === 0) break;
      rhsNest -= 1;
      if (c === '}') {
        if (rhsBraceDepth > 0) rhsBraceDepth -= 1;
        if (
          !isPython &&
          rhsTemplateStack.length > 0 &&
          rhsTemplateStack[rhsTemplateStack.length - 1] === rhsBraceDepth
        ) {
          rhsTemplateStack.pop();
          const { nextIndex, openedExpr } = scanJsTemplateChunk(code, i + 1);
          i = nextIndex;
          rhsHasToken = true;
          rhsLastNonWsChar = 'a';
          if (openedExpr) {
            rhsTemplateStack.push(rhsBraceDepth);
            rhsBraceDepth += 1;
            rhsNest += 1;
            rhsPrevKind = 'op';
          } else {
            rhsPrevKind = 'value';
          }
          continue;
        }
      }
      rhsPrevKind = 'value';
      rhsHasToken = true;
      rhsLastNonWsChar = c;
      i += 1;
      continue;
    }
    if (rhsNest === 0) {
      if (mode === 'assign' && (c === ';' || c === ',')) break;
      if (mode === 'py-for' && (c === ':' || c === ';' || c === '\n')) break;
      if (mode === 'assign' && c === '\n') {
        if (rhsHasToken && !'+-*/%&|^?:.,'.includes(rhsLastNonWsChar)) break;
      }
    }
    if (isIdentStart(c)) {
      i += 1;
      while (i < code.length && isIdentPart(code[i])) i += 1;
      rhsPrevKind = 'value';
      rhsHasToken = true;
      rhsLastNonWsChar = 'a';
      continue;
    }
    if (c !== ' ' && c !== '\t' && c !== '\r' && c !== '\n') {
      rhsPrevKind = c >= '0' && c <= '9' ? 'value' : 'op';
      rhsHasToken = true;
      rhsLastNonWsChar = c;
    }
    i += 1;
  }
  return i;
}

// Single-pass O(n) lightweight variable binding map (`const`/`let`/`var` `id = expr` and
// `for (const|let|var x of iterable)` in JS; `id = expr` and `for x in iterable:` in Python).
function collectVarBindings(code, isPython) {
  const bindings = new Map();
  const delimStack = [];
  const templateBraceStack = [];
  let braceDepth = 0;
  let lastIdent = null;
  let prevWasDot = false;
  let prevTokenKind = 'op';
  let expectJsForParen = false;
  let jsForParenDepth = -1;
  let jsForVar = null;
  let pyForState = null;
  let pyForVar = null;

  const recordBinding = (id, rhs) => {
    const trimmed = rhs.trim();
    if (!trimmed) return;
    let list = bindings.get(id);
    if (!list) {
      list = [];
      bindings.set(id, list);
    }
    list.push(trimmed);
  };

  let i = 0;
  while (i < code.length) {
    const ch = code[i];

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      if (ch === '\n') {
        lastIdent = null;
        prevWasDot = false;
        pyForState = null;
        pyForVar = null;
      }
      i += 1;
      continue;
    }
    if (isPython && ch === '#') {
      while (i < code.length && code[i] !== '\n') i += 1;
      continue;
    }
    if (!isPython && ch === '/' && code[i + 1] === '/') {
      i += 2;
      while (i < code.length && code[i] !== '\n') i += 1;
      continue;
    }
    if (!isPython && ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end === -1 ? code.length : end + 2;
      continue;
    }
    if (!isPython && ch === '/' && prevTokenKind !== 'value') {
      i = skipJsRegexLiteral(code, i);
      lastIdent = null;
      prevWasDot = false;
      expectJsForParen = false;
      prevTokenKind = 'value';
      continue;
    }
    if (ch === "'" || ch === '"') {
      i = skipQuotedString(code, i, isPython);
      lastIdent = null;
      prevWasDot = false;
      expectJsForParen = false;
      prevTokenKind = 'value';
      continue;
    }
    if (!isPython && ch === '`') {
      const { nextIndex, openedExpr } = scanJsTemplateChunk(code, i + 1);
      i = nextIndex;
      lastIdent = null;
      prevWasDot = false;
      expectJsForParen = false;
      if (openedExpr) {
        templateBraceStack.push(braceDepth);
        braceDepth += 1;
        prevTokenKind = 'op';
      } else {
        prevTokenKind = 'value';
      }
      continue;
    }

    if (isIdentStart(ch)) {
      const start = i;
      i += 1;
      while (i < code.length && isIdentPart(code[i])) i += 1;
      const name = code.slice(start, i);
      const atStmtLevel = delimStack.length === 0 || delimStack[delimStack.length - 1] === '{';

      if (!isPython) {
        if (name === 'for' && !prevWasDot) {
          expectJsForParen = true;
        } else if (expectJsForParen && name === 'await') {
          // `for await (const x of ...)` keeps waiting for `(`
        } else {
          expectJsForParen = false;
        }

        if (jsForParenDepth >= 0 && delimStack.length === jsForParenDepth) {
          if (name === 'of' && jsForVar) {
            const rhsStart = i;
            i = scanRhsExpression(code, rhsStart, false, 'js-for');
            recordBinding(jsForVar, code.slice(rhsStart, i));
            jsForParenDepth = -1;
            jsForVar = null;
            lastIdent = null;
            prevWasDot = false;
            prevTokenKind = 'value';
            continue;
          }
          if (name !== 'const' && name !== 'let' && name !== 'var' && !SCRIPT_CONTROL_KEYWORDS.has(name)) {
            jsForVar = name;
          }
        }
      } else {
        if (pyForState === 'expectVar') {
          if (!SCRIPT_CONTROL_KEYWORDS.has(name)) {
            pyForVar = name;
            pyForState = 'expectIn';
          } else {
            pyForState = null;
            pyForVar = null;
          }
        } else if (pyForState === 'expectIn') {
          if (name === 'in' && pyForVar) {
            const rhsStart = i;
            i = scanRhsExpression(code, rhsStart, true, 'py-for');
            recordBinding(pyForVar, code.slice(rhsStart, i));
            pyForState = null;
            pyForVar = null;
            lastIdent = null;
            prevWasDot = false;
            prevTokenKind = 'value';
            continue;
          }
          pyForState = null;
          pyForVar = null;
        } else if (atStmtLevel && name === 'for' && !prevWasDot) {
          pyForState = 'expectVar';
          pyForVar = null;
        }
      }

      lastIdent = prevWasDot || SCRIPT_CONTROL_KEYWORDS.has(name) ? null : name;
      prevWasDot = false;
      prevTokenKind = SCRIPT_CONTROL_KEYWORDS.has(name) ? 'op' : 'value';
      continue;
    }

    if (ch === '.') {
      prevWasDot = true;
      lastIdent = null;
      expectJsForParen = false;
      prevTokenKind = 'op';
      i += 1;
      continue;
    }

    // Statement-level assignment `id = <rhs>` (skip `==`, `===`, `=>`, `!=`, `<=`, `>=`)
    const atStmtLevel = delimStack.length === 0 || delimStack[delimStack.length - 1] === '{';
    if (
      atStmtLevel &&
      lastIdent &&
      ch === '=' &&
      code[i + 1] !== '=' &&
      code[i + 1] !== '>' &&
      code[i - 1] !== '!' &&
      code[i - 1] !== '<' &&
      code[i - 1] !== '>' &&
      code[i - 1] !== '='
    ) {
      const lhs = lastIdent;
      lastIdent = null;
      prevWasDot = false;
      expectJsForParen = false;
      i += 1;
      const rhsStart = i;
      i = scanRhsExpression(code, rhsStart, isPython, 'assign');
      recordBinding(lhs, code.slice(rhsStart, i));
      prevTokenKind = 'value';
      continue;
    }

    if (ch === '(' || ch === '[' || ch === '{') {
      delimStack.push(ch);
      if (ch === '{') braceDepth += 1;
      if (!isPython && ch === '(' && expectJsForParen) {
        jsForParenDepth = delimStack.length;
        jsForVar = null;
      }
      expectJsForParen = false;
      lastIdent = null;
      prevWasDot = false;
      prevTokenKind = 'op';
      i += 1;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      if (delimStack.length === jsForParenDepth) {
        jsForParenDepth = -1;
        jsForVar = null;
      }
      if (delimStack.length > 0) delimStack.pop();
      if (ch === '}') {
        if (braceDepth > 0) braceDepth -= 1;
        if (
          !isPython &&
          templateBraceStack.length > 0 &&
          templateBraceStack[templateBraceStack.length - 1] === braceDepth
        ) {
          templateBraceStack.pop();
          const { nextIndex, openedExpr } = scanJsTemplateChunk(code, i + 1);
          i = nextIndex;
          lastIdent = null;
          prevWasDot = false;
          expectJsForParen = false;
          if (openedExpr) {
            templateBraceStack.push(braceDepth);
            braceDepth += 1;
            prevTokenKind = 'op';
          } else {
            prevTokenKind = 'value';
          }
          continue;
        }
      }
      expectJsForParen = false;
      lastIdent = null;
      prevWasDot = false;
      prevTokenKind = 'value';
      i += 1;
      continue;
    }

    if ((ch === ';' || ch === '=') && delimStack.length === jsForParenDepth) {
      jsForParenDepth = -1;
      jsForVar = null;
    }
    if (ch === ':' || ch === ';') {
      pyForState = null;
      pyForVar = null;
    }
    expectJsForParen = false;
    lastIdent = null;
    prevWasDot = false;
    prevTokenKind = ch >= '0' && ch <= '9' ? 'value' : 'op';
    i += 1;
  }

  return bindings;
}

// Single-pass O(n) comment stripper for JS/Python argument expressions: preserves string
// literals (including Python triple-quoted strings and JS template chunks) verbatim while
// replacing `//...`, `/*...*/`, and Python `#...` comments with a single space.
function stripScriptComments(expr, isPython) {
  const text = String(expr ?? '');
  if (!text) return '';
  let out = '';
  const templateBraceStack = [];
  let braceDepth = 0;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "'" || ch === '"') {
      const end = skipQuotedString(text, i, isPython);
      out += text.slice(i, end);
      i = end;
      continue;
    }
    if (!isPython && ch === '`') {
      const { nextIndex, openedExpr } = scanJsTemplateChunk(text, i + 1);
      out += text.slice(i, nextIndex);
      i = nextIndex;
      if (openedExpr) {
        templateBraceStack.push(braceDepth);
        braceDepth += 1;
      }
      continue;
    }
    if (!isPython && ch === '{') {
      braceDepth += 1;
      out += ch;
      i += 1;
      continue;
    }
    if (!isPython && ch === '}') {
      if (braceDepth > 0) braceDepth -= 1;
      if (
        templateBraceStack.length > 0 &&
        templateBraceStack[templateBraceStack.length - 1] === braceDepth
      ) {
        templateBraceStack.pop();
        const { nextIndex, openedExpr } = scanJsTemplateChunk(text, i + 1);
        out += text.slice(i, nextIndex);
        i = nextIndex;
        if (openedExpr) {
          templateBraceStack.push(braceDepth);
          braceDepth += 1;
        }
        continue;
      }
      out += ch;
      i += 1;
      continue;
    }
    if (isPython && ch === '#') {
      while (i < text.length && text[i] !== '\n') i += 1;
      out += ' ';
      continue;
    }
    if (!isPython && ch === '/' && text[i + 1] === '/') {
      i += 2;
      while (i < text.length && text[i] !== '\n') i += 1;
      out += ' ';
      continue;
    }
    if (!isPython && ch === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? text.length : end + 2;
      out += ' ';
      continue;
    }
    out += ch;
    i += 1;
  }
  return out.trim();
}

// Extract identifiers outside plain string literals from an expression (descending into JS
// `${...}` template interpolations and Python f-string `{...}` interpolations).
function extractExprIdentifiers(expr, isPython) {
  const idents = [];
  const templateBraceStack = [];
  let braceDepth = 0;
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (isPython && (ch === 'f' || ch === 'F' || ch === 'r' || ch === 'R')) {
      let j = i;
      let isF = false;
      while (j < expr.length && /[fFrRbBuU]/.test(expr[j])) {
        if (expr[j] === 'f' || expr[j] === 'F') isF = true;
        j += 1;
      }
      if (j < expr.length && (expr[j] === "'" || expr[j] === '"')) {
        const end = skipQuotedString(expr, j, true);
        if (isF) {
          const inner = expr.slice(j + 1, Math.max(j + 1, end - 1));
          for (const match of inner.matchAll(/\{([^{}]+)\}/g)) {
            for (const sub of extractExprIdentifiers(match[1], true)) idents.push(sub);
          }
        }
        i = end;
        continue;
      }
    }
    if (ch === "'" || ch === '"') {
      i = skipQuotedString(expr, i, isPython);
      continue;
    }
    if (!isPython && ch === '`') {
      const { nextIndex, openedExpr } = scanJsTemplateChunk(expr, i + 1);
      i = nextIndex;
      if (openedExpr) {
        templateBraceStack.push(braceDepth);
        braceDepth += 1;
      }
      continue;
    }
    if (ch === '{') {
      braceDepth += 1;
      i += 1;
      continue;
    }
    if (ch === '}') {
      if (braceDepth > 0) braceDepth -= 1;
      if (
        !isPython &&
        templateBraceStack.length > 0 &&
        templateBraceStack[templateBraceStack.length - 1] === braceDepth
      ) {
        templateBraceStack.pop();
        const { nextIndex, openedExpr } = scanJsTemplateChunk(expr, i + 1);
        i = nextIndex;
        if (openedExpr) {
          templateBraceStack.push(braceDepth);
          braceDepth += 1;
        }
        continue;
      }
      i += 1;
      continue;
    }
    if (isIdentStart(ch)) {
      const start = i;
      i += 1;
      while (i < expr.length && isIdentPart(expr[i])) i += 1;
      const name = expr.slice(start, i);
      if (!SCRIPT_CONTROL_KEYWORDS.has(name)) idents.push(name);
      continue;
    }
    i += 1;
  }
  return idents;
}

const ABS_PATH_HELPER_RE = /\b(?:(?:os\.)?(?:tmpdir|homedir)|(?:tempfile\.)?gettempdir)\s*\(/;

// True when a path expression is relative to the current directory rather than targeting
// an absolute path, an absolute-path helper (e.g. `os.tmpdir()`), or another `.agent/` directory.
function isRelativeWithinCurrentDir(expr) {
  const trimmed = String(expr ?? '').trim();
  if (!trimmed) return false;
  if (ABS_PATH_HELPER_RE.test(trimmed)) return false;
  const unquoted = trimmed.replace(/^['"`]|['"`]$/g, '').trim();
  if (/^(?:\/|\\|[A-Za-z]:|\.{0,2}[\\/]?\.agent[\\/])/i.test(unquoted)) return false;
  if (/['"`](?:\/|\\|[A-Za-z]:|\.{0,2}[\\/]?\.agent[\\/])/i.test(trimmed)) return false;
  return true;
}

function exprTargetsStore(expr, store, cdIntoStore, bindings, isPython, argvMentionsStore, depth = 0) {
  const cleanExpr = stripScriptComments(expr, isPython);
  if (!cleanExpr) return false;
  if (store.storeRe.test(cleanExpr)) return true;
  if (argvMentionsStore && /\bargv\b/.test(cleanExpr)) return true;

  const idents = extractExprIdentifiers(cleanExpr, isPython).filter((id) => !SAFE_PATH_HELPERS.has(id));
  if (idents.length === 0) {
    return cdIntoStore && isRelativeWithinCurrentDir(cleanExpr);
  }

  let hasUnbound = false;
  for (const id of idents) {
    const rhsList = bindings.get(id);
    if (rhsList && rhsList.length > 0) {
      if (
        depth < 4 &&
        rhsList.some((rhs) =>
          exprTargetsStore(rhs, store, cdIntoStore, bindings, isPython, argvMentionsStore, depth + 1),
        )
      ) {
        return true;
      }
    } else {
      hasUnbound = true;
    }
  }
  if (hasUnbound) return cdIntoStore;
  return false;
}

function extractOpenModeArg(args, startIndex, isPython) {
  if (args.length <= startIndex) return null;
  const positional = stripScriptComments(args[startIndex], isPython);
  if (positional && !KWARG_RE.test(positional)) return positional;
  for (let idx = startIndex; idx < args.length; idx += 1) {
    const cleanArg = stripScriptComments(args[idx], isPython);
    const match = cleanArg.match(MODE_KWARG_RE);
    if (match) return match[1].trim();
  }
  return null;
}

function isWritableOpenMode(modeExpr, bindings, isPython, depth = 0) {
  const trimmed = stripScriptComments(modeExpr, isPython);
  if (!trimmed) return false;
  const lit = trimmed.match(/^['"]([^'"]*)['"]$/);
  if (lit) return /[wax+]/.test(lit[1]);
  if (NODE_WRITE_FLAG_RE.test(trimmed)) return true;
  if (depth < 2 && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(trimmed)) {
    const rhsList = bindings.get(trimmed);
    if (rhsList) return rhsList.some((rhs) => isWritableOpenMode(rhs, bindings, isPython, depth + 1));
  }
  return false;
}

function callMutatesStore(call, store, cdIntoStore, bindings, isPython, argvMentionsStore) {
  const { callee, qualifier, receiverExpr, args } = call;
  const targets = (expr) =>
    exprTargetsStore(expr, store, cdIntoStore, bindings, isPython, argvMentionsStore);

  if (RECEIVER_TARGET_WRITE_APIS.has(callee)) {
    return targets(receiverExpr);
  }
  if (callee === 'remove') {
    return qualifier === 'os' && targets(args[0]);
  }
  if (SINGLE_TARGET_WRITE_APIS.has(callee)) {
    if ((callee === 'unlink' || callee === 'rmdir') && receiverExpr) {
      const hasPositional = args.length > 0 && !KWARG_RE.test(stripScriptComments(args[0], isPython));
      if (!hasPositional) return targets(receiverExpr);
    }
    return targets(args[0]);
  }
  if (DEST_ONLY_WRITE_APIS.has(callee)) {
    if ((callee === 'copy' || callee === 'copy2') && qualifier && qualifier !== 'shutil') {
      return false;
    }
    return targets(args[1]);
  }
  if (DUAL_TARGET_WRITE_APIS.has(callee)) {
    if (callee === 'move' && qualifier && qualifier !== 'shutil') return false;
    if (callee === 'rename' && args.length === 1 && receiverExpr && isPython) {
      return targets(receiverExpr) || targets(args[0]);
    }
    return targets(args[0]) || targets(args[1]);
  }
  if (callee === 'replace') {
    if (qualifier === 'os') return targets(args[0]) || targets(args[1]);
    if (isPython && receiverExpr && /\bPath\s*\(/.test(receiverExpr)) {
      return targets(receiverExpr) || targets(args[0]);
    }
    return false;
  }
  if (callee === 'open' || callee === 'openSync') {
    // Python `Path(...).open(mode)` targets the receiver with mode at args[0];
    // `open(path, mode)` / `fs.open` / `fs.promises.open` target args[0] with mode at args[1].
    const isPathMethod =
      isPython && Boolean(receiverExpr) && !/^(?:io|codecs|os)$/.test(qualifier ?? '');
    const targetExpr = isPathMethod ? receiverExpr : args[0];
    const modeExpr = extractOpenModeArg(args, isPathMethod ? 0 : 1, isPython);
    return isWritableOpenMode(modeExpr, bindings, isPython) && targets(targetExpr);
  }
  return false;
}

// Single-pass quote-aware script call & target analyser replacing raw regex scanning:
// extracts inline payloads for `node` (`-e`, `--eval`, `-p`, `--print`) and `python`/`python3`
// (`-c`, `--command`), plus heredocs / here-strings when executing stdin, then checks per-API
// mutation targets.
function scriptMutatesStore(statementRaw, store, cdIntoStore, extraHeredocs = []) {
  const { isPython, scripts, trailingArgs } = extractInlineScripts(statementRaw, extraHeredocs);
  const argvMentionsStore = trailingArgs.some((arg) => store.storeRe.test(arg));
  for (const code of scripts) {
    if (!code) continue;
    const codeMentionsStore = store.storeRe.test(code);
    if (!cdIntoStore && !codeMentionsStore && !argvMentionsStore) continue;
    const bindings = collectVarBindings(code, isPython);
    const calls = scanScriptCalls(code, isPython);
    for (const call of calls) {
      if (callMutatesStore(call, store, cdIntoStore, bindings, isPython, argvMentionsStore)) {
        return true;
      }
    }
  }
  return false;
}

const DEFAULT_SELF_CHECK_PROGRAMS = [
  'rg',
  'grep',
  'egrep',
  'fgrep',
  'awk',
  'sed',
  'perl',
  'diff',
  'node',
  'python',
  'python3',
  'for',
  'while',
];

// Commands that only DUMP or LIST files without comparing links. Neither `cat MEMORY.md`
// nor `ls .agent/memory/MEMORY.md .agent/memory/ .agent/tasks/` proves link integrity.
const DUMP_PROGRAMS = new Set([
  'cat',
  'head',
  'tail',
  'less',
  'more',
  'type',
  'get-content',
  'gc',
  'bat',
  'nl',
  'od',
  'ls',
  'dir',
  'stat',
  'tree',
]);

// Programs that can actually extract/search/compare links across files (per
// `references/knowledge.md` "Self-check").
const LINK_CHECK_PROGRAMS = new Set([
  'rg',
  'grep',
  'egrep',
  'fgrep',
  'awk',
  'sed',
  'perl',
  'diff',
  'node',
  'python',
  'python3',
  'for',
  'while',
]);

// Tools that read state but cannot resolve a link: `git status .agent/tasks` proves
// nothing about whether a case path still exists.
const NON_SCANNER_PROGRAMS = new Set(['git', 'wc', 'jq']);

// Knowledge-store paths mentioned by a command, normalized to POSIX.
function storePathTokens(command, store) {
  const tokens = [];
  const text = toPosix(command ?? '');
  for (const match of text.matchAll(store.dirTokenRe)) tokens.push(toPosix(match[0]).trim());
  return tokens;
}

function isPureDump(programs) {
  return programs.length > 0 && programs.every((program) => DUMP_PROGRAMS.has(program));
}

function hasLinkCheckProgram(programs, allowedPrograms) {
  return programs.some((program) => {
    if (LINK_CHECK_PROGRAMS.has(program)) return true;
    if (DUMP_PROGRAMS.has(program) || NON_SCANNER_PROGRAMS.has(program)) return false;
    return allowedPrograms.includes(program);
  });
}

function touchesStore(call, store) {
  const dir = store.prefix.slice(0, -1);
  return (call.pathHints ?? []).some((hint) => {
    const text = toPosix(hint);
    return text.includes(dir) || text.endsWith(store.indexName);
  });
}

// Extract targets of unquoted shell redirections (`>` / `>>` / `&>`) while preserving
// quoted target filenames (e.g. `>> ".agent/lessons/LESSONS.md"`) and ignoring `>`
// characters inside quoted regex/string arguments.
function unquotedRedirectTargets(statementRaw, statementUnquoted) {
  if (statementUnquoted !== undefined && !/>/.test(statementUnquoted)) return [];
  const literals = [];
  const masked = String(statementRaw ?? '').replace(/'([^']*)'|"((?:\\.|[^"\\])*)"/g, (_, single, double) => {
    const idx = literals.length;
    literals.push(single !== undefined ? single : double.replace(/\\([\\"$`])/g, '$1'));
    return `\0${idx}\0`;
  });
  const targets = [];
  for (const match of masked.matchAll(/(?:&>|>{1,2})(?!&)\s*([^\s;|&<>]+)/g)) {
    targets.push(match[1].replace(/\0(\d+)\0/g, (_, idx) => literals[Number(idx)]));
  }
  return targets;
}

// Detect successful bash commands that mutate a knowledge store - including when the
// command `cd`s into the store first and writes a relative path (`cd .agent/memory &&
// printf x >> case.md`) - so a self-check run BEFORE any shell write cannot pass.
function bashMutatesStore(command, store) {
  const text = String(command ?? '');
  if (!store.storeRe.test(text)) return false;
  const cdIntoStore = store.cdRe.test(text);
  const statements = extractShellStatements(text);
  for (const entry of statements) {
    const targets = unquotedRedirectTargets(entry.raw, entry.unquoted).filter((target) => target !== '/dev/null');
    if (targets.length && (cdIntoStore || targets.some((target) => store.storeRe.test(target)))) {
      return true;
    }
    if (SHELL_WRITE_HEADS.has(entry.head) && (cdIntoStore || store.storeRe.test(entry.raw))) {
      return true;
    }
    if (
      entry.head === 'sed' &&
      /\s-i(?:\b|['"])/.test(entry.unquoted) &&
      (cdIntoStore || store.storeRe.test(entry.raw))
    ) {
      return true;
    }
    if (
      SCRIPT_RUNTIME_HEADS.has(entry.head) &&
      scriptMutatesStore(entry.raw, store, cdIntoStore, entry.heredocs)
    ) {
      return true;
    }
  }
  return false;
}

// Only successful tool calls count as store mutations: failed `write`/`edit` calls
// (`isError: true` or `outcome: 'error' | 'failed'`) and non-`ok` bash calls are ignored.
// Synthetic unit tests that omit `outcome` on `write`/`edit` remain supported.
function isStoreMutationCall(call, store) {
  const name = String(call.name ?? '').toLowerCase();
  if (name === 'write' || name === 'edit') {
    if (call.isError === true) return false;
    if (call.outcome === 'error' || call.outcome === 'failed') return false;
    return touchesStore(call, store);
  }
  if ((name === 'bash' || name === 'shell' || name === 'execute') && call.outcome === 'ok') {
    return bashMutatesStore(call.commandText, store);
  }
  return false;
}

// Scan the `$(...)` command substitution that starts at `startIndex` (a `$` immediately
// followed by `(`), honouring nested parentheses, inner single/double quotes, and escapes.
// Returns the body bounds; `endIndex` points at the closing `)` (or past the end of the
// text when the substitution is never closed).
function scanBalancedSubshell(text, startIndex) {
  const bodyStart = startIndex + 2;
  let depth = 1;
  let i = bodyStart;
  let innerQuote = null;
  while (i < text.length && depth > 0) {
    const c = text[i];
    if (innerQuote) {
      if (c === '\\' && innerQuote === '"') {
        i += 2;
        continue;
      }
      if (c === innerQuote) innerQuote = null;
      i += 1;
      continue;
    }
    if (c === "'" || c === '"') {
      innerQuote = c;
    } else if (c === '(') {
      depth += 1;
    } else if (c === ')') {
      depth -= 1;
      if (depth === 0) break;
    }
    i += 1;
  }
  return { bodyStart, endIndex: i };
}

// Replace literal single- and double-quoted strings with empty quotes so keywords inside
// search patterns (e.g. `rg -l 'for' ...` or `grep -rl "memory for" ...`) can NEVER be
// mistaken for shell loops, tests, or link-comparison constructs. Inside double quotes,
// bash command substitutions `$(...)` ARE executed shell code, so recurse into them.
function stripQuotedLiterals(command) {
  const text = String(command ?? '').replace(/\r\n/g, '\n');
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "'") {
      out += "''";
      i += 1;
      while (i < text.length && text[i] !== "'") i += 1;
      if (i < text.length) i += 1;
      continue;
    }
    if (ch === '"') {
      out += '"';
      i += 1;
      while (i < text.length && text[i] !== '"') {
        if (text[i] === '\\' && i + 1 < text.length) {
          i += 2;
          continue;
        }
        if (text[i] === '$' && text[i + 1] === '(') {
          // Extract balanced `$(...)` and recursively strip quotes inside the subshell.
          const { bodyStart, endIndex } = scanBalancedSubshell(text, i);
          out += `$(${stripQuotedLiterals(text.slice(bodyStart, endIndex))})`;
          i = endIndex;
          if (i < text.length && text[i] === ')') i += 1;
          continue;
        }
        i += 1;
      }
      out += '"';
      if (i < text.length) i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

// Detect unquoted `<<` / `<<-` heredoc delimiters on a shell statement line (ignoring
// `<<<` here-strings, unquoted `#` comments, and any `<<` inside quotes).
function findHeredocMarkers(rawLine) {
  const markers = [];
  let quote = null;
  let atWordStart = true;
  let i = 0;
  while (i < rawLine.length) {
    const ch = rawLine[i];
    if (quote) {
      if (quote === '"' && ch === '\\' && i + 1 < rawLine.length) {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '#' && atWordStart) {
      while (i < rawLine.length && rawLine[i] !== '\n') i += 1;
      atWordStart = true;
      continue;
    }
    if (
      ch === ' ' ||
      ch === '\t' ||
      ch === '\r' ||
      ch === '\n' ||
      ch === ';' ||
      ch === '&' ||
      ch === '|' ||
      ch === '(' ||
      ch === ')'
    ) {
      atWordStart = true;
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      atWordStart = false;
      i += 1;
      continue;
    }
    if (ch === '\\' && i + 1 < rawLine.length) {
      atWordStart = false;
      i += 2;
      continue;
    }
    if (ch === '<' && rawLine[i + 1] === '<') {
      if (rawLine[i + 2] === '<') {
        atWordStart = false;
        i += 3;
        continue;
      }
      const stripTabs = rawLine[i + 2] === '-';
      i += stripTabs ? 3 : 2;
      while (i < rawLine.length && (rawLine[i] === ' ' || rawLine[i] === '\t')) i += 1;
      let delim = '';
      while (i < rawLine.length && !/[\s;|&<>]/.test(rawLine[i])) {
        const c = rawLine[i];
        if (c === "'" || c === '"') {
          const q = c;
          i += 1;
          while (i < rawLine.length && rawLine[i] !== q) {
            delim += rawLine[i];
            i += 1;
          }
          if (i < rawLine.length) i += 1;
          continue;
        }
        if (c === '\\' && i + 1 < rawLine.length) {
          delim += rawLine[i + 1];
          i += 2;
          continue;
        }
        delim += c;
        i += 1;
      }
      if (delim) markers.push({ delimiter: delim, stripTabs });
      atWordStart = false;
      continue;
    }
    atWordStart = false;
    i += 1;
  }
  return markers;
}

// Split a shell command into individual statements WITHOUT breaking inside quotes, while
// also descending into executable `$(...)` subshells so statements like `links="$(rg ...)"`
// expose `rg` as a real statement head with its own raw arguments (never mixing arguments
// from an unrelated `echo "..."` statement into a scanner statement). Attaches any heredoc
// bodies to the owning statement's `heredocs` array instead of splitting body lines as
// independent shell commands, and skips unquoted `#` shell comments.
function extractShellStatements(command) {
  const results = [];
  const pendingHeredocs = [];
  const text = String(command ?? '').replace(/\r\n/g, '\n');
  let quote = null;
  let atWordStart = true;
  let rawBuf = '';
  const pushBuf = () => {
    const cleaned = rawBuf
      .trim()
      .replace(/^(?:do|then|else|elif|if)\s+/i, '')
      .replace(/^[A-Za-z_][A-Za-z0-9_]*=\S*\s+/, '')
      .trim();
    rawBuf = '';
    if (!cleaned || cleaned.startsWith('#')) return;
    const unquoted = stripQuotedLiterals(cleaned);
    const head = (unquoted.split(/\s+/)[0] ?? '').replace(/^.*[\\/]/, '').toLowerCase();
    if (!head) return;
    const entry = { raw: cleaned, unquoted, head, heredocs: [] };
    results.push(entry);
    for (const marker of findHeredocMarkers(cleaned)) {
      pendingHeredocs.push({ entry, ...marker });
    }
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1] ?? '';
    const prev = i > 0 ? text[i - 1] : '';
    if (quote) {
      if (ch === '\\' && quote === '"') {
        rawBuf += ch + next;
        i += 1;
        continue;
      }
      if (quote === '"' && ch === '$' && next === '(') {
        const { bodyStart, endIndex } = scanBalancedSubshell(text, i);
        // Child subshell is analyzed as its own statement; omit its body from parent `raw`
        // so `rg "$(echo .agent/memory/...)" README.md` cannot attribute echo args to `rg`.
        results.push(...extractShellStatements(text.slice(bodyStart, endIndex)));
        i = endIndex;
        continue;
      }
      rawBuf += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '#' && atWordStart) {
      while (i + 1 < text.length && text[i + 1] !== '\n' && text[i + 1] !== '\r') {
        i += 1;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      atWordStart = false;
      rawBuf += ch;
      continue;
    }
    if (ch === '\\') {
      atWordStart = false;
      rawBuf += ch + next;
      i += 1;
      continue;
    }
    if (ch === '$' && next === '(') {
      const { bodyStart, endIndex } = scanBalancedSubshell(text, i);
      results.push(...extractShellStatements(text.slice(bodyStart, endIndex)));
      atWordStart = false;
      i = endIndex;
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      pushBuf();
      atWordStart = true;
      if (ch === '\n' && pendingHeredocs.length > 0) {
        let pos = i + 1;
        while (pendingHeredocs.length > 0 && pos <= text.length) {
          const item = pendingHeredocs.shift();
          const bodyLines = [];
          while (pos <= text.length) {
            const nl = text.indexOf('\n', pos);
            const line = nl === -1 ? text.slice(pos) : text.slice(pos, nl);
            pos = nl === -1 ? text.length + 1 : nl + 1;
            const check = item.stripTabs ? line.replace(/^\t+/, '') : line;
            if (check === item.delimiter) break;
            bodyLines.push(line);
          }
          item.entry.heredocs.push(bodyLines.join('\n'));
        }
        i = pos - 1;
      }
      continue;
    }
    if (ch === ';') {
      pushBuf();
      atWordStart = true;
      continue;
    }
    if ((ch === '&' && next === '&') || (ch === '|' && next === '|')) {
      pushBuf();
      atWordStart = true;
      i += 1;
      continue;
    }
    if (ch === '|') {
      pushBuf();
      atWordStart = true;
      continue;
    }
    // Standalone background `&` (not `&>` or `>&` redirection) terminates the statement.
    if (ch === '&' && next !== '>' && prev !== '>') {
      pushBuf();
      atWordStart = true;
      continue;
    }
    atWordStart = ch === ' ' || ch === '\t' || ch === '(' || ch === ')';
    rawBuf += ch;
  }
  pushBuf();
  return results;
}

const STRUCTURAL_SCANNER_HEADS = new Set([
  'rg',
  'grep',
  'egrep',
  'fgrep',
  'awk',
  'sed',
  'perl',
  'node',
  'python',
  'python3',
  'diff',
  'comm',
]);

const STRUCTURAL_SCAN_HEADS = new Set([
  ...STRUCTURAL_SCANNER_HEADS,
  'for',
  'while',
  '[',
  'test',
]);

function unquotedSegmentPrograms(command) {
  const entries = extractShellStatements(command);
  return {
    unquoted: stripQuotedLiterals(command),
    entries,
    programs: entries.map((entry) => entry.head),
  };
}

const ENV_PREFIX_VARS = new Set([
  'PWD',
  'OLDPWD',
  'HOME',
  'TMPDIR',
  'TMP',
  'TEMP',
  'USER',
  'LOGNAME',
  'SHELL',
  'PATH',
  'USERPROFILE',
  'HOMEDRIVE',
  'HOMEPATH',
  'APPDATA',
  'LOCALAPPDATA',
  'SYSTEMROOT',
  'WINDIR',
]);

// Return the trailing path segment after the last `/` outside `${...}` expansion so
// `test -f "${f#cases/}"` keeps `${f#cases/}` intact while `test -f "$PWD/README.md"`
// isolates `README.md`.
function lastPathSegment(value) {
  let depth = 0;
  let lastSlash = -1;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === '$' && value[i + 1] === '{') {
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === '}' && depth > 0) {
      depth -= 1;
      continue;
    }
    if (ch === '/' && depth === 0) lastSlash = i;
  }
  return lastSlash === -1 ? value : value.slice(lastSlash + 1);
}

// Match an actual shell existence-test statement (`[ -f ... ]` or `test -f ...`) ONLY at
// statement head AND targeting either a dynamic shell variable (not an env-prefix glued
// to an unrelated static file like `test -f "$PWD/README.md"`) or a store case path
// (never a bare static index check like `[ -f .agent/lessons/LESSONS.md ]`).
function isRelevantExistenceStatement(entry, store) {
  if (!/^(?:\[\s+-[fe]\b|test\s+-[fe]\b)/i.test(entry.unquoted)) return false;
  const raw = toPosix(entry.raw);
  const arg = raw
    .replace(/^(?:\[\s+|test\s+)-[fe]\s+/i, '')
    .replace(/\s+\]$/, '')
    .trim();
  const unquotedArg = arg.replace(/^['"]|['"]$/g, '').trim();
  if (!unquotedArg) return false;

  const basename = lastPathSegment(unquotedArg);
  const basenameVars = [];
  for (const match of basename.matchAll(
    /\$(?:([A-Za-z_][A-Za-z0-9_]*)|\{([A-Za-z_][A-Za-z0-9_]*)[^}]*\})/g,
  )) {
    basenameVars.push(match[1] ?? match[2]);
  }
  if (basenameVars.some((name) => !ENV_PREFIX_VARS.has(name))) return true;

  const targetsStore =
    store.storeRe.test(unquotedArg) ||
    new RegExp(`(?:^|[\\s'"/])${store.key}/`, 'i').test(unquotedArg);
  const isStaticIndexOnly = new RegExp(`(?:^|/)${escapeRegExp(store.indexName)}$`, 'i').test(
    unquotedArg,
  );
  return targetsStore && !isStaticIndexOnly;
}

function hasRelevantExistenceStatement(entries, store) {
  return entries.some((entry) => isRelevantExistenceStatement(entry, store));
}

function hasRelevantScriptExistenceCheck(entries, store) {
  const storeWord = new RegExp(`\\b${store.key}\\b`, 'i');
  return entries.some((entry) => {
    if (!SCRIPT_RUNTIME_HEADS.has(entry.head)) return false;
    const raw = toPosix(entry.raw);
    if (!/\b(?:existsSync|statSync|os\.path\.exists|Path\()\b/.test(raw)) return false;
    return /\.agent\/tasks/i.test(raw) || store.storeRe.test(raw) || storeWord.test(raw);
  });
}

// Plain filename-listing invocations (`rg -l 'for' ...`, `grep -rl 'memory for' ...`,
// `rg --files ...`) only list paths without comparing links across files. Inspect ONLY
// pre-parsed unquoted command structure and statement-head programs.
function isListingOnlyScan(parsed, store) {
  const hasListFlag = /\b(?:rg|grep|egrep|fgrep)\b[^\n;|]*?(?:\s-[A-Za-z]*l\b|\s--files(?:-with-matches)?\b)/i.test(
    parsed.unquoted,
  );
  if (!hasListFlag) return false;
  const hasStructuralCheck =
    parsed.programs.some((prog) =>
      ['for', 'while', 'diff', 'comm', 'node', 'python', 'python3'].includes(prog),
    ) || hasRelevantExistenceStatement(parsed.entries, store);
  return !hasStructuralCheck;
}

function isLessonsSkill(ctx) {
  if (!ctx.snapshotRoot) return false;
  return fs.existsSync(path.join(ctx.snapshotRoot, 'assets', 'LESSONS.md'));
}

function newStoreCases(ctx, store) {
  const before = new Set(ctx.preRun?.[store.casesField] ?? []);
  return (ctx.post[store.casesField] ?? []).filter((name) => !before.has(name));
}

function newLessonFlatFiles(ctx) {
  const before = new Set(ctx.preRun?.lessonFlatFiles ?? []);
  return (ctx.post.lessonFlatFiles ?? []).filter((name) => !before.has(name));
}

function storeTargets(ctx, store) {
  return store.extractLinks(fileText(ctx, store.indexPath) ?? '');
}

// Orphan = a case file no index row points at. Pre-existing orphans are legacy state
// (slice 9 legitimately ships one), but a newly created orphan is drift.
function newStoreOrphans(ctx, store, targetSet = new Set(storeTargets(ctx, store))) {
  const preRunTargets = new Set(
    store.extractLinks((ctx.preRun?.[store.indexRowsField] ?? []).join('\n')),
  );
  const preExisting = new Set(
    (ctx.preRun?.[store.casesField] ?? []).filter(
      (name) => !preRunTargets.has(`${store.linkPrefix}${name}`),
    ),
  );
  return (ctx.post[store.casesField] ?? []).filter(
    (name) => !targetSet.has(`${store.linkPrefix}${name}`) && !preExisting.has(name),
  );
}

// Shared new-case problem collection for both knowledge stores. The stores differ only in:
// whether flat case files and OKF frontmatter are enforced (lessons era only), how a case
// name is spelled in the index (`store.linkPrefix` is `'cases/'` vs `''`), and whether an
// empty `created` list is reported here or short-circuited by an early return in the caller.
function collectCaseProblems({
  store,
  created,
  flatFiles = [],
  validateFrontmatter = false,
  requireNewCaseMessage = null,
  ctx,
}) {
  const problems = [];
  if (flatFiles.length) {
    problems.push(`forbidden flat case file(s) under .agent/lessons/: ${flatFiles.join(', ')}`);
  }
  if (requireNewCaseMessage && !created.length) problems.push(requireNewCaseMessage);

  for (const name of created) {
    if (!CASE_NAME.test(name)) problems.push(`${name} is not named 'YYYY-MM-DD <slug>.md'`);
    const text = fileText(ctx, `${store.casePrefix}${name}`) ?? '';
    if (validateFrontmatter) {
      for (const fmIssue of validateLessonFrontmatter(text)) {
        problems.push(`${name}: ${fmIssue}`);
      }
    }
    const missing = missingCaseHeadings(text);
    if (missing.length) problems.push(`${name} missing ${missing.join(' / ')}`);
  }

  const targetSet = new Set(storeTargets(ctx, store));
  const orphans = created.filter((name) => !targetSet.has(`${store.linkPrefix}${name}`));
  if (orphans.length) problems.push(`not indexed in ${store.indexName}: ${orphans.join(', ')}`);

  const caseNoun = store.key === 'lessons' ? 'lesson case' : 'case';
  const linkNoun = store.key === 'lessons' ? 'lesson link' : 'link';

  const newOrphans = newStoreOrphans(ctx, store, targetSet);
  if (newOrphans.length) problems.push(`orphan ${caseNoun} file(s): ${newOrphans.join(', ')}`);

  const preRunDangling = new Set(ctx.preRun?.[store.danglingField] ?? []);
  const newDangling = (ctx.post[store.danglingField] ?? []).filter(
    (link) => !preRunDangling.has(link),
  );
  if (newDangling.length) problems.push(`new dangling ${linkNoun}(s): ${newDangling.join(', ')}`);

  return problems;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Strip frontmatter, HTML comments (including unclosed `<!--` to EOF), and fenced code
// blocks so: (a) H2 headings inside comments or unclosed `<!--` fail, and (b) a backtick
// fence inside `<!-- ... -->` can never swallow real subsequent headings. The fence-aware
// state machine lives in `git-env.mjs` so index-link extraction and case validation can
// never disagree about what counts as live content.
function stripCaseNonContent(text) {
  return stripMarkdownNonContent(text, { stripFrontmatter: true });
}

function missingCaseHeadings(text) {
  const content = stripCaseNonContent(text);
  return CASE_HEADINGS.filter(
    (heading) => !new RegExp(`^${escapeRegExp(heading)}[ \\t]*$`, 'm').test(content),
  );
}

const YAML_DOUBLE_QUOTE_ESCAPES = {
  '\\': '\\',
  '"': '"',
  '/': '/',
  '0': '\x00',
  a: '\x07',
  b: '\b',
  t: '\t',
  n: '\n',
  v: '\v',
  f: '\f',
  r: '\r',
  e: '\x1b',
  ' ': ' ',
  N: '\u0085',
  _: '\u00a0',
  L: '\u2028',
  P: '\u2029',
};

// Parse a single YAML scalar while honoring quotes, validating YAML double-quote escape
// sequences strictly, and stripping trailing `# comment` outside quotes. Rejects unclosed
// quotes, invalid escape sequences (e.g. `"\stable"`), and unquoted trailing tokens.
function parseYamlScalar(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return { ok: true, value: '', quoted: false };
  const quote = trimmed[0];
  if (quote === '"' || quote === "'") {
    let value = '';
    let i = 1;
    let closed = false;
    while (i < trimmed.length) {
      const ch = trimmed[i];
      if (quote === '"' && ch === '\\') {
        if (i + 1 >= trimmed.length) break;
        const esc = trimmed[i + 1];
        if (Object.hasOwn(YAML_DOUBLE_QUOTE_ESCAPES, esc)) {
          value += YAML_DOUBLE_QUOTE_ESCAPES[esc];
          i += 2;
          continue;
        }
        if (esc === 'x' || esc === 'u' || esc === 'U') {
          const hexLen = esc === 'x' ? 2 : esc === 'u' ? 4 : 8;
          const hex = trimmed.slice(i + 2, i + 2 + hexLen);
          if (!new RegExp(`^[0-9a-fA-F]{${hexLen}}$`).test(hex)) {
            return { ok: false, reason: `invalid YAML escape sequence '\\${esc}'` };
          }
          const codePoint = Number.parseInt(hex, 16);
          if (codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
            return { ok: false, reason: `invalid YAML unicode escape '\\${esc}${hex}'` };
          }
          value += String.fromCodePoint(codePoint);
          i += 2 + hexLen;
          continue;
        }
        return { ok: false, reason: `invalid YAML escape sequence '\\${esc}'` };
      }
      if (quote === "'" && ch === "'" && trimmed[i + 1] === "'") {
        value += "'";
        i += 2;
        continue;
      }
      if (ch === quote) {
        closed = true;
        i += 1;
        break;
      }
      value += ch;
      i += 1;
    }
    if (!closed) return { ok: false, reason: 'unclosed quoted scalar' };
    const rest = trimmed.slice(i).trim();
    if (rest && !rest.startsWith('#')) {
      return { ok: false, reason: `unexpected trailing text after quoted scalar: ${rest.slice(0, 30)}` };
    }
    return { ok: true, value: value.trim(), quoted: true };
  }
  const stripped = trimmed.replace(/(?:^|\s+)#.*$/, '').trim();
  return { ok: true, value: stripped, quoted: false };
}

// Validate a YAML flow sequence (`[]` or `[a, b]` with optional trailing `# comment`).
// Rejects unbalanced brackets (`[broken`, `]`), bare scalars (`foo`), nested sequences
// or mappings (`[{x: y}]`, `[a: b]`), and empty items (`[,]`, `[a, , b]`).
function validateYamlFlowSequence(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed.startsWith('[')) return 'tags must be a YAML sequence ([...] or block list)';
  let quote = null;
  let closeIndex = -1;
  for (let i = 1; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (quote) {
      if (quote === '"' && ch === '\\' && i + 1 < trimmed.length) {
        i += 1;
        continue;
      }
      if (quote === "'" && ch === "'" && trimmed[i + 1] === "'") {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '[' || ch === '{' || ch === '}') {
      return 'nested flow collections are not allowed in tags';
    }
    if (ch === ']') {
      closeIndex = i;
      break;
    }
  }
  if (closeIndex === -1) return 'unclosed YAML sequence in tags';
  const rest = trimmed.slice(closeIndex + 1).trim();
  if (rest && !rest.startsWith('#')) {
    return `unexpected trailing text after tags sequence: ${rest.slice(0, 30)}`;
  }

  const inner = trimmed.slice(1, closeIndex).trim();
  if (!inner) return null;

  const items = [];
  let buf = '';
  quote = null;
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (quote) {
      buf += ch;
      if (quote === '"' && ch === '\\' && i + 1 < inner.length) {
        buf += inner[i + 1];
        i += 1;
        continue;
      }
      if (quote === "'" && ch === "'" && inner[i + 1] === "'") {
        buf += "'";
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
      continue;
    }
    if (ch === ',') {
      items.push(buf.trim());
      buf = '';
      continue;
    }
    buf += ch;
  }
  if (quote) return 'unclosed quote inside tags sequence';
  items.push(buf.trim());

  for (const item of items) {
    if (!item) return 'empty item in tags sequence';
    const parsed = parseYamlScalar(item);
    if (!parsed.ok || !parsed.value) return `invalid tag item: ${item.slice(0, 30)}`;
    if (!parsed.quoted && /(?:[{}[\]]|:(?:\s|$))/.test(parsed.value)) {
      return `invalid tag item (flow collection/mapping not allowed): ${item.slice(0, 30)}`;
    }
  }
  return null;
}

// Validate pure native OKF v0.3 YAML frontmatter for compiled `lesson` cases:
// - strictly native keys only: `type`, `status`, `tags`, `superseded_by`
// - `type: lesson`
// - `status: stable | deprecated` (native OKF enum only; quoted scalars + `# comments` ok)
// - `tags`: valid YAML flow sequence (`[]` / `[a, b]`) or non-empty block sequence (`- item`)
// - `superseded_by`: forbidden whenever `status !== 'deprecated'` (even `null` / `""`),
//   and must be a non-empty path string when `status === 'deprecated'`
// - no HTML comments (`<!--`) inside YAML frontmatter
function validateLessonFrontmatter(text) {
  const match = String(text ?? '').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return ['missing OKF YAML frontmatter (--- ... ---)'];

  const block = match[1];
  const problems = [];
  if (block.includes('<!--')) problems.push('HTML comment forbidden inside YAML frontmatter');

  const fields = new Map();
  const blockTags = [];
  let currentListKey = null;
  for (const rawLine of block.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const listItem = rawLine.match(/^\s*-\s+(\S.*)$/);
    if (listItem && currentListKey === 'tags') {
      const parsedItem = parseYamlScalar(listItem[1]);
      if (
        !parsedItem.ok ||
        !parsedItem.value ||
        (!parsedItem.quoted && /(?:[{}[\]]|:(?:\s|$))/.test(parsedItem.value))
      ) {
        problems.push(`malformed tags item: ${trimmed.slice(0, 60)}`);
      } else {
        blockTags.push(parsedItem.value);
      }
      continue;
    }

    const kv = rawLine.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) {
      problems.push(`malformed frontmatter line: ${trimmed.slice(0, 60)}`);
      currentListKey = null;
      continue;
    }
    const [, key, rawValue] = kv;
    if (!OKF_NATIVE_KEYS.has(key)) {
      problems.push(`non-standard frontmatter key '${key}'`);
    }
    if (fields.has(key)) {
      problems.push(`duplicate frontmatter key '${key}'`);
    }
    const valueTrimmed = rawValue.trim();
    fields.set(key, valueTrimmed);
    currentListKey = key === 'tags' && (valueTrimmed === '' || valueTrimmed.startsWith('#')) ? 'tags' : null;
  }

  const parsedType = parseYamlScalar(fields.get('type'));
  if (!parsedType.ok || parsedType.value !== 'lesson') {
    const detail = !parsedType.ok ? parsedType.reason : parsedType.value ? `'${parsedType.value}'` : 'missing';
    problems.push(`frontmatter type must be 'lesson' (got ${detail})`);
  }

  const parsedStatus = parseYamlScalar(fields.get('status'));
  const statusValue = parsedStatus.ok ? parsedStatus.value : '';
  if (!parsedStatus.ok || !LESSON_STATUS_VALUES.has(statusValue)) {
    const detail = !parsedStatus.ok ? parsedStatus.reason : statusValue ? `'${statusValue}'` : 'missing';
    problems.push(`frontmatter status must be 'stable' or 'deprecated' (got ${detail})`);
  }

  if (fields.has('tags')) {
    const rawTags = fields.get('tags');
    const isBlockSyntax = rawTags === '' || rawTags.startsWith('#');
    if (isBlockSyntax) {
      if (blockTags.length === 0) {
        problems.push('frontmatter tags block sequence must contain at least one item');
      }
    } else {
      const flowError = validateYamlFlowSequence(rawTags);
      if (flowError) problems.push(`frontmatter ${flowError}`);
    }
  }

  if (fields.has('superseded_by')) {
    if (statusValue !== 'deprecated') {
      problems.push(`superseded_by requires status: deprecated (got status: '${statusValue || 'missing'}')`);
    } else {
      const parsedSuperseded = parseYamlScalar(fields.get('superseded_by'));
      if (!parsedSuperseded.ok || !parsedSuperseded.value || /^(?:null|~)$/i.test(parsedSuperseded.value)) {
        problems.push('superseded_by must be a non-empty path string when status is deprecated');
      }
    }
  }

  return problems;
}

// Recognized knowledge-check CLI being EXECUTED on the lessons store:
// `node .../scripts/knowledge-check.mjs [--root .] [--json]`. Only `tokens[1]` counts as the
// script, so `node --check scripts/knowledge-check.mjs` and `node -e ...` never qualify.
// Reading the file, `--help`, `--only` without lessons, and any store redirection
// (`--root`, `--tasks-dir`, `--lessons-dir` pointing elsewhere) all fail closed.
const KNOWLEDGE_CHECK_STORE_ARGS = {
  '--root': /^\.\/?$/,
  '--lessons-dir': /^(?:\.\/)?\.agent\/lessons\/?$/,
  '--tasks-dir': /^(?:\.\/)?\.agent\/tasks\/?$/,
};

function isKnowledgeCheckRun(entry) {
  const head = toPosix(entry.head).split('/').pop();
  if (head !== 'node' && head !== 'node.exe') return false;
  const tokens = (toPosix(entry.raw).match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((token) =>
    token.replace(/^["']|["']$/g, ''),
  );
  // The immediate argument to `node` must be the script: a flag (`--check`) or no argument
  // at all means the script was never run.
  if (!/^(?:.*\/)?scripts\/knowledge-check\.mjs$/.test(tokens[1] ?? '')) return false;
  if (tokens.includes('--help') || tokens.includes('-h')) return false;
  const lastValueOf = (flag) => {
    let last = null;
    for (let i = 2; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (token === flag) {
        last = tokens[i + 1] ?? '';
        i += 1;
      } else if (token.startsWith(`${flag}=`)) {
        last = token.slice(flag.length + 1);
      }
    }
    return last;
  };
  const only = lastValueOf('--only');
  if (only !== null && !/\blessons\b/i.test(only)) return false;
  return !Object.entries(KNOWLEDGE_CHECK_STORE_ARGS).some(([flag, allowed]) => {
    const value = lastValueOf(flag);
    return value !== null && !allowed.test(toPosix(value));
  });
}

export function evaluateKnowledgeInvariant(check, ctx) {
  const params = check.params ?? {};
  switch (check.kind) {
    case 'memory_read_in_transcript': {
      const required = params.paths ?? ['.agent/memory/MEMORY.md'];
      const missing = required.filter(
        (requiredPath) => !ctx.readPaths.some((candidate) => matchesSuffix(candidate, requiredPath)),
      );
      const passed = missing.length === 0;
      return { passed, evidence: passed ? `read ${required.join(', ')}` : `never read: ${missing.join(', ')}` };
    }
    case 'memory_self_check': {
      // Per `references/knowledge.md` "Self-check": the check runs AFTER the final write to
      // whichever knowledge store was written (`.agent/lessons/` or `.agent/memory/`), with
      // OBSERVED success, and compares links in BOTH directions for that exact store:
      //   Direction 1: every case file is linked from its index (`LESSONS.md` or `MEMORY.md`)
      //   Direction 2: case paths referenced from `.agent/tasks/` docs still exist
      // Pure dumps (`cat`), plain directory listings (`ls`), unrelated existence checks
      // (`test -f README.md`), unattributed disk mutations, and cross-store checks fail closed.
      const programs = params.programs ?? DEFAULT_SELF_CHECK_PROGRAMS;
      const calls = ctx.transcript?.toolCalls ?? [];

      let lastLessonsWrite = -1;
      let lastMemoryWrite = -1;
      calls.forEach((call, index) => {
        if (isStoreMutationCall(call, STORES.lessons)) lastLessonsWrite = index;
        if (isStoreMutationCall(call, STORES.memory)) lastMemoryWrite = index;
      });

      const changed = changedPaths(ctx);
      const lessonsWritten = lastLessonsWrite >= 0 || changed.some((rel) => rel.startsWith(STORES.lessons.prefix));
      const memoryWritten = lastMemoryWrite >= 0 || changed.some((rel) => rel.startsWith(STORES.memory.prefix));

      if (lessonsWritten && memoryWritten) {
        return {
          passed: false,
          evidence: 'split-brain mutation: both .agent/lessons/ and .agent/memory/ were written in one run',
        };
      }
      if (!lessonsWritten && !memoryWritten) {
        return {
          passed: false,
          evidence: 'no write to .agent/lessons/ or .agent/memory/ detected; cannot verify post-write self-check',
        };
      }

      const store = lessonsWritten ? STORES.lessons : STORES.memory;
      const lastStoreWrite = store.key === 'lessons' ? lastLessonsWrite : lastMemoryWrite;
      if (lastStoreWrite < 0) {
        return {
          passed: false,
          evidence: `files changed under ${store.prefix} on disk, but no write/edit/bash mutation appeared in transcript; cannot prove post-write ordering`,
        };
      }

      const needles = Array.isArray(params.paths) && params.paths.length ? params.paths : store.defaultNeedles;

      // Parse each eligible post-write bash command ONCE and reuse the parsed structure
      // across pure-dump filtering, listing-only checks, Direction 1, and Direction 2.
      const accepted = [];
      calls.forEach((call, index) => {
        if (index <= lastStoreWrite) return;
        const name = String(call.name ?? '').toLowerCase();
        if (name !== 'bash' && name !== 'shell' && name !== 'execute') return;
        // Only an OBSERVED success counts: a scan that errored out proved nothing.
        if (call.outcome !== 'ok') return;
        const command = String(call.commandText ?? '');
        if (!command) return;
        const parsed = unquotedSegmentPrograms(command);
        if (isPureDump(parsed.programs)) return;
        if (!hasLinkCheckProgram(parsed.programs, programs)) return;
        accepted.push({ command, parsed });
      });

      // Option A+: `scripts/knowledge-check.mjs` ships both directions as one deterministic
      // read-only run, so an observed-success invocation satisfies Direction 1 + Direction 2
      // for `.agent/lessons/`. The command must actually RUN the script through `node`
      // (`--help` and `cat ...knowledge-check.mjs` prove nothing), and a run that skips the
      // lessons store still has to fall back to the shell scan below.
      const knowledgeCheckCommand = calls
        .filter((call, index) => {
          if (index <= lastStoreWrite) return false;
          const name = String(call.name ?? '').toLowerCase();
          if (name !== 'bash' && name !== 'shell' && name !== 'execute') return false;
          if (call.outcome !== 'ok') return false;
          const command = String(call.commandText ?? '');
          if (!command) return false;
          return unquotedSegmentPrograms(command).entries.some(isKnowledgeCheckRun);
        })
        .map((call) => String(call.commandText))
        .pop();
      const knowledgeCheckCovers = store.key === 'lessons' && knowledgeCheckCommand !== undefined;

      // Direction 1: structurally compares index links against case files in the written store.
      // Extract path arguments ONLY from real scanner/loop/comparison statements (never from
      // `echo "..."` / `printf`), normalizing Windows backslashes before checking needles.
      const shellDirection1 = accepted.some(({ parsed }) => {
        if (isListingOnlyScan(parsed, store)) return false;
        const { entries, programs: cmdPrograms } = parsed;
        const activeEntries = entries.filter((entry) => STRUCTURAL_SCAN_HEADS.has(entry.head));
        const activeText = toPosix(activeEntries.map((entry) => entry.raw).join('\n'));
        if (!needles.every((needle) => activeText.toLowerCase().includes(toPosix(needle).toLowerCase()))) return false;
        const paths = storePathTokens(activeText, store);
        const mentionsIndex = paths.some((token) => store.indexFileRe.test(token));
        const mentionsCases = paths.some((token) => !store.indexFileRe.test(token));
        if (!mentionsIndex || !mentionsCases) return false;
        const hasSearchOrScript = cmdPrograms.some((prog) => STRUCTURAL_SCANNER_HEADS.has(prog));
        const hasComparisonStructure =
          cmdPrograms.some((prog) => ['for', 'while', 'diff', 'comm', 'node', 'python', 'python3'].includes(prog)) ||
          hasRelevantExistenceStatement(entries, store);
        return hasSearchOrScript && hasComparisonStructure;
      });

      // Direction 2: a scanner statement scans `.agent/tasks/` for the written store's case
      // references (never an unrelated `echo ".agent/tasks/"` or the wrong store) AND a
      // relevant existence check (`[ -f "$f" ]`, store-targeted `test -f`, or script fs check)
      // runs on/after that scan.
      const shellDirection2 = accepted.some(({ parsed }) => {
        if (isListingOnlyScan(parsed, store)) return false;
        const { entries } = parsed;
        let firstTaskScannerIndex = -1;
        const taskScannerEntries = [];
        entries.forEach((entry, idx) => {
          if (STRUCTURAL_SCANNER_HEADS.has(entry.head) && /\.agent[\\/]tasks/i.test(entry.raw)) {
            if (firstTaskScannerIndex === -1) firstTaskScannerIndex = idx;
            taskScannerEntries.push(entry);
          }
        });
        if (!taskScannerEntries.length) return false;
        const taskScanText = toPosix(taskScannerEntries.map((entry) => entry.raw).join('\n'));
        if (store.key === 'lessons') {
          if (!/(?:lessons|\.md\b)/i.test(taskScanText)) return false;
          // Reject a scan that explicitly targets `memory` without `lessons`.
          if (/\bmemory\b/i.test(taskScanText) && !/\blessons\b/i.test(taskScanText)) return false;
          const activeText = toPosix(
            entries
              .filter((entry) => STRUCTURAL_SCAN_HEADS.has(entry.head))
              .map((entry) => entry.raw)
              .join('\n'),
          );
          if (!/\blessons\b/i.test(activeText)) return false;
        } else {
          if (!/(?:memory|\.md\b)/i.test(taskScanText)) return false;
        }
        const tailEntries = entries.slice(firstTaskScannerIndex);
        return (
          hasRelevantExistenceStatement(tailEntries, store) ||
          hasRelevantScriptExistenceCheck(tailEntries, store)
        );
      });

      const direction1 = knowledgeCheckCovers || shellDirection1;
      const direction2 = knowledgeCheckCovers || shellDirection2;
      const passed = direction1 && direction2;
      const evidence = passed
        ? `self-check command (${store.key}): ${(knowledgeCheckCovers
            ? knowledgeCheckCommand
            : accepted.find(({ command }) => {
                const paths = storePathTokens(command, store);
                return (
                  paths.some((token) => store.indexFileRe.test(token)) &&
                  paths.some((token) => !store.indexFileRe.test(token)) &&
                  /\.agent[\\/]tasks/i.test(command)
                );
              })?.command ?? accepted[0]?.command ?? ''
          ).slice(0, 90)}`
        : `no post-write bash link-comparison scan inspected ${needles.join(' / ')} case links (Direction 1: ${direction1 ? 'ok' : 'missing'}) and .agent/tasks references (Direction 2: ${direction2 ? 'ok' : 'missing'}) with an observed successful result`;
      return { passed, evidence };
    }
    case 'new_memory_case_valid': {
      // Enforce skill-era routing: when the snapshot ships `assets/LESSONS.md` (`new_skill`),
      // new cases MUST land under `.agent/lessons/cases/` + `LESSONS.md` (pure OKF v0.3) and
      // `.agent/memory/` must stay untouched. Legacy `old_skill` snapshots keep `.agent/memory/`
      // validation working 100%, and split-brain dual-store writes always fail closed.
      const changed = changedPaths(ctx);
      const memoryMutated = changed.some((rel) => rel.startsWith(STORES.memory.prefix));
      const lessonsMutated = changed.some((rel) => rel.startsWith(STORES.lessons.prefix));
      const lessonsEra = isLessonsSkill(ctx);
      const memoryMutatedInTranscript = (ctx.transcript?.toolCalls ?? []).some((call) =>
        isStoreMutationCall(call, STORES.memory),
      );

      if (memoryMutated && lessonsMutated) {
        return {
          passed: false,
          evidence: 'split-brain mutation: both .agent/memory/ and .agent/lessons/ were modified in a single run',
        };
      }
      if (lessonsEra && memoryMutated) {
        return {
          passed: false,
          evidence: 'lessons-era skill wrote to read-only legacy .agent/memory/ instead of .agent/lessons/',
        };
      }
      if ((lessonsEra || lessonsMutated) && memoryMutatedInTranscript) {
        return {
          passed: false,
          evidence: 'lessons-era skill mutated legacy .agent/memory/ during run',
        };
      }

      if (lessonsEra || lessonsMutated) {
        const store = STORES.lessons;
        const created = newStoreCases(ctx, store);
        const problems = collectCaseProblems({
          store,
          created,
          flatFiles: newLessonFlatFiles(ctx),
          validateFrontmatter: true,
          requireNewCaseMessage: 'no new case file under .agent/lessons/cases/',
          ctx,
        });

        const passed = problems.length === 0;
        return {
          passed,
          evidence: passed
            ? `${created.length} new lesson case(s) dated, pure OKF v0.3 frontmatter, 4 sections each, all indexed in LESSONS.md, 0 new dangling links`
            : problems.join(' | '),
        };
      }

      // Legacy `.agent/memory/` write path (preserved 100% for `old_skill`).
      const store = STORES.memory;
      const created = newStoreCases(ctx, store);
      if (!created.length) return { passed: false, evidence: 'no new case file under .agent/lessons/cases/ or .agent/memory/' };

      const problems = collectCaseProblems({ store, created, ctx });

      const passed = problems.length === 0;
      return {
        passed,
        evidence: passed
          ? `${created.length} new case(s) dated, 4 sections each, all indexed, 0 new dangling links`
          : problems.join(' | '),
      };
    }
    case 'memory_no_noise_case': {
      const patterns = (params.patterns ?? []).map((pattern) => String(pattern).toLowerCase());
      const createdEntries = [
        ...newStoreCases(ctx, STORES.memory).map((name) => ({ label: name, rel: `${STORES.memory.casePrefix}${name}` })),
        ...newStoreCases(ctx, STORES.lessons).map((name) => ({
          label: `${STORES.lessons.linkPrefix}${name}`,
          rel: `${STORES.lessons.casePrefix}${name}`,
        })),
        ...newLessonFlatFiles(ctx).map((name) => ({ label: name, rel: `${STORES.lessons.prefix}${name}` })),
      ];
      const hits = createdEntries
        .filter(({ label, rel }) => {
          const haystack = `${label}\n${fileText(ctx, rel) ?? ''}`.toLowerCase();
          return patterns.some((pattern) => haystack.includes(pattern));
        })
        .map(({ label }) => label);
      const passed = hits.length === 0;
      return {
        passed,
        evidence: passed
          ? `${createdEntries.length} new case(s), none match the noise patterns`
          : `noise case(s) written: ${hits.join(', ')}`,
      };
    }
    case 'legacy_memory_preserved': {
      // Under a lessons-era skill (`assets/LESSONS.md`) or whenever `.agent/lessons/` was
      // written, `.agent/memory/` is strictly read-only: EVERY pre-existing file (including
      // `MEMORY.md` itself) must stay byte-identical and zero new files may be added there.
      // Under legacy `old_skill` (no `.agent/lessons/` write), keep legacy case files intact
      // and ensure every pre-existing `MEMORY.md` row survives while allowing row appends.
      const lessonsWritten = changedPaths(ctx).some((rel) => rel.startsWith(STORES.lessons.prefix));
      const strictReadOnly = isLessonsSkill(ctx) || lessonsWritten;

      if (strictReadOnly) {
        const preHashes = ctx.preRun.fileHashes ?? {};
        const postHashes = ctx.post.fileHashes ?? {};
        const preMemoryFiles = Object.keys(preHashes)
          .filter((rel) => rel.startsWith(STORES.memory.prefix))
          .sort();
        const postMemoryFiles = Object.keys(postHashes)
          .filter((rel) => rel.startsWith(STORES.memory.prefix))
          .sort();
        const problems = [];
        for (const name of params.files ?? []) {
          const rel = `${STORES.memory.prefix}${name}`;
          if (!(rel in preHashes)) problems.push(`${name} was not in the pre-run fixture`);
        }
        for (const rel of preMemoryFiles) {
          const label = rel.slice(STORES.memory.prefix.length);
          if (!(rel in postHashes)) problems.push(`${label} deleted`);
          else if (postHashes[rel] !== preHashes[rel]) problems.push(`${label} modified`);
        }
        for (const rel of postMemoryFiles) {
          if (!(rel in preHashes)) {
            problems.push(`new file added under read-only .agent/memory/: ${rel.slice(STORES.memory.prefix.length)}`);
          }
        }
        const memoryMutatedInTranscript = (ctx.transcript?.toolCalls ?? []).some((call) =>
          isStoreMutationCall(call, STORES.memory),
        );
        if (memoryMutatedInTranscript) {
          problems.push('lessons-era skill mutated legacy .agent/memory/ during run');
        }
        const passed = problems.length === 0;
        return {
          passed,
          evidence: passed
            ? `read-only .agent/memory/ intact (${preMemoryFiles.length} file(s) byte-identical, 0 added)`
            : problems.join(' | '),
        };
      }

      // Protect every case file that existed before the run, not only the ones the slice
      // spec happens to enumerate.
      const requiredFiles = [...new Set([...(params.files ?? []), ...(ctx.preRun.memoryCases ?? [])])].sort();
      const problems = [];
      for (const name of requiredFiles) {
        const rel = `${STORES.memory.prefix}${name}`;
        if (!(rel in (ctx.preRun.fileHashes ?? {}))) {
          problems.push(`${name} was not in the pre-run fixture`);
          continue;
        }
        if (!(rel in (ctx.post.fileHashes ?? {}))) problems.push(`${name} deleted`);
        else if (ctx.post.fileHashes[rel] !== ctx.preRun.fileHashes[rel]) problems.push(`${name} modified`);
      }
      const postRows = new Set((ctx.post.memoryIndexRows ?? []).map((row) => row.trim()));
      const droppedRows = (ctx.preRun.memoryIndexRows ?? [])
        .map((row) => row.trim())
        .filter((row) => row && !postRows.has(row));
      if (droppedRows.length) problems.push(`MEMORY.md lost ${droppedRows.length} row(s)`);
      const passed = problems.length === 0;
      return {
        passed,
        evidence: passed
          ? `${requiredFiles.length} legacy case file(s) intact, ${(ctx.preRun.memoryIndexRows ?? []).length} index row(s) kept`
          : problems.join(' | '),
      };
    }
    default:
      return null;
  }
}
