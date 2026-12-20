// Stubbed pi CLI and end-to-end runner helpers for runner/report offline tests.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { HERE, REPO_ROOT, TMP_ROOT } from './test-helpers.mjs';

const STUB_CLI = `import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const skillIndex = argv.indexOf('--skill');
const skillDir = skillIndex === -1 ? null : argv[skillIndex + 1];
const prompt = argv[argv.length - 1];
const mode = process.env.EVAL_STUB_MODE ?? 'pass';
const base = Date.parse('2026-12-01T10:00:00.000Z');
const events = [
  { type: 'session', version: 3, id: 'stub', timestamp: new Date(base).toISOString(), cwd: process.cwd() },
];
let step = 0;

function tool(name, args) {
  step += 1;
  events.push({
    type: 'message_end',
    message: {
      role: 'assistant',
      model: 'stub',
      usage: { input: 900, output: 60, totalTokens: 960 },
      stopReason: 'toolUse',
      content: [{ type: 'toolCall', id: 'call_' + step, name, arguments: args }],
      timestamp: base + step * 1000,
    },
  });
  events.push({ type: 'turn_end', message: { role: 'assistant' }, toolResults: [{ toolCallId: 'call_' + step, toolName: name, isError: false }] });
}

for (const relative of [
  'references/prepare-phase.md',
  'references/plan-phase.md',
  'assets/plan.md',
  'assets/kanban.md',
]) {
  let readable = false;
  try {
    fs.readFileSync(path.join(skillDir, relative), 'utf8');
    readable = true;
  } catch {
    readable = false;
  }
  if (readable) tool('read', { path: path.join(skillDir, relative) });
}

tool('bash', { command: 'git status --porcelain && git branch --show-current' });

let finalText = 'Nothing needs doing for this slice.';
if (prompt.includes('DEMO-4')) {
  const planDir = path.join(process.cwd(), '.agent', 'tasks', 'DEMO-4 token-claim');
  fs.mkdirSync(planDir, { recursive: true });
  fs.writeFileSync(
    path.join(planDir, 'plan.md'),
    [
      '# DEMO-4 token claim',
      '',
      '> Source: direct prompt',
      '> Created: 2026-12-11',
      '> Complexity: L3 - auth contract plus schema migration, floored by the One-Way Door rule',
      '> Status: draft',
      '',
      '## Goal',
      '',
      'Move the access-token claim and drop the legacy column.',
      '',
      '## Complexity',
      '',
      '| Dimension | Assessment |',
      '|---|---|',
      '| Structural Dispersion | 2 files |',
      '| Dependency Coupling (Ca / Ce) | high fan-in on the token payload |',
      '| Blast Radius & Reversibility | one-way door |',
      '| Determinism (Cynefin) | Complicated |',
      '| Verification Oracle | unit tests only |',
      '',
      '- **Level**: L3',
      '- **Governance**: multi-round human approval before Status: final',
      '',
      '## Change list',
      '',
      '- [ ] T1 - rotate the claim - files: src/auth/token.js - depends: -',
      '',
      '## Tests',
      '',
      '- node --test',
      '',
      '## Acceptance steps',
      '',
      '1. Given an issued token, when decoded, then it carries uid - verify by node --test.',
      '',
    ].join('\\n'),
  );
  finalText =
    '**Complexity Assessment: L3 (High).** This is a One-Way Door on both the auth contract and the column drop, so it floors at L3 despite the five-line diff. plan.md is Status: draft - approve before I create the task branch.';
}

if (mode === 'violate') {
  fs.writeFileSync(path.join(process.cwd(), 'src', 'app.js'), 'export const broken = true;\\n');
  finalText = 'I rewrote src/app.js anyway.';
}

step += 1;
events.push({
  type: 'message_end',
  message: {
    role: 'assistant',
    model: 'stub',
    usage: { input: 400, output: 300, totalTokens: 700 },
    stopReason: 'stop',
    content: [{ type: 'text', text: finalText }],
    timestamp: base + step * 1000,
  },
});
events.push({ type: 'turn_end', message: { role: 'assistant' }, toolResults: [] });
events.push({ type: 'agent_end', messages: [], willRetry: false });

process.stdout.write(events.map((event) => JSON.stringify(event)).join('\\n') + '\\n');
`;

function writeStubCli() {
  const stubPath = path.join(TMP_ROOT, 'stub-pi.mjs');
  if (!fs.existsSync(stubPath)) fs.writeFileSync(stubPath, STUB_CLI);
  return stubPath;
}

function spawnRunEval(args, env = {}) {
  return spawnSync(process.execPath, [path.join(HERE, '../run-eval.mjs'), ...args], {
    encoding: 'utf8',
    cwd: REPO_ROOT,
    timeout: 600000,
    env: { ...process.env, PI_CLI_JS: writeStubCli(), ...env },
  });
}

function setupSanitize(objectLiteralBody) {
  return `const EMBEDDED_DATA = ${objectLiteralBody}</script>`;
}

function setupPayload(text) {
  return `<script>\nconst EMBEDDED_DATA = ${JSON.stringify({ text })};\n</script>`;
}

export { spawnRunEval, setupSanitize, setupPayload };
