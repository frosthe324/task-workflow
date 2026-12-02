# Wrap-up 阶段

**在人类于本地确认已验证的实现之后立即执行**的会话收尾独立步骤 - 趁任务上下文、排查弯路与架构取舍仍然新鲜。

Wrap-up 提炼项目内知识（`.agent/memory/`、项目内 ADR、可选用户档案），准备 `CHANGELOG.md`，并直接衔接 **Submit**（`references/submit-phase.md`）。

输入：`plan.md`、`journal.md`、`review.md`，以及人类的确认意见（含对候选经验、ADR、Changelog 或交付方式的任何调整）。

## 进入条件

仅在以下两项同时成立时进入 Wrap-up：
1. Verify 已通过（`review.md` 结论为 `pass`，所有 `required` 检查为 `pass`），**且**
2. 人类已审阅 coordinator 的汇总报告 / 本地工作区并确认收尾。

任务尚未完成而会话中途结束时，绝不运行 Wrap-up - 改为写入 `## handoff notes`（`references/handoff-notes.md`）。

## 收尾执行清单

### 1. 实时工作区与增量复核

跑一次实时检查（绝不沿用旧快照）：

```bash
git status --short && git diff --stat
```

把工作区与 `review.md` 中验证时的候选修订做对照：
- **源码与测试文件未变动**：进入第 2 步。
- **人类在本地审阅期间改了源码或测试**：先针对被修改的文件及受影响的 `required` 检查补跑一次增量 Verify（`references/verify-phase.md`），更新 `review.md` 与 `journal.md`，确认仍然全绿后再继续。
- **Wrap-up 期间本身**：**不要**修改生产代码或测试代码。Wrap-up 只写收尾产物（`.agent/memory/`、用户档案、获批的项目内 ADR、`CHANGELOG.md`、`.agent/` 任务/看板记录）。

### 2. 通读 `journal.md` 并分诊知识（项目内落点）

完整通读 `journal.md`，确保具体版本、报错现象、被证伪的假设与取舍被准确保留。把每条候选内容分诊到**项目内**落点（**不要**写入外部 wiki、Confluence 或外部知识库）：

| `journal.md` 中的观察记录 | 目标落点 | 规则 |
|---|---|---|
| 可跨任务复用的避坑经验、关键权衡、排障判据 | `.agent/memory/` 案例 + `MEMORY.md` 索引 | 遵循 `references/knowledge.md`：三个月首步动作检验、与 `MEMORY.md` 查重、单次观察抑制、双向链接自检 |
| 持久性架构决策或设计取舍 | 项目内 ADR（如 `.agent/AGENTS.md` 声明的 `docs/adr/`，本地跟踪时可用 `.agent/adr/`） | 仅在确实发生架构级决策、且人类已认可该候选（Verify 预览中或此处）时写入 |
| 与用户相关但与项目无关的偏好 | `.agent/AGENTS.md` 声明路径上的用户档案 | 遵循 `references/user-profile.md`；未声明或仍为占位符时干净跳过 |
| 仅对本次任务有效的临时背景或弯路 | 保留在 `journal.md` | 不外提 |
| 文件清单、常规代码结构、Git 历史 | 不写 | 仓库本身已记录 |

若 `journal.md` 记录较薄（如一次简单的 `L1` 修复），干净跳过记忆与 ADR 写入，绝不编造空洞套话。绝不事后回填伪造证据到 `journal.md`。

**经验 vs. 负担准入自检。** 在把任何候选经验写入 `.agent/memory/` 或写入任何项目内 ADR 之前，先自问：*"如果这一条进入知识库，它真的是经验，还是负担？"* 把每条候选归入三档之一：

1. **Clear keep**（明确保留）- 明确会改变三个月后的第一步动作，或记录了真正持久的架构决策 -> 写。
2. **Clear drop**（明确丢弃）- 一次性任务细节、代码/git 已完整记录，或放之四海皆准的空话 -> 静默丢弃，不打扰人。
3. **Borderline - human call**（边界不确定）- 确实拿不准价值是否压得住维护成本 -> 在 Verify 的 Wrap-up 预览中以 **"Borderline - human call"** 条目附 1 行利弊理由呈现，交由人类在同一轮本地确认中拍板（零额外打断）。若这类候选仅在此处才浮现，就在本轮收尾中一次性询问人类。

### 3. 撰写 / 更新 `CHANGELOG.md`（适用时）

若项目维护 `CHANGELOG.md`（或 `.agent/AGENTS.md` / 人类要求），且本次任务带来尚未记录的显著变更，按仓库既有 changelog 风格，在 `[Unreleased]`（或项目对应章节/格式）下补充简明条目。

### 4. 紧接移交 Submit（`references/submit-phase.md`）

经验、ADR 与 `CHANGELOG.md` 落盘就绪后，在同一轮收尾中执行 **Submit**：提交已验证的改动与这些收尾文档、推送分支、创建 **Draft MR**（除非人类要求仅本地提交），并把任务状态流转为 **`In Review`**。其提交前闸门与 Track A / Track B 规则按该处原文执行。

---

## 评审合入后的归档（已合并，或直接结项时）

当 Draft MR 处于 `In Review` 期间，把 `.agent/tasks/{task}/` 留在原位（`journal.md` 的 `## Status` 记为 `In Review` 并记录 MR 链接），以便后续评审修订无需反归档即可无缝续做。

在**不存在 MR 评审周期**（人类要求本地直接结项）、**人类告知 MR 已合并**，或**后续任务 Prepare 时被动检测到该任务提交/分支已合入主干**（`git merge-base --is-ancestor <commit> origin/<base-branch>` 成功 - 只读的不可信检查，绝不作为强制结论）时，**立即**执行这一轻量归档步骤：

1. 将任务目录移入归档区：

   ```bash
   mv ".agent/tasks/{task}" ".agent/tasks/completed/{task}"
   ```

2. 检查是否残留指向旧路径的引用：

   ```bash
   rg -n "tasks/{task}" --type md .agent/ | rg -v "tasks/completed/"
   ```

3. 更新 `.agent/kanban.md` 与 `.agent/tasks/completed/index.md`：
   - 从 `In Review`（或 `WIP`）移除该条目。
   - 在 `## Completed` 顶部插入 `- [x] {task-id} {title} — {yyyy-MM-dd}`，并将该段裁剪保留最近 5 条。
   - 向 `.agent/tasks/completed/index.md` 追加 `- [x] {task-id} {title} — {yyyy-MM-dd} — \`completed/{task}/\``。
   - 若外部任务系统仍显示 `In Review` 且人类已授权合入后结单，则流转为该系统对应的完成/关闭状态。
