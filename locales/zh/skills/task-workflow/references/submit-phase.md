# Submit 阶段

提交已验证的源码与收尾产物，创建 **Draft Merge Request**（或按要求仅保留本地提交），并将任务状态同步更新为 **`In Review`**。

Submit 作为人类本地确认后 **Wrap-up** 收尾流程（`references/wrap-up.md`）的交付半场紧接运行，由人类的收尾确认一并授权。

## 提交前核验闸门

在暂存（stage）与提交前逐项确认：

1. **验证依然有效** - 业务源码与测试文件相对 Verify 通过时（或 Wrap-up 第 1 步增量复核后）无未验改动；自 `review.md` 以来仅新增 Wrap-up 收尾文档（`CHANGELOG.md`、获批的项目内 ADR、以及纳入版本跟踪的 `.agent/memory/`）。
2. **无阻塞缺口** - `review.md` 结论为 `pass`，所有 `required` 工程检查已通过，`## Pending verification / decisions` 中无未决阻塞项。
3. **分支正确** - 当前位于独立任务分支（除非人类显式要求直接提交主干，否则绝不直接提交到 `master`/`main`）。
4. **暂存边界干净** - 只暂存本任务应交付的文件：
   - 已验证的源码与测试改动；
   - Wrap-up 更新的 `CHANGELOG.md` 与项目内 ADR；
   - `.agent/` 下的文件严格遵循项目 `.agent/AGENTS.md` 与 `.gitignore` 的跟踪策略（绝不强行 `git add -f` 被忽略的本地过程文件，也绝不顺手把工作区无关未跟踪文件打进 commit）。

## 在任务分支提交代码

若仍有未提交的任务改动，按仓库 commit 规范（如 Conventional Commits）在任务分支生成干净的提交。核验生成的 `HEAD` SHA 及 `git diff <base>..HEAD` 范围完全符合预期，将提交 SHA 与基线 ref 记入 `journal.md`。

随后按人类确认的交付方式走 **轨道 B（默认：推送 + Draft MR + 状态改 `In Review`）** 或 **轨道 A（仅本地 commit）**。

---

## 轨道 B — 默认交付：推送分支、创建 Draft MR、状态流转为 `In Review`

1. **确认分支提交范围。** 确认当前分支在对齐基线之上仅包含本次获批的任务提交；若混入意外提交，停下与人类确认后再推送。
2. **推送任务分支**至目标远端（`git push -u <remote> <task-branch>`）。
3. **创建 Draft Merge Request / Pull Request**（指向基线主干分支，使用宿主 PR/MR 工具、`glab mr create --draft`、`gh pr create --draft` 或等价客户端）：
   - **默认一律创建为 Draft**（除非人类明确要求直接创建正式 MR）。Agent 绝不自行将 MR 置为 Ready、自批或合并。若宿主/客户端不支持 Draft 模式，创建前先停下询问人类。
   - **MR 描述正文（Overview）**：包含任务目标、复杂度等级（`L1`–`L4`）、核心改动摘要、验证证据（工程检查 + 验收步骤结论），以及关联任务单号与本次新增的 ADR 路径。
4. **先写 `journal.md`。** 将 `## Status` 更新为 `Phase: In Review`，写入 Draft MR 链接与已推送 commit SHA（作为后续处理 MR 评论时的续做锚点）。
5. **同步修改任务状态（`In Progress` / `WIP` -> `In Review`）：**
   - **本地看板（`.agent/kanban.md`）**：将条目从 `WIP` 移入 `In Review` 并附上 Draft MR 链接（`- [ ] {task-id} {title} — MR: {url}`）。
   - **外部项目/任务数据源**（Jira、飞书、Linear、GitHub/GitLab Issues 等）：若任务来自外部数据源且宿主工具具备状态流转能力，先查询该单据实际支持的目标状态，将其从进行中状态（如 `In Progress`）流转为评审态（如 `In Review`），绝不盲猜状态名；若当前仅具只读权限或无对应写工具，向人类汇报 Draft MR 链接并提示手动切换单据状态。

---

## 轨道 A — 仅本地提交（不 push / 不建 MR）

当人类明确要求仅保留在本地（如"先只本地 commit 不推远端"，或纯本地无远端 MR 流程的仓库）：

- 完成上方本地 commit 后即止步：不执行 `git push`、不创建 MR、不修改外部任务系统状态。
- **本地暂存待发（后续再推）**：在 `.agent/kanban.md` 保持 `WIP`，在 `journal.md` 记录 `(local commit <sha>, push held)`；日后人类要求推送且 `HEAD` 未变时，直接从轨道 B 第 1 步继续，无需重复 commit。
- **纯本地直接结项（无 MR 流程）**：若人类确认无需 MR 且任务已彻底完成，直接执行 `references/wrap-up.md` 的「评审合入后的目录归档」（移入 `completed/` 并更新看板至 `Completed`）。

---

## 提交后的可选 CI 观察与评审跟进

- **CI 状态观察**：推送后如需查看流水线，针对已知 commit 如实报告状态（`pending` 就是 `pending`，绝不提前宣称全绿），并设定合理等待时限，不无限阻塞会话。
- **后续响应 MR 评审修改**：续做处于 `In Review` 的任务时，按评审意见选择最早需修订的阶段（改代码进 `Execute`，改验收标准进 `Plan`），走完增量 `Verify` -> 人类本地确认 -> 增量 `Wrap-up`（仅在结论或变更说明受影响时同步更新记忆/ADR/CHANGELOG）-> `Submit` 推送更新原 Draft MR。
