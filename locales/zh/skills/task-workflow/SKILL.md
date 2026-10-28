---
name: task-workflow
description: 端到端编排一个受跟踪的编码任务 - 计划、执行、验证、提交、收尾 - 将各阶段委派给隔离的上下文。当开始或继续一个位于 `.agent/tasks/` 下的任务、当用户说"开始任务 <id>"、"做 <jira-id>"、"接手 <task>"，或要求继续一个受跟踪任务时使用。
---

# 任务工作流

受跟踪工作的单一入口。**coordinator**（协调者）- 即主 agent - 端到端拥有任务：运行各阶段、把工作委派给隔离的上下文、保持任务目录最新，并且是唯一与人类交互的接口。

要交付物，不要空谈：每个阶段都在磁盘上留下一个产物。

## 任务布局

    .agent/tasks/{jira-id title}/     # 无 Jira 时为 {yyyy-MM-dd title}
    ├── plan.md      # 计划、验收标准（实时阶段与证据由 journal 承载）
    ├── journal.md   # coordinator 的实时记录（见「Journal 分段」）
    └── review.md    # 验证阶段的结论

    .agent/tasks/completed/           # 归档
    .agent/kanban.md                  # 看板
    .agent/memory/MEMORY.md           # 项目判据（见 knowledge.md）

## 入口

任务由人类在看板上创建。coordinator 绝不自行发明任务。

1. 读 `.agent/kanban.md`，取选定的任务，Backlog -> WIP。
   若任务不在看板上，请人类补一条 - 不要自己加。
2. 读 `~/.agents/user-profile.md` 和 `.agent/memory/MEMORY.md`。
3. 创建 `.agent/tasks/{task}/`，把 `assets/plan.md` 和 `assets/journal.md` 复制进去。
4. 从 **Plan** 阶段进入状态机。

继续一个已有目录的任务：读其 `journal.md` 的 `## Status` 段，从它指明的阶段重新进入。

## 状态机

    Plan -> [preflight] -> Execute -> Verify -> Submit -> (In Review) -> Wrap-up

各阶段**可重入**；没有硬编码的回边。需要返工时，coordinator 选择**最早**需要修订的阶段 - 代码错则回到 Execute，验收标准错则回到 Plan。每次重入都是一轮新的，追加到 journal 的 `## Log`。

- **Plan** - 与人类澄清、决定是否 explore、按需 explore、起草计划、与人类迭代、定稿。不碰任何项目代码。细节：`references/plan-phase.md`。
- **Preflight** - 进入 Execute 的闸（见下）。
- **Execute** - 实现定稿的计划。细节：`references/execute-phase.md`。
- **Verify** - 对照计划的验收步骤做独立评审。细节：`references/verify-phase.md`。
- **Submit** - commit、push、开 merge request。细节：`references/submit-phase.md`。
- **In Review** - 异步；人类评审 merge request。由看板的 `In Review` 列跟踪。不是 agent 阶段。
- **Wrap-up** - 提炼并归档。细节：`references/wrap-up.md`。

### Preflight（进入 Execute 的闸）

以下全部成立前，不要开始实现：

1. **存在 VCS** - 工作目录是仓库吗？不是则跳过 2-3，并在继续前与人类确认。
2. **工作区干净** - 没有无关的未提交改动。脏则先解决（stash、搁置或中止）；绝不在脏工作区上切换分支。
3. **分支就位** - 当前分支是本任务应使用的分支。不是则签出。
4. **计划已定稿** - `plan.md` 标记为 `Status: final`。不是则回到 Plan。

## 委派与隔离

**委派**：当预测改动文件数超过 **N**（默认 3），或工作需要读大量文件，或会淹没 coordinator 的上下文时。小任务可完全由 coordinator 完成。

**隔离到新上下文**：当

- 需要**独立性** - reviewer 绝不能共享 implementer 的推理；
- **上下文卫生** - 在大型代码库上 explore，或大 diff；
- 工作**可并行**且互不依赖。

当 coordinator 自行承担所有角色时，自审的 verify 必须在 journal 中标注为**降级**（没有独立 reviewer）。

## 角色

三个可委派角色，定义在 `references/roles.md`：

| 角色 | 用途 | 写权限 |
|---|---|---|
| explorer | 收集可用于计划的上下文 | 无（只读） |
| implementer | 实现计划 | 项目代码 |
| reviewer | 独立验证 | 无（只读） |

coordinator 是主 agent，没有 brief。要担任某角色，把其 brief 连同任务细节装载进一个隔离上下文；委派的机制本身由宿主 agent 负责，不属本 skill。

## Journal 分段

`journal.md` 是 coordinator 的实时记录，也是续做锚点：

- `## Status` - 当前阶段 + 轮次。任务所处位置的单一事实源。
- `## Decisions` - 决策与未决权衡，按时间。
- `## Findings` - explore 产出。
- `## Pending verification / decisions` - 未决项。永远不要丢失这个列表。
- `## Log` - 只追加，每轮一块。
- `## handoff notes` - 会话在任务未完成时结束前写入（`references/handoff-notes.md`）。

所有 explore 发现、测试证据、merge-request 链接都落在这里 - 工作流不新增其他旁路文件。

## 产物与引用

模板在 `assets/`；复制进任务目录，不要原地编辑：

    assets/AGENTS.md   assets/kanban.md   assets/plan.md   assets/journal.md
    assets/review.md   assets/MEMORY.md   assets/completed-index.md

引用在 `references/`，只在情境需要时读取：

| 读这个 | 何时 |
|---|---|
| `references/plan-phase.md` | 进入 Plan |
| `references/execute-phase.md` | 进入 Execute |
| `references/verify-phase.md` | 进入 Verify |
| `references/submit-phase.md` | 进入 Submit |
| `references/wrap-up.md` | 进入 Wrap-up |
| `references/roles.md` | 即将担任 explorer / implementer / reviewer 角色 |
| `references/knowledge.md` | 写入或检索项目记忆（收尾时，或一次记忆查询） |
| `references/user-profile.md` | 更新全局用户画像 |
| `references/handoff-notes.md` | 会话在任务未完成时结束 |

## 会话结束

若会话在任务未完成时结束，在停止前按 `references/handoff-notes.md` 写入 `## handoff notes`。
