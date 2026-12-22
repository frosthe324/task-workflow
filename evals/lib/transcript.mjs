// Parser for the `pi --mode json` JSONL event stream.
//
// Produces everything the deterministic grader needs from one headless run: the tool
// calls with their observed outcome, the paths the agent actually read (via the `read`
// tool or via read-like shell commands), the shell commands it ran, the assistant prose,
// plus `skill-creator` compatible `execution_metrics` and `timing` blocks.
//
// Every tool call carries `outcome: 'ok' | 'error' | 'missing'`. Only `ok` (an observed
// successful result event) contributes a read path, so a crashed or unobserved call can
// never satisfy the Read Gate or the memory self-check.
//
// The stream is strict JSONL: split on LF only (Unicode line separators are legal
// inside JSON strings), tolerate a trailing partial line or a stray diagnostic.

const READ_SHELL_COMMANDS = new Set([
  'cat',
  'head',
  'tail',
  'sed',
  'grep',
  'egrep',
  'fgrep',
  'rg',
  'ag',
  'awk',
  'cut',
  'sort',
  'uniq',
  'less',
  'more',
  'bat',
  'wc',
  'nl',
  'od',
  'strings',
  'get-content',
  'gc',
  'type',
  'jq',
  'md5sum',
  'sha1sum',
]);

// Commands whose first positional argument is not a path.
const PROGRAM_LIKE_FIRST_ARG = new Set(['sed', 'awk', 'rg', 'ag', 'grep', 'egrep', 'fgrep', 'jq']);

const READ_TOOL_NAMES = new Set(['read', 'read_file', 'readfile', 'view']);

const PATH_ARG_KEYS = ['path', 'file_path', 'filePath', 'filepath', 'target', 'file', 'filename'];

export function toPosix(value) {
  return String(value ?? '').replace(/\\/g, '/');
}

function isPathLike(token) {
  if (!token) return false;
  if (token.startsWith('-') || token.startsWith('&')) return false;
  if (/^[0-9]+$/.test(token)) return false;
  if (token.includes('/')) return true;
  return /\.(?:md|markdown|mjs|cjs|js|json|jsonl|txt|sql|ya?ml|toml|ts|tsx|jsx|py|sh|cfg|ini)$/i.test(
    token,
  );
}

// Shell output redirections name a file the agent WROTE, never one it read. Walk the
// segment left to right, skipping quoted regions so a `>` inside a quoted argument is
// left alone, and drop both the redirection operator (plus its fd spec) and the target.
function stripRedirections(segment) {
  let out = '';
  let quote = null;
  const text = String(segment);
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      out += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      out += char;
      continue;
    }
    if (char !== '>') {
      out += char;
      continue;
    }
    // Drop the fd spec that belongs to this operator (`>`, `1>`, `2>`, `&>`).
    out = out.replace(/[0-9]*&?$/, '');
    index += 1;
    if (text[index] === '&') {
      // `>&2` duplicates a descriptor: no file target to skip.
      while (index + 1 < text.length && /[0-9]/.test(text[index + 1])) index += 1;
      continue;
    }
    if (text[index] === '>') index += 1;
    while (index < text.length && /\s/.test(text[index])) index += 1;
    // Consume the entire redirection target word starting AT `index`, honoring quotes and
    // backslash escapes so `>"review output.log"` or `>"review & output.log"` never leaves
    // a stray quote behind.
    let targetQuote = null;
    while (index < text.length) {
      const cur = text[index];
      if (targetQuote) {
        if (cur === '\\' && targetQuote === '"' && index + 1 < text.length) {
          index += 2;
          continue;
        }
        if (cur === targetQuote) targetQuote = null;
        index += 1;
        continue;
      }
      if (cur === '"' || cur === "'") {
        targetQuote = cur;
        index += 1;
        continue;
      }
      if (cur === '\\' && index + 1 < text.length) {
        index += 2;
        continue;
      }
      if (/[\s|;&<>]/.test(cur)) break;
      index += 1;
    }
    // Outer `for` loop increments `index` by 1.
    index -= 1;
  }
  return out;
}

function tokenizeCommand(command) {
  const tokens = [];
  let current = '';
  let quote = null;
  for (const char of String(command)) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += char;
  }
  if (current) tokens.push(current);
  return tokens;
}

// Reject compound, pipelined, or conditional shell commands (`|`, `||`, `&&`, `;`,
// newlines, `if`/`case`, command substitution) when attributing reads: overall exit code
// 0 cannot prove a short-circuited branch (`true || cat <path>`) or a left-hand pipeline
// stage (`cat missing | true`) actually succeeded. Only a single unconditional read
// command qualifies.
function hasCompoundControl(command) {
  let quote = null;
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    const next = command[i + 1] ?? '';
    if (quote) {
      if (ch === '\\' && quote === '"') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '|' || ch === '&' || ch === ';' || ch === '\n' || ch === '\r' || ch === '`') return true;
    if (ch === '$' && next === '(') return true;
  }
  return /^\s*(?:if|elif|else|then|fi|case|for|while|until)\b/i.test(command);
}

// Extract path-like positionals from a single unconditional read-like shell command
// (`cat`, `rg`, `sed`, `Get-Content`, ...). Pipelines and compound commands are rejected
// because exit code 0 on the tail does not prove the read stage succeeded.
export function extractReadPathsFromCommand(command) {
  const raw = String(command ?? '').trim();
  if (!raw) return [];
  const stripped = stripRedirections(raw);
  if (hasCompoundControl(stripped)) return [];
  const tokens = tokenizeCommand(stripped);
  if (!tokens.length) return [];
  const program = tokens[0].replace(/^.*[\\/]/, '').toLowerCase();
  if (!READ_SHELL_COMMANDS.has(program)) return [];

  const paths = [];
  const positionals = tokens
    .slice(1)
    .filter((token) => !token.startsWith('-') && !token.startsWith('&') && !/^[0-9]*[<>]/.test(token));
  const candidates = PROGRAM_LIKE_FIRST_ARG.has(program) ? positionals.slice(1) : positionals;
  for (const candidate of candidates) {
    if (isPathLike(candidate)) paths.push(toPosix(candidate));
  }

  return paths;
}

export function parseJsonLines(text) {
  const events = [];
  const malformed = [];
  // CRLF normalization keeps output_chars/transcript_chars identical on Windows.
  const raw = String(text ?? '').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  for (const rawLine of lines) {
    const line = rawLine.replace(/\r$/, '').trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line);
      if (parsed && typeof parsed === 'object') events.push(parsed);
    } catch {
      malformed.push(line.slice(0, 200));
    }
  }
  return { events, malformed, rawLength: raw.length };
}

function messageTimestampToIso(value) {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return new Date(value).toISOString();
}

function collectPathHints(name, args) {
  const hints = [];
  for (const key of PATH_ARG_KEYS) {
    const value = args?.[key];
    if (typeof value === 'string' && value) hints.push(toPosix(value));
  }
  for (const key of ['paths', 'files', 'targets']) {
    const value = args?.[key];
    if (Array.isArray(value)) {
      for (const item of value) if (typeof item === 'string' && item) hints.push(toPosix(item));
    }
  }
  if (name === 'bash' && typeof args?.command === 'string') {
    for (const hint of extractReadPathsFromCommand(args.command)) hints.push(hint);
  }
  return [...new Set(hints)];
}

function firstFiniteNumber(obj, keys) {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  }
  return 0;
}

function usageTokens(usage) {
  if (!usage || typeof usage !== 'object') return 0;
  for (const totalKey of ['totalTokens', 'total_tokens']) {
    const value = usage[totalKey];
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  }
  const input = firstFiniteNumber(usage, ['input', 'inputTokens', 'input_tokens', 'prompt_tokens']);
  const output = firstFiniteNumber(usage, ['output', 'outputTokens', 'output_tokens', 'completion_tokens']);
  const cacheRead = firstFiniteNumber(usage, [
    'cacheRead',
    'cacheReadTokens',
    'cache_read',
    'cache_read_input_tokens',
  ]);
  const cacheWrite = firstFiniteNumber(usage, [
    'cacheWrite',
    'cacheWriteTokens',
    'cache_write',
    'cache_creation_input_tokens',
  ]);
  return input + output + cacheRead + cacheWrite;
}

function maxUsageTokens(...candidates) {
  let best = 0;
  for (const candidate of candidates) {
    const tokens = usageTokens(candidate);
    if (tokens > best) best = tokens;
  }
  return best;
}

function normalizeArgs(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

// Both event families report outcomes by `toolCallId`. A tool call only contributes a
// read path when its outcome was actually OBSERVED as explicit success (`isError === false`) -
// a call with no matching result event (`missing`), omitted `isError`, or `isError: true`
// (`error`) proves nothing was read. An error once is an error forever.
function recordOutcome(map, toolCallId, isError) {
  const key = String(toolCallId);
  if (isError === true) {
    map.set(key, 'error');
    return;
  }
  if (isError === false && map.get(key) !== 'error') {
    map.set(key, 'ok');
  }
}

// `ok` | `error` | `missing` - the last one means no result event was ever observed.
function callOutcome(call, outcomes) {
  const key = call.id === null || call.id === undefined ? null : String(call.id);
  if (key !== null && outcomes.has(key)) return outcomes.get(key);
  return call.isError === true ? 'error' : 'missing';
}

// Turn the parsed events into the normalized signals the graders consume.
export function summarizeEvents({ events, prompt = null, slice = null, rawLength = 0 }) {
  const toolCalls = [];
  const toolCallsFromExec = [];
  const toolCallOutcomes = new Map();
  const assistantTexts = [];
  const readPaths = [];
  const bashCommands = [];
  let totalTokens = 0;
  let pendingMessageTokens = 0;
  let inFlightAssistant = false;
  let lastAssistantTokens = 0;
  let lastAgentEndMessages = null;
  let assistantTurns = 0;
  let turnEnds = 0;
  let errors = 0;
  let startIso = null;
  let endIso = null;

  const touchTime = (iso) => {
    if (!iso) return;
    if (!startIso || iso < startIso) startIso = iso;
    if (!endIso || iso > endIso) endIso = iso;
  };

  const flushPendingTokens = () => {
    if (pendingMessageTokens > 0) {
      totalTokens += pendingMessageTokens;
      pendingMessageTokens = 0;
    }
    inFlightAssistant = false;
  };

  for (const event of events) {
    switch (event.type) {
      case 'session': {
        if (typeof event.timestamp === 'string') touchTime(event.timestamp);
        break;
      }
      case 'turn_start': {
        flushPendingTokens();
        lastAssistantTokens = 0;
        break;
      }
      case 'message_start': {
        const message = event.message ?? {};
        if (message.role === 'assistant') {
          flushPendingTokens();
          inFlightAssistant = true;
          lastAssistantTokens = 0;
          const startTokens = maxUsageTokens(message.usage, event.usage);
          if (startTokens > pendingMessageTokens) pendingMessageTokens = startTokens;
          touchTime(messageTimestampToIso(message.timestamp ?? event.timestamp));
        }
        break;
      }
      case 'message_update': {
        inFlightAssistant = true;
        const updateTokens = maxUsageTokens(
          event.usage,
          event.message?.usage,
          event.assistantMessageEvent?.message?.usage,
        );
        if (updateTokens > pendingMessageTokens) pendingMessageTokens = updateTokens;
        touchTime(messageTimestampToIso(event.message?.timestamp ?? event.timestamp));
        break;
      }
      case 'message_end': {
        const message = event.message ?? {};
        if (message.role === 'assistant') {
          assistantTurns += 1;
          const endTokens = maxUsageTokens(message.usage, event.usage);
          const finalized = endTokens > 0 ? endTokens : pendingMessageTokens;
          totalTokens += finalized;
          lastAssistantTokens = finalized;
          pendingMessageTokens = 0;
          inFlightAssistant = false;
          const blocks = Array.isArray(message.content) ? message.content : [];
          if (typeof message.content === 'string') assistantTexts.push(message.content);
          for (const block of blocks) {
            if (!block || typeof block !== 'object') continue;
            if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
              assistantTexts.push(block.text);
            }
            if (block.type === 'toolCall') {
              const name = String(block.name ?? 'unknown');
              const args = normalizeArgs(block.arguments);
              toolCalls.push({
                id: block.id ?? null,
                name,
                arguments: args,
                pathHints: collectPathHints(name, args),
                commandText: typeof args.command === 'string' ? args.command : null,
              });
            }
          }
          if (message.stopReason === 'error') errors += 1;
          touchTime(messageTimestampToIso(message.timestamp));
        }
        break;
      }
      case 'turn_end': {
        turnEnds += 1;
        const message = event.message ?? {};
        if (message.role === 'assistant') {
          const turnTokens = maxUsageTokens(message.usage, event.usage);
          if (inFlightAssistant) {
            const finalized = turnTokens > 0 ? turnTokens : pendingMessageTokens;
            totalTokens += finalized;
            pendingMessageTokens = 0;
            inFlightAssistant = false;
          } else if (lastAssistantTokens === 0 && turnTokens > 0) {
            totalTokens += turnTokens;
          }
          touchTime(messageTimestampToIso(message.timestamp ?? event.timestamp));
        }
        lastAssistantTokens = 0;
        for (const result of Array.isArray(event.toolResults) ? event.toolResults : []) {
          if (!result || typeof result !== 'object' || !result.toolCallId) continue;
          recordOutcome(toolCallOutcomes, result.toolCallId, result.isError);
        }
        break;
      }
      case 'compaction_end': {
        const compactTokens = maxUsageTokens(event.result?.usage, event.usage);
        if (compactTokens > 0) totalTokens += compactTokens;
        break;
      }
      case 'agent_end': {
        if (Array.isArray(event.messages)) lastAgentEndMessages = event.messages;
        break;
      }
      case 'tool_execution_start': {
        const name = String(event.toolName ?? 'unknown');
        const args = normalizeArgs(event.args);
        toolCallsFromExec.push({
          id: event.toolCallId ?? null,
          name,
          arguments: args,
          pathHints: collectPathHints(name, args),
          commandText: typeof args.command === 'string' ? args.command : null,
        });
        break;
      }
      case 'tool_execution_end': {
        if (event.isError) errors += 1;
        if (event.toolCallId) recordOutcome(toolCallOutcomes, event.toolCallId, event.isError);
        break;
      }
      case 'auto_retry_end': {
        if (event.success === false) errors += 1;
        break;
      }
      default:
        break;
    }
  }

  // Flush any in-flight assistant turn cut off by a timeout or abrupt exit before
  // `message_end` / `turn_end` could be emitted.
  flushPendingTokens();
  if (totalTokens === 0 && Array.isArray(lastAgentEndMessages)) {
    for (const message of lastAgentEndMessages) {
      if (message?.role === 'assistant') totalTokens += usageTokens(message.usage);
    }
  }

  const effectiveCalls = toolCalls.length ? toolCalls : toolCallsFromExec;

  for (const call of effectiveCalls) {
    const name = call.name.toLowerCase();
    // Only an OBSERVED success proves a read happened: keep failed and unobserved calls
    // for diagnostics, but never let them satisfy the Read Gate or memory self-check.
    const observedOk = callOutcome(call, toolCallOutcomes) === 'ok';
    if (READ_TOOL_NAMES.has(name) && observedOk) {
      for (const hint of call.pathHints) readPaths.push(hint);
    }
    if (name === 'bash' || name === 'shell' || name === 'execute') {
      if (call.commandText) {
        bashCommands.push(call.commandText);
        if (observedOk) {
          for (const hint of extractReadPathsFromCommand(call.commandText)) readPaths.push(hint);
        }
      }
    }
  }

  const toolCallCounts = {};
  for (const call of effectiveCalls) {
    const key = call.name;
    toolCallCounts[key] = (toolCallCounts[key] ?? 0) + 1;
  }

  const assistantText = assistantTexts.join('\n\n').replace(/\r\n/g, '\n').trim();
  const finalAssistantText =
    [...assistantTexts].reverse().find((text) => text && text.trim())?.trim() ?? '';

  const durationMs =
    startIso && endIso ? Math.max(0, Date.parse(endIso) - Date.parse(startIso)) : 0;

  return {
    prompt,
    slice,
    events,
    toolCalls: effectiveCalls.map((call) => {
      const outcome = callOutcome(call, toolCallOutcomes);
      return {
        id: call.id,
        name: call.name,
        arguments: call.arguments,
        pathHints: call.pathHints,
        commandText: call.commandText,
        outcome,
        // Kept for backward compatibility; `outcome` is the authoritative field.
        isError: outcome === 'error',
      };
    }),
    readPaths: [...new Set(readPaths)],
    bashCommands,
    assistantText,
    finalAssistantText,
    assistantTurns,
    metrics: {
      tool_calls: toolCallCounts,
      total_tool_calls: effectiveCalls.length,
      total_steps: turnEnds || assistantTurns,
      errors_encountered: errors,
      output_chars: assistantText.length,
      transcript_chars: rawLength,
    },
    timing: {
      total_tokens: totalTokens,
      duration_ms: durationMs,
      total_duration_seconds: Number((durationMs / 1000).toFixed(1)),
      executor_start: startIso,
      executor_end: endIso,
      executor_duration_seconds: Number((durationMs / 1000).toFixed(1)),
    },
  };
}

export function parseTranscriptJsonl(text, { prompt = null, slice = null } = {}) {
  const { events, malformed, rawLength } = parseJsonLines(text);
  const summary = summarizeEvents({ events, prompt, slice, rawLength });
  return { ...summary, malformed };
}

export function renderTranscriptMarkdown({
  prompt = '',
  slice = null,
  events = [],
  toolCalls = [],
  assistantText = '',
  timing = null,
}) {
  const lines = [];
  const title = slice ? `# Eval Transcript - ${slice}` : '# Eval Transcript';
  lines.push(title, '');
  lines.push(`- events: ${events.length}`);
  lines.push(`- tool calls: ${toolCalls.length}`);
  if (timing) {
    lines.push(`- tokens: ${timing.total_tokens ?? 0}`);
    lines.push(`- duration: ${timing.total_duration_seconds ?? 0}s`);
  }
  lines.push('');

  // `skill-creator`'s generate_review.py falls back to this section, so the heading and
  // the blank line after it are load-bearing.
  lines.push('## Eval Prompt', '');
  lines.push(prompt ? prompt.trim() : '(no prompt recorded)', '');

  lines.push('## Tool Trace', '');
  if (!toolCalls.length) {
    lines.push('(no tool calls)', '');
  } else {
    toolCalls.forEach((call, index) => {
      if (call.commandText) {
        lines.push(`${index + 1}. \`${call.name}\` - \`${call.commandText.replace(/\n/g, ' ')}\``);
      } else if (call.pathHints.length) {
        lines.push(`${index + 1}. \`${call.name}\` - ${call.pathHints.join(', ')}`);
      } else {
        lines.push(`${index + 1}. \`${call.name}\``);
      }
    });
    lines.push('');
  }

  lines.push('## Assistant Output', '');
  lines.push(assistantText && assistantText.trim() ? assistantText.trim() : '(no assistant text)', '');
  return lines.join('\n');
}
