# 任务简报：{task-id} {任务标题}

<!-- 仅在 Verify 结束后的「人类确认」轮次于终端直接输出（进入 Wrap-up & Submit 之前）。
     不要把本文件写入 `.agent/tasks/{task}/`；全部事实取自 `plan.md`、`journal.md`、
     `review.md` 与实时 `git` 状态，绝不猜测或编造未知字段。 -->

## 任务摘要

| 项目 | 内容 |
|---|---|
| 任务 | `{task-id}` — {任务标题}（{来源链接/单号或本地 kanban}） |
| 所在项目 | `{仓库 / 项目名}` |
| 签出分支 | `{task-branch}`（基线：`{base-branch}` @ `{short-sha}`） |
| 复杂度等级 | `{L1 | L2 | L3}`（{若升降级注明如 `L4 -> L3`；一句话依据}） |

## 团队派发（Role / Subagent）

<!-- 从 `journal.md` `## Log` 汇总。`模型` 仅在显式指定或宿主明确回传时填写，
     否则写 `host-default` / `unknown`，严禁猜测。 -->
| 角色 | 人次 | 模型 | 备注 |
|---|---|---|---|
| coordinator | 1 | {已知模型或 host-default} | 主 agent |
| explorer | {次数} | {已知模型或 host-default} | {如代码探索 / L3 风险批判，无则 -} |
| implementer | {次数} | {已知模型或 host-default} | {如分波次 / 回退时标 degraded，无则 -} |
| reviewer | {次数} | {已知模型或 host-default} | {单路三视角 / 3 路并行 / 3 路串行 / degraded} |

## 改动要点

- {按模块 / T1..Tn 的简明要点}
- 改动规模：`{N files changed, +X / -Y}`

## 验证结论

- 验收步骤：`{pass}/{total}`（`review.md` Verdict：`pass`）
- 工程检查：{各通道 pass / not configured / advisory 摘要}
- 多视角评审：{无遗留问题 / 已闭环修复摘要}
- 本地复核建议：{人类本地快速验证方式}

## 架构与关键决策

<!-- 提炼自 `journal.md` `## Decisions`。常规小改无架构决策写「无」。 -->
- {决策} — {理由}（{拟建 ADR：是/否}）

## 重入（返工）记录

- 次数：`{0 | N}`
<!-- 次数 > 0 时按 `journal.md` `## Log` 逐条列出；为 0 时省略列表。 -->
- 第 {k} 轮 -> {Plan | Implement}：{简明原因}

## 拟执行 Wrap-up & Submit 预览

- `.agent/memory/` 经验沉淀：{Clear keep 列表，或「无」}
- 项目内 ADR：{路径 / 标题，或「无」}
- Borderline - human call：{待拍板项 + 1 行利弊理由，或「无」}
- `CHANGELOG.md`：{拟更新摘要，或「不适用」}
- Submit 动作：提交至 `{task-branch}` -> {推送并创建指向 `{base-branch}` 的 Draft MR | 仅本地提交}，状态 `WIP -> In Review`

> 请确认是否进入 **Wrap-up & Submit**，或指出需要调整的地方。
