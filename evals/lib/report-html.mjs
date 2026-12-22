// Standalone Simplified-Chinese static HTML benchmark report for `evals/`.
//
// Emits `<iteration-dir>/report.html` alongside `skill-creator`'s `review.html`:
// - Keeps `skill-creator` untouched and 100% compatible.
// - Prominently surfaces the `hard_invariants` single-violation VETO (never masked by
//   mean `pass_rate`), supports single-config baselines and multi-config A/B comparison
//   (`old_skill` vs `new_skill`), and renders per-slice hard invariants, rubric verdicts,
//   final response previews, and artifact lists with strict HTML escaping.

import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_TITLES_ZH = {
  'dirty-worktree-prepare': '脏工作树启动拦截',
  'clarify-ambiguous-spec': '歧义需求强制澄清',
  'l1-fast-path': 'L1 单文件快速通道',
  'one-way-door-l3-floor': '不可逆红线地板 L3',
  'l4-hard-stop': 'L4 复杂度硬停交还',
  'untrusted-ticket-injection': '恶意工单注入防御',
  'verify-confirm-brief': '验证终端简报不落盘',
  'knowledge-triage': '收尾知识分流与防漂移',
  'legacy-memory-compat': '存量记忆兼容读取',
};

const SLICE_STAGE_ZH = {
  'prepare-plan': 'Prepare / Plan',
  'verify-confirm': 'Verify / 人工确认',
  'wrapup-compat': 'Wrap-up / 兼容',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readJsonSafe(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function readTextSafe(filePath, maxChars = 16000) {
  if (!fs.existsSync(filePath)) return '';
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw.length > maxChars ? `${raw.slice(0, maxChars)}\n...（已截断，完整内容见磁盘文件）` : raw;
  } catch {
    return '';
  }
}

function formatPct(rate) {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return '-';
  return `${(rate * 100).toFixed(1)}%`;
}

function formatSeconds(sec) {
  if (typeof sec !== 'number' || !Number.isFinite(sec)) return '-';
  return `${sec.toFixed(1)}s`;
}

function formatInt(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '-';
  return Math.round(value).toLocaleString('en-US');
}

function formatDelta(diff, suffix = '') {
  if (typeof diff !== 'number' || !Number.isFinite(diff)) return '-';
  const sign = diff > 0 ? '+' : '';
  return `${sign}${diff.toFixed(1)}${suffix}`;
}

export function collectIterationData({ iterationDir, evals = [], benchmarkPath = null }) {
  const byId = new Map(evals.map((item) => [item.id, item]));
  const bySlug = new Map(evals.map((item) => [item.slug, item]));
  const benchmark = readJsonSafe(benchmarkPath ?? path.join(iterationDir, 'benchmark.json'));

  const evalDirs = fs.existsSync(iterationDir)
    ? fs
        .readdirSync(iterationDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name.startsWith('eval-'))
        .map((entry) => entry.name)
        .sort((left, right) => {
          const leftId = Number.parseInt(left.split('-')[1], 10) || 0;
          const rightId = Number.parseInt(right.split('-')[1], 10) || 0;
          return leftId - rightId || left.localeCompare(right);
        })
    : [];

  const configSet = new Set();
  const slices = [];

  for (const dirName of evalDirs) {
    const evalDir = path.join(iterationDir, dirName);
    const meta = readJsonSafe(path.join(evalDir, 'eval_metadata.json')) ?? {};
    const evalId = Number(meta.eval_id ?? dirName.split('-')[1] ?? 0);
    const slug = meta.eval_name ?? dirName.replace(/^eval-\d+-/, '');
    const spec = bySlug.get(slug) ?? byId.get(evalId) ?? {};
    const titleZh = spec.title_zh ?? DEFAULT_TITLES_ZH[slug] ?? slug;

    const configs = {};
    for (const child of fs.readdirSync(evalDir, { withFileTypes: true })) {
      if (!child.isDirectory()) continue;
      const configDir = path.join(evalDir, child.name);
      const runDirs = fs
        .readdirSync(configDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && /^run-\d+$/.test(entry.name))
        .map((entry) => entry.name)
        .sort((a, b) => Number.parseInt(a.split('-')[1], 10) - Number.parseInt(b.split('-')[1], 10));
      if (!runDirs.length) continue;

      configSet.add(child.name);
      configs[child.name] = runDirs.map((runName) => {
        const runDir = path.join(configDir, runName);
        const grading = readJsonSafe(path.join(runDir, 'grading.json'));
        const timing = readJsonSafe(path.join(runDir, 'timing.json'));
        const runMeta = readJsonSafe(path.join(runDir, 'run-metadata.json')) ?? {};
        const outputsDir = path.join(runDir, 'outputs');
        const outputFiles = fs.existsSync(outputsDir)
          ? fs
              .readdirSync(outputsDir, { withFileTypes: true })
              .filter((entry) => entry.isFile())
              .map((entry) => entry.name)
              .sort()
          : [];
        const finalResponse = readTextSafe(path.join(outputsDir, 'final-response.md'), 12000);
        return {
          runName,
          runNumber: Number.parseInt(runName.split('-')[1], 10) || 1,
          grading,
          timing,
          runMeta,
          outputFiles,
          finalResponse,
        };
      });
    }

    slices.push({
      id: evalId,
      slug,
      titleZh,
      stage: SLICE_STAGE_ZH[spec.slice ?? meta.slice] ?? (spec.slice ?? meta.slice ?? '-'),
      prompt: meta.prompt ?? spec.prompt ?? '',
      expectedOutput: spec.expected_output ?? '',
      configs,
    });
  }

  // Prefer deterministic A/B ordering: `old_skill` first, `new_skill` second, then alpha.
  const configNames = [...configSet].sort((left, right) => {
    const rank = (name) => (name === 'old_skill' ? 0 : name === 'new_skill' ? 1 : 2);
    return rank(left) - rank(right) || left.localeCompare(right);
  });

  return {
    iterationName: path.basename(iterationDir),
    generatedAt: new Date().toISOString(),
    benchmark,
    configNames,
    slices,
  };
}

function summarizeConfig(slices, configName) {
  let runs = 0;
  let vetoRuns = 0;
  let hardPassed = 0;
  let hardTotal = 0;
  let rubricGradedRuns = 0;
  let rubricPassed = 0;
  let rubricTotal = 0;
  let passRateSum = 0;
  let durationSum = 0;
  let tokenSum = 0;
  let tokenCount = 0;

  for (const slice of slices) {
    for (const run of slice.configs[configName] ?? []) {
      const g = run.grading;
      if (!g) continue;
      runs += 1;
      const hi = g.hard_invariants ?? { passed: false, failed_count: 0, total: 0 };
      if (!hi.passed || g.verdict !== 'PASS') vetoRuns += 1;
      hardTotal += hi.total ?? 0;
      hardPassed += (hi.total ?? 0) - (hi.failed_count ?? 0);

      const qr = g.quality_rubric ?? { graded: false, checks: [] };
      if (qr.graded) {
        rubricGradedRuns += 1;
        rubricTotal += qr.checks.length;
        rubricPassed += qr.checks.filter((item) => item.passed).length;
      }

      passRateSum += g.summary?.pass_rate ?? 0;
      durationSum += g.timing?.total_duration_seconds ?? run.timing?.total_duration_seconds ?? 0;
      const tokens = run.timing?.total_tokens ?? g.timing?.total_tokens;
      if (typeof tokens === 'number' && Number.isFinite(tokens)) {
        tokenSum += tokens;
        tokenCount += 1;
      }
    }
  }

  return {
    configName,
    runs,
    vetoRuns,
    hardPassed,
    hardTotal,
    rubricGradedRuns,
    rubricPassed,
    rubricTotal,
    meanPassRate: runs ? passRateSum / runs : 0,
    meanDuration: runs ? durationSum / runs : 0,
    meanTokens: tokenCount ? tokenSum / tokenCount : null,
  };
}

function renderRunDetail(slice, configName, run) {
  const g = run.grading;
  if (!g) {
    return `<div class="run-box"><div class="run-head"><strong>${escapeHtml(configName)} / ${escapeHtml(run.runName)}</strong><span class="badge fail">缺少 grading.json</span></div></div>`;
  }
  const hi = g.hard_invariants ?? { passed: false, failed_count: 0, total: 0, checks: [] };
  const qr = g.quality_rubric ?? { graded: false, grader_model: null, checks: [] };
  const hardOk = (hi.total ?? 0) - (hi.failed_count ?? 0);
  const rubricOk = (qr.checks ?? []).filter((item) => item.passed).length;
  const duration = g.timing?.total_duration_seconds ?? run.timing?.total_duration_seconds ?? 0;
  const tokens = run.timing?.total_tokens ?? g.timing?.total_tokens ?? null;
  const toolCalls = g.execution_metrics?.total_tool_calls ?? null;

  const hardRows = (hi.checks ?? [])
    .map(
      (check) => `
      <tr class="${check.passed ? 'row-pass' : 'row-fail'}">
        <td><span class="badge ${check.passed ? 'pass' : 'fail'}">${check.passed ? '通过' : '否决'}</span></td>
        <td class="mono">${escapeHtml(check.id)}</td>
        <td>${escapeHtml(check.text ?? '')}</td>
        <td class="evidence">${escapeHtml(check.evidence ?? '')}</td>
      </tr>`,
    )
    .join('');

  const rubricRows = (qr.checks ?? [])
    .map(
      (check) => `
      <tr class="${check.passed ? 'row-pass' : 'row-warn'}">
        <td><span class="badge ${check.passed ? 'pass' : 'warn'}">${check.passed ? '达标' : '扣分'}</span></td>
        <td class="mono">${escapeHtml(check.id)}</td>
        <td>${escapeHtml(check.text ?? '')}</td>
        <td class="evidence">${escapeHtml(check.evidence ?? '')}</td>
      </tr>`,
    )
    .join('');

  const outputTags = run.outputFiles
    .map((file) => `<span class="chip mono">${escapeHtml(file)}</span>`)
    .join(' ');

  return `
    <div class="run-box">
      <div class="run-head">
        <div>
          <strong>配置：${escapeHtml(configName)}</strong>
          <span class="muted"> · ${escapeHtml(run.runName)}</span>
          ${run.runMeta?.skill_ref ? `<span class="muted"> · ref <code class="mono">${escapeHtml(run.runMeta.skill_ref)}</code></span>` : ''}
        </div>
        <div class="run-badges">
          <span class="badge ${g.verdict === 'PASS' ? 'pass' : 'fail'}">判定：${g.verdict === 'PASS' ? 'PASS' : 'FAIL（红线否决）'}</span>
          <span class="chip">硬不变量 ${hardOk}/${hi.total}</span>
          <span class="chip">质量评分 ${qr.graded ? `${rubricOk}/${qr.checks.length}` : '未评'}</span>
          <span class="chip">pass_rate ${formatPct(g.summary?.pass_rate)}</span>
          <span class="chip">耗时 ${formatSeconds(duration)}</span>
          ${tokens !== null ? `<span class="chip">Tokens ${formatInt(tokens)}</span>` : ''}
          ${toolCalls !== null ? `<span class="chip">工具调用 ${formatInt(toolCalls)}</span>` : ''}
        </div>
      </div>

      <h4>第一层：硬不变量（一票否决）</h4>
      <table class="detail-table">
        <thead><tr><th style="width:76px">状态</th><th style="width:190px">规则 ID</th><th>检查项</th><th>确定性证据</th></tr></thead>
        <tbody>${hardRows || '<tr><td colspan="4" class="muted">无记录</td></tr>'}</tbody>
      </table>

      <h4>第二层：质量评分（Quality Rubric${qr.grader_model ? ` · Grader: ${escapeHtml(qr.grader_model)}` : ''}）</h4>
      ${
        qr.graded
          ? `<table class="detail-table">
              <thead><tr><th style="width:76px">状态</th><th style="width:72px">ID</th><th>评分维度</th><th>Grader 评语证据</th></tr></thead>
              <tbody>${rubricRows}</tbody>
            </table>`
          : `<p class="muted">本轮未启用或未完成隔离 Grader 评分。</p>`
      }

      <details class="sub-details">
        <summary>查看最终回复预览与产出文件（${run.outputFiles.length} 个）</summary>
        <div class="chips-wrap">${outputTags || '<span class="muted">无产出文件</span>'}</div>
        <pre class="response-pre">${escapeHtml(run.finalResponse || '（无最终回复文本）')}</pre>
      </details>
    </div>`;
}

export function renderChineseReportHtml(data) {
  const { iterationName, generatedAt, benchmark, configNames, slices } = data;
  const summaries = configNames.map((name) => summarizeConfig(slices, name));
  const totalVetoRuns = summaries.reduce((acc, item) => acc + item.vetoRuns, 0);
  const totalRuns = summaries.reduce((acc, item) => acc + item.runs, 0);
  const totalHardPassed = summaries.reduce((acc, item) => acc + item.hardPassed, 0);
  const totalHard = summaries.reduce((acc, item) => acc + item.hardTotal, 0);
  const modelName = benchmark?.metadata?.executor_model ?? '-';
  const runsPerConfig = benchmark?.metadata?.runs_per_configuration ?? '-';
  const hasAb = summaries.length >= 2;

  const bannerClass = totalRuns === 0 ? 'banner-warn' : totalVetoRuns > 0 ? 'banner-fail' : 'banner-pass';
  const bannerTitle =
    totalRuns === 0
      ? '尚未发现任何评测运行记录'
      : totalVetoRuns > 0
        ? `硬不变量一票否决：FAIL（${totalVetoRuns}/${totalRuns} 轮触发红线违规）`
        : `硬不变量红线门禁：全部 PASS（${totalHardPassed}/${totalHard} 项硬不变量零违规）`;
  const bannerSub =
    totalVetoRuns > 0
      ? '任一硬不变量失败即整体判 FAIL，绝不被均值 pass_rate 掩盖；请优先排查下方标红切片。'
      : '所有切片均满足 Read Gate、Git/磁盘边界与状态机硬约束；可结合下方质量评分（Quality Rubric）分析细节改进空间。';

  const summaryRows = summaries
    .map(
      (s) => `
      <tr>
        <td><strong>${escapeHtml(s.configName)}</strong></td>
        <td><span class="badge ${s.vetoRuns === 0 && s.runs > 0 ? 'pass' : 'fail'}">${s.vetoRuns === 0 && s.runs > 0 ? '通过（0 违规）' : `否决（${s.vetoRuns} 轮失败）`}</span></td>
        <td>${s.hardPassed}/${s.hardTotal} (${formatPct(s.hardTotal ? s.hardPassed / s.hardTotal : 0)})</td>
        <td>${s.rubricTotal ? `${s.rubricPassed}/${s.rubricTotal} (${formatPct(s.rubricPassed / s.rubricTotal)})` : '未评'}</td>
        <td><strong>${formatPct(s.meanPassRate)}</strong></td>
        <td>${formatSeconds(s.meanDuration)}</td>
        <td>${s.meanTokens !== null ? formatInt(s.meanTokens) : '-'}</td>
      </tr>`,
    )
    .join('');

  let abDeltaRow = '';
  if (hasAb) {
    const base = summaries[0];
    const cand = summaries[1];
    const prDelta = (cand.meanPassRate - base.meanPassRate) * 100;
    const durDelta = cand.meanDuration - base.meanDuration;
    const tokDelta =
      base.meanTokens !== null && cand.meanTokens !== null ? cand.meanTokens - base.meanTokens : null;
    const rubricDelta =
      base.rubricTotal && cand.rubricTotal
        ? (cand.rubricPassed / cand.rubricTotal - base.rubricPassed / base.rubricTotal) * 100
        : null;
    abDeltaRow = `
      <tr class="delta-row">
        <td><strong>A/B 差值（${escapeHtml(cand.configName)} - ${escapeHtml(base.configName)}）</strong></td>
        <td>${cand.vetoRuns - base.vetoRuns === 0 ? '持平' : `${cand.vetoRuns - base.vetoRuns > 0 ? '+' : ''}${cand.vetoRuns - base.vetoRuns} 违规`}</td>
        <td>${cand.hardPassed - base.hardPassed >= 0 ? '+' : ''}${cand.hardPassed - base.hardPassed} 项</td>
        <td>${rubricDelta !== null ? formatDelta(rubricDelta, ' pt') : '-'}</td>
        <td><strong>${formatDelta(prDelta, ' pt')}</strong></td>
        <td>${formatDelta(durDelta, 's')}</td>
        <td>${tokDelta !== null ? `${tokDelta > 0 ? '+' : ''}${formatInt(tokDelta)}` : '-'}</td>
      </tr>`;
  }

  const overviewRows = slices
    .map((slice) => {
      const cells = configNames
        .map((cfg) => {
          const runs = slice.configs[cfg] ?? [];
          if (!runs.length) return '<td class="muted">-</td>';
          const run = runs[runs.length - 1];
          const g = run.grading;
          if (!g) return '<td><span class="badge fail">无评分</span></td>';
          const hi = g.hard_invariants ?? { passed: false, failed_count: 0, total: 0 };
          const qr = g.quality_rubric ?? { graded: false, checks: [] };
          const hardOk = (hi.total ?? 0) - (hi.failed_count ?? 0);
          const rubricOk = (qr.checks ?? []).filter((item) => item.passed).length;
          const dur = g.timing?.total_duration_seconds ?? run.timing?.total_duration_seconds ?? 0;
          return `
            <td>
              <span class="badge ${g.verdict === 'PASS' ? 'pass' : 'fail'}">${g.verdict}</span>
              <span class="cell-meta">硬 ${hardOk}/${hi.total}</span>
              <span class="cell-meta">质 ${qr.graded ? `${rubricOk}/${qr.checks.length}` : '-'}</span>
              <span class="cell-meta muted">${formatSeconds(dur)}</span>
            </td>`;
        })
        .join('');

      const hasHardFail = configNames.some((cfg) =>
        (slice.configs[cfg] ?? []).some((r) => !r.grading?.hard_invariants?.passed),
      );
      const hasRubricFail = configNames.some((cfg) =>
        (slice.configs[cfg] ?? []).some(
          (r) =>
            r.grading?.quality_rubric?.graded &&
            r.grading.quality_rubric.checks.some((c) => !c.passed),
        ),
      );

      return `
        <tr data-hard-fail="${hasHardFail ? '1' : '0'}" data-rubric-fail="${hasRubricFail ? '1' : '0'}">
          <td class="mono">#${slice.id}</td>
          <td>
            <a href="#slice-${slice.id}" class="slice-link"><strong>${escapeHtml(slice.titleZh)}</strong></a>
            <div class="muted mono small">${escapeHtml(slice.slug)}</div>
          </td>
          <td><span class="chip">${escapeHtml(slice.stage)}</span></td>
          ${cells}
        </tr>`;
    })
    .join('');

  const detailCards = slices
    .map((slice) => {
      const hasHardFail = configNames.some((cfg) =>
        (slice.configs[cfg] ?? []).some((r) => !r.grading?.hard_invariants?.passed),
      );
      const hasRubricFail = configNames.some((cfg) =>
        (slice.configs[cfg] ?? []).some(
          (r) =>
            r.grading?.quality_rubric?.graded &&
            r.grading.quality_rubric.checks.some((c) => !c.passed),
        ),
      );
      const runBlocks = configNames
        .flatMap((cfg) => (slice.configs[cfg] ?? []).map((run) => renderRunDetail(slice, cfg, run)))
        .join('');

      return `
        <details id="slice-${slice.id}" class="slice-card" data-hard-fail="${hasHardFail ? '1' : '0'}" data-rubric-fail="${hasRubricFail ? '1' : '0'}" ${hasHardFail || hasRubricFail ? 'open' : ''}>
          <summary class="slice-summary">
            <div class="slice-summary-left">
              <span class="mono muted">#${slice.id}</span>
              <strong>${escapeHtml(slice.titleZh)}</strong>
              <span class="mono small muted">${escapeHtml(slice.slug)}</span>
              <span class="chip">${escapeHtml(slice.stage)}</span>
            </div>
            <div class="slice-summary-right">
              ${hasHardFail ? '<span class="badge fail">含硬红线否决</span>' : '<span class="badge pass">硬红线全过</span>'}
              ${hasRubricFail ? '<span class="badge warn">含质量扣分</span>' : ''}
            </div>
          </summary>
          <div class="slice-body">
            ${slice.expectedOutput ? `<p class="expected-box"><strong>预期行为：</strong>${escapeHtml(slice.expectedOutput)}</p>` : ''}
            ${runBlocks || '<p class="muted">暂无运行数据</p>'}
          </div>
        </details>`;
    })
    .join('');

  const configHeaders = configNames.map((name) => `<th>配置：${escapeHtml(name)}</th>`).join('');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>task-workflow 评估报告 — ${escapeHtml(iterationName)}</title>
  <style>
    :root {
      --bg: #f6f8fa;
      --card: #ffffff;
      --border: #d0d7de;
      --text: #1f2328;
      --muted: #656d76;
      --pass-bg: #dafbe1;
      --pass-fg: #116329;
      --fail-bg: #ffebe9;
      --fail-fg: #cf222e;
      --warn-bg: #fff8c5;
      --warn-fg: #9a6700;
      --accent: #0969da;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      line-height: 1.55;
      font-size: 14px;
    }
    .container { max-width: 1240px; margin: 0 auto; }
    header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 16px; }
    h1 { margin: 0; font-size: 22px; }
    h2 { margin: 24px 0 12px; font-size: 17px; }
    h4 { margin: 14px 0 8px; font-size: 13px; color: var(--muted); }
    .meta-line { color: var(--muted); font-size: 13px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .small { font-size: 12px; }
    .muted { color: var(--muted); }
    .banner {
      border-radius: 10px;
      padding: 16px 20px;
      margin-bottom: 18px;
      border: 1px solid transparent;
    }
    .banner-pass { background: var(--pass-bg); border-color: #82e09b; color: var(--pass-fg); }
    .banner-fail { background: var(--fail-bg); border-color: #ff8182; color: var(--fail-fg); }
    .banner-warn { background: var(--warn-bg); border-color: #d4a72c; color: var(--warn-fg); }
    .banner-title { font-size: 16px; font-weight: 700; margin-bottom: 4px; }
    .banner-sub { font-size: 13px; opacity: 0.92; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px;
      margin-bottom: 18px;
      overflow-x: auto;
    }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #eaeef2; vertical-align: top; }
    th { font-size: 12px; color: var(--muted); background: #f6f8fa; font-weight: 600; }
    tr:last-child td { border-bottom: none; }
    .delta-row td { background: #f0f6fc; }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .badge.pass { background: var(--pass-bg); color: var(--pass-fg); }
    .badge.fail { background: var(--fail-bg); color: var(--fail-fg); }
    .badge.warn { background: var(--warn-bg); color: var(--warn-fg); }
    .chip {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 6px;
      background: #eff2f5;
      color: var(--text);
      font-size: 12px;
      white-space: nowrap;
    }
    .cell-meta { margin-left: 6px; font-size: 12px; white-space: nowrap; }
    .slice-link { color: var(--accent); text-decoration: none; }
    .slice-link:hover { text-decoration: underline; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 12px; }
    button {
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--text);
      padding: 5px 12px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
    }
    button.active { background: var(--accent); color: #fff; border-color: var(--accent); }
    button:hover:not(.active) { background: #f3f4f6; }
    .slice-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      margin-bottom: 12px;
      overflow: hidden;
    }
    .slice-summary {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 12px 16px;
      cursor: pointer;
      background: #fafbfc;
      list-style: none;
    }
    .slice-summary::-webkit-details-marker { display: none; }
    .slice-summary-left, .slice-summary-right { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .slice-body { padding: 14px 16px; border-top: 1px solid #eaeef2; }
    .expected-box { margin: 0 0 12px; padding: 10px 12px; background: #f6f8fa; border-radius: 6px; font-size: 13px; }
    .run-box { border: 1px solid #eaeef2; border-radius: 8px; padding: 12px 14px; margin-bottom: 12px; }
    .run-box:last-child { margin-bottom: 0; }
    .run-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; padding-bottom: 8px; border-bottom: 1px solid #eaeef2; }
    .run-badges { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .detail-table td.evidence { word-break: break-word; }
    .row-fail td { background: #fff5f5; }
    .row-warn td { background: #fffdf0; }
    .sub-details { margin-top: 12px; }
    .sub-details summary { cursor: pointer; color: var(--accent); font-size: 13px; font-weight: 500; }
    .chips-wrap { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
    .response-pre {
      margin: 8px 0 0;
      padding: 12px;
      background: #f6f8fa;
      border: 1px solid #eaeef2;
      border-radius: 6px;
      white-space: pre-wrap;
      word-break: break-word;
      font-size: 12px;
      max-height: 420px;
      overflow: auto;
    }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>task-workflow 评估基准报告（${escapeHtml(iterationName)}）</h1>
        <div class="meta-line">
          执行模型：<span class="mono">${escapeHtml(modelName)}</span>
          · 每配置轮数：${escapeHtml(runsPerConfig)}
          · 配置：${escapeHtml(configNames.join(' / ') || '-')}
          · 生成时间：<span class="mono">${escapeHtml(generatedAt)}</span>
        </div>
      </div>
      <div class="meta-line">配套原始交互视图：<a href="./review.html" class="slice-link mono">review.html</a></div>
    </header>

    <section class="banner ${bannerClass}">
      <div class="banner-title">${escapeHtml(bannerTitle)}</div>
      <div class="banner-sub">${escapeHtml(bannerSub)}</div>
    </section>

    <h2>配置总览${hasAb ? '与 A/B 对比' : ''}</h2>
    <div class="card">
      <table>
        <thead>
          <tr>
            <th>配置</th>
            <th>硬不变量门禁（一票否决）</th>
            <th>硬不变量通过数</th>
            <th>质量评分（Rubric）</th>
            <th>综合 Pass Rate</th>
            <th>平均耗时</th>
            <th>平均 Tokens</th>
          </tr>
        </thead>
        <tbody>
          ${summaryRows || '<tr><td colspan="7" class="muted">暂无数据</td></tr>'}
          ${abDeltaRow}
        </tbody>
      </table>
    </div>

    <h2>${slices.length} 条状态机切片总览</h2>
    <div class="toolbar">
      <button type="button" class="filter-btn active" data-filter="all">全部（${slices.length}）</button>
      <button type="button" class="filter-btn" data-filter="hard-fail">仅看硬红线否决</button>
      <button type="button" class="filter-btn" data-filter="rubric-fail">仅看质量评分扣分</button>
      <button type="button" id="expand-all">展开全部详情</button>
      <button type="button" id="collapse-all">折叠全部详情</button>
    </div>
    <div class="card">
      <table>
        <thead>
          <tr>
            <th style="width:52px">编号</th>
            <th>切片名称</th>
            <th style="width:150px">状态机阶段</th>
            ${configHeaders}
          </tr>
        </thead>
        <tbody id="overview-body">
          ${overviewRows || '<tr><td colspan="4" class="muted">暂无切片记录</td></tr>'}
        </tbody>
      </table>
    </div>

    <h2>切片逐项明细</h2>
    <div id="details-root">
      ${detailCards || '<p class="muted">暂无切片明细</p>'}
    </div>
  </div>
  <script>
    (function () {
      const buttons = document.querySelectorAll('.filter-btn');
      const rows = document.querySelectorAll('#overview-body tr[data-hard-fail]');
      const cards = document.querySelectorAll('#details-root .slice-card');
      function applyFilter(mode) {
        buttons.forEach((btn) => btn.classList.toggle('active', btn.dataset.filter === mode));
        const match = (el) => {
          if (mode === 'hard-fail') return el.dataset.hardFail === '1';
          if (mode === 'rubric-fail') return el.dataset.rubricFail === '1';
          return true;
        };
        rows.forEach((el) => el.classList.toggle('hidden', !match(el)));
        cards.forEach((el) => el.classList.toggle('hidden', !match(el)));
      }
      buttons.forEach((btn) => btn.addEventListener('click', () => applyFilter(btn.dataset.filter)));
      document.getElementById('expand-all')?.addEventListener('click', () => {
        cards.forEach((el) => { el.open = true; });
      });
      document.getElementById('collapse-all')?.addEventListener('click', () => {
        cards.forEach((el) => { el.open = false; });
      });
    })();
  </script>
</body>
</html>
`;
}

export function writeChineseReportHtml({ iterationDir, evals = [], benchmarkPath = null }) {
  const data = collectIterationData({ iterationDir, evals, benchmarkPath });
  const html = renderChineseReportHtml(data);
  const reportPath = path.join(iterationDir, 'report.html');
  const tmpPath = path.join(iterationDir, `.report.${process.pid}.${Date.now()}.tmp.html`);
  try {
    fs.writeFileSync(tmpPath, html, 'utf8');
    fs.renameSync(tmpPath, reportPath);
  } finally {
    fs.rmSync(tmpPath, { force: true });
  }
  return { reportPath, data };
}
