# Submit 阶段

提交已验证的改动与收尾产物，发布 **Draft Merge Request**（或按人类要求仅保留本地），并把任务状态流转为 **`In Review`**。Submit 作为人类确认后 **Wrap-up** 步骤（`references/wrap-up.md`）的交付半场运行，由人类的本地确认与收尾批准一并覆盖。

## 提交前闸门

在暂存或提交前，确认以下四条不变量：

1. **验证依然成立** - 没有任何生产或测试文件偏离 Verify 通过时的状态（或偏离 Wrap-up 开始时增量 Verify 的状态）。自 `review.md` 以来只应新增 Wrap-up 收尾文件（`CHANGELOG.md`、获批的项目内 ADR，以及适用时纳入 git 跟踪的 `.agent/memory/`）。
2. **无阻塞缺口** - `review.md` 为 `Verdict: pass`，全部 `required` 工程检查通过，`## Pending verification / decisions` 中没有未解决的阻塞项。
3. **分支正确** - 当前分支就是任务分支（不是 `master`/`main`，除非人类显式要求直接提交主干）。
4. **暂存范围干净** - 只暂存本任务的文件：已验证的源码与测试改动；Wrap-up 产生的 `CHANGELOG.md` 与获批的项目内 ADR；`.agent/` 文件*仅*按 `.agent/AGENTS.md` / `.gitignore` 中的仓库跟踪策略处理（绝不 `git add -f` 被忽略的 `.agent/` 过程文件，绝不把无关的未跟踪文件扫进提交）。

## 在任务分支提交

若存在未提交的任务改动，创建一个干净的提交（或按仓库约定，如 Conventional Commits，做结构化提交）。核验生成的 `HEAD` SHA 与 `git diff <base>..HEAD` 符合预期范围，并把提交 SHA 与基线 ref 记入 `journal.md`。

随后按 **Track B**（人类批准完整收尾/MR 交付时的默认路径）或 **Track A**（仅本地提交）执行。

---

## Track B — 默认：推送、Draft MR，状态 -> `In Review`

1. **确认分支范围。** 核验 `HEAD` 在已对齐的基线提交之上只包含获批的任务提交。若存在意外提交，停下并在推送前与人类确认。
2. **推送任务分支**到目标远端（`git push -u <remote> <task-branch>`）。
3. **创建 Draft Merge Request / Pull Request**，目标为基线分支（宿主 PR/MR 工具、`glab mr create --draft`、`gh pr create --draft` 或等价方式）：
   - **默认一律 Draft**，除非人类显式要求现成 MR。绝不自行把 MR 置为 ready、批准或合并。若宿主/客户端不支持 draft MR，创建非 draft MR 前先询问人类。
   - **概述正文**：目标、复杂度（`L1`–`L4`）、改动摘要、验证证据（工程检查 + 验收结果），以及来源单据与新增 ADR 的链接/ID。
4. **先写 `journal.md`。** 把 `## Status` 置为 `Phase: In Review`，记录 Draft MR URL 与已发布提交 SHA（后续收到 MR 评审意见时这就是续做锚点）。
5. **流转任务状态（`In Progress` / `WIP` -> `In Review`）：**
   - **本地看板（`.agent/kanban.md`）**：把条目从 `WIP` 移入 `In Review` 并附 Draft MR 链接（`- [ ] {task-id} {title} — MR: {url}`）。
   - **外部项目/任务源**：当任务源自外部跟踪系统、且宿主工具能读取并流转其工作流状态时，先查该系统实际可用的流转（绝不猜状态名），再移入其评审状态。若没有写工具或权限，汇报 Draft MR 链接并提醒人类手动切换外部单据状态。

---

## Track A — 仅本地提交（不推送 / 不建 MR）

当人类显式要求改动只留在本地（如 `"只在本地提交"`，或仓库本身没有远端 MR 流程）：

- 本地提交后即止步：不 `git push`、不建 MR、不流转外部跟踪系统。
- **本地暂存（等待后续推送）**：在 `.agent/kanban.md` 中把任务留在 `WIP`，并在 `journal.md` 记录 `(local commit <sha>, push held)`。日后发布时若 `HEAD` 未变，只需推送 + Draft MR + 状态流转（无需重新提交）。
- **本地直接结项（无 MR 流程）**：若人类确认任务已在本地完成、不需要 MR 环节，则执行 `references/wrap-up.md` 的 **Post-Review Archive**（`mv` 到 `completed/`，看板条目移入 `Completed`）。

---

## 提交后的可选 CI 与 MR 评审跟进

- **CI 观察**：推送后如实检查所推 SHA 的流水线状态（`pending` 就是 `pending`，绝不提前宣称全绿）。为任何检查设定时限，而不是无限阻塞。
- **后续 MR 评审反馈**：续做一个 `In Review` 任务时，按评审意见回到最早需要修订的阶段（改代码进 `Implement`，改需求/验收标准进 `Plan`），走完增量 `Verify` -> 人类本地确认 -> 增量 `Wrap-up`（仅在受影响时更新 memory/ADR/CHANGELOG）-> `Submit` 推送更新 Draft MR。
