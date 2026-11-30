# Wrap-up 阶段

在**人类于本地确认通过验证汇总结果之后**，作为独立一轮步骤立即执行的会话收尾闭环 - 趁当前会话对排查弯路、关键取舍与实现上下文记忆最完整时一气呵成完成沉淀与交付。

Wrap-up 负责将经验沉淀至项目内持久化层（`.agent/memory/`、项目内 ADR、可选用户档案）、撰写/更新 `CHANGELOG.md`，随后直接衔接 **Submit**（`references/submit-phase.md`）完成代码提交、创建 Draft MR 与任务状态更新（`WIP` -> `In Review`）。

输入：`plan.md`、`journal.md`、`review.md`，以及人类的确认意见（含对候选 Lesson、ADR、Changelog 或发布方式的微调指示）。

## 进入条件

仅在以下两项同时成立时进入 Wrap-up：
1. Verify 已通过（`review.md` 结论为 `pass`，所有 `required` 工程检查为 `pass`）；**且**
2. 人类已审阅 coordinator 的汇总报告 / 本地代码并明确确认收尾。

任务尚未完成而会话中途结束时，绝不运行 Wrap-up - 应按 `references/handoff-notes.md` 写入 `## handoff notes`。

## 收尾执行清单

### 1. 实时工作区与增量复核

先跑实时状态检查（绝不沿用旧快照）：

```bash
git status --short && git diff --stat
```

对照 `review.md` 验证时的候选代码状态：
- **业务源码与测试未变动**：直接进入第 2 步。
- **人类在本地审阅期间顺手改了源码或测试**：先针对变更文件及受影响的 `required` 检查补跑一次增量 Verify（`references/verify-phase.md`），更新 `review.md` 与 `journal.md`，确认全绿后再继续。
- **Wrap-up 期间严禁顺手改业务代码**：Wrap-up 只写收尾与沉淀产物（`.agent/memory/`、用户档案、获批的项目内 ADR、`CHANGELOG.md` 及 `.agent/` 任务/看板记录）。

### 2. 通读 `journal.md` 并向项目内沉淀层分流

完整通读 `journal.md`（保留具体版本、报错现象、证伪路径与权衡细节，绝不凭模糊印象概括），将有价值的内容沉淀到**项目内**声明落点（当前阶段不写外部知识库、外部 Wiki 或飞书文档）：

| `journal.md` 中的观察记录 | 项目内沉淀落点 | 规则 |
|---|---|---|
| 可跨任务复用的避坑经验、关键权衡、排障判据 | `.agent/memory/` 案例 + `MEMORY.md` 索引 | 遵循 `references/knowledge.md`（三个月首步动作准则、与 `MEMORY.md` 查重、单次观察抑制、双向链接自检） |
| 持久性架构决策或重大设计取舍 | 项目内 ADR 目录（如 `.agent/AGENTS.md` 声明的 `docs/adr/`，或本地 `.agent/adr/`） | 仅在本次任务确有架构级决策且经人类认可（在 Verify 预览中确认或当场确认）时按项目规范落盘 |
| 与用户相关但与特定项目无关的协作偏好 | `.agent/AGENTS.md` 声明路径上的用户档案 | 遵循 `references/user-profile.md`；未声明或仍为占位符时干净跳过 |
| 仅对本次任务有效的临时背景或过程细节 | 保留在 `journal.md` | 无需外提 |
| 修改文件列表、常规代码结构、Git 历史 | 不额外写 | 代码仓本身已完整记录 |

若 `journal.md` 记录较薄（如顺畅完成的简单 `L1` 修改，无反直觉经验或架构决策），干净跳过记忆与 ADR 写入，绝不为凑数编造空洞套话，也绝不事后回填伪造 `journal.md` 过程证据。

### 3. 撰写 / 更新 `CHANGELOG.md`（适用时）

若项目维护 `CHANGELOG.md`（或 `.agent/AGENTS.md` / 人类要求记录变更日志），且本次任务包含尚未写入 `CHANGELOG.md` 的有效变更，按仓库既有格式在 `[Unreleased]`（或项目对应章节）下补充简明准确的变更记录。

### 4. 紧接执行 Submit 完成交付（`references/submit-phase.md`）

在 Lesson、ADR 与 `CHANGELOG.md` 落盘就绪后，在同一轮收尾中继续执行 **Submit**：
1. 将已验证的源码改动连同 `CHANGELOG.md`、纳入版本控制的项目内 ADR（以及按项目策略纳入 Git 跟踪的 `.agent/memory/`）一并干净提交到任务分支；
2. 推送任务分支并创建 **Draft MR**（除非人类指定仅本地 commit）；
3. 将任务状态从 `WIP` / `In Progress` 同步更新为 **`In Review`**（覆盖本地 `.agent/kanban.md` 与外部项目/任务数据源；若人类确认无需 MR 直接本地结项，则直接执行下方归档移入 `Completed`）。

---

## 评审合入后的目录归档（Post-Review Archive）

当任务已提 Draft MR 处于 `In Review` 期间，`.agent/tasks/{task}/` 暂留在原位（`journal.md` 的 `## Status` 记为 `In Review` 并附 MR 链接），以便后续收到 MR 评审意见时可直接无缝续做，无需来回搬移目录。

在以下任一时机执行轻量目录归档 —— **无 MR 的本地结项任务当场归档**、**人类告知 MR 已合并时归档**，或**后续新任务在 Prepare 对齐主干时检测到该任务提交已合入主干时顺手归档**：

1. 将任务目录移入归档区：

   ```bash
   mv ".agent/tasks/{task}" ".agent/tasks/completed/{task}"
   ```

2. 检查 `.agent/` 下是否残留指向旧路径的引用：

   ```bash
   rg -n "tasks/{task}" --type md .agent/ | rg -v "tasks/completed/"
   ```

3. 更新 `.agent/kanban.md` 与 `.agent/tasks/completed/index.md`：
   - 从 `In Review`（或 `WIP`）移除该条目；
   - 在 `## Completed` 顶部插入 `- [x] {task-id} {title} — {yyyy-MM-dd}`，并将该段裁剪保留最近 5 条；
   - 向 `.agent/tasks/completed/index.md` 追加 `- [x] {task-id} {title} — {yyyy-MM-dd} — \`completed/{task}/\``；
   - 若外部任务系统仍为 `In Review` 且人类授权结单，同步流转为完成态。
