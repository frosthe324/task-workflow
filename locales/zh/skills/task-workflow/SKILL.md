---
name: task-workflow
description: 端到端编排一个受跟踪的编码任务 - 计划、执行、验证、提交、收尾 - 将各阶段委派给隔离的上下文。当开始或继续一个位于 `.agent/tasks/` 下的任务、当用户说"开始任务 <id>"、"做 <jira-id>"、"接手 <task>"，或要求继续一个受跟踪任务时使用。
---

# 任务工作流

受跟踪工作的单一入口。**coordinator**（协调者）- 即主 agent - 端到端拥有任务：运行各阶段、把工作委派给隔离的上下文、保持任务目录最新，并且是唯一与人类交互的接口。

要交付物，不要空谈：每个阶段都在磁盘上留下一个产物。

## 文风

内部描述性文本 - `plan.md`、`journal.md`、`review.md`、handoff notes 与记忆文件 - 在宿主提供 `caveman` skill 时优先使用它：读该 skill，再按其默认档位书写。这是针对这些持久化记录的显式选择，因为 `caveman` 默认要求持久化文本使用正常文风。

- 没有 `caveman`：用项目语言与项目默认文风书写。不要因此卡住、请人类安装或自行安装。
- 人类显式的文风要求优先。
- 清晰重于简短：否定、约束、理由、确切命令与结果、证据、待办项一律完整保留。
- 范围是这些任务记录与项目记忆。代码与代码注释、commit 消息、对外 merge-request 文本沿用各自的惯例。该选择按仓库生效，绝不是机器级或全局 agent 设置。
- 委派时一并传递：写进加载给 explorer、implementer、reviewer 的 brief。它只影响描述性文本 - 角色契约、权限与写权限仍以 `references/roles.md` 为准。

## 任务布局

    .agent/tasks/{jira-id title}/     # 无 Jira 时为 {yyyy-MM-dd title}
    ├── plan.md      # 计划、验收标准（实时阶段与证据由 journal 承载）
    ├── journal.md   # coordinator 的实时记录（见「Journal 分段」）
    └── review.md    # 验证阶段的结论

    .agent/tasks/completed/           # 归档
    .agent/kanban.md                  # 看板
    .agent/memory/MEMORY.md           # 项目判据（见 knowledge.md）

## 入口

先读项目的 `.agent/AGENTS.md`：它声明用户档案位置、默认策略的偏离（见「项目覆盖」），并可选地声明项目的任务来源与默认基线。相对路径从仓库根解析；`~` 按宿主的家目录约定展开。

**Prepare** 是新任务的入口契约，其顺序由 `references/prepare-phase.md` 拥有：先只读的 intake 与核验过的基线，其后才是看板与记录的写入。开始新任务前先读它。

任务默认由人类创建。coordinator 只在人类显式授权时添加看板条目，并在任务记录存在后把该授权记入 journal 的 `## Decisions`。没有这项授权，先问人类。

继续一个已有目录的任务：

1. 先取一份新鲜的本地快照，而不是会话开始时的快照：
   `git status --short && git log --oneline -5`（非 Git：记录 VCS 状态）。续做不做 intake、不做基线 fetch，也不做签出、切换或 stash。
2. 读其 `journal.md` 的 `## Status` 与 `## handoff notes`。`## Status` 始终是权威。
3. 任务目录里已有的遗留 `handoff.md` 才读。它是上下文，不是标准产物：绝不创建，也不与 journal 并行维护。其中过期或冲突的内容对照实时基线与 journal 校正 - 它绝不悄悄覆盖 `## Status`。
4. 从 `## Status` 指明的阶段重新进入状态机。

## 状态机

    Plan -> [preflight] -> Execute -> Verify -> Submit -> (In Review) -> Wrap-up

各阶段**可重入**；没有硬编码的回边。需要返工时，coordinator 选择**最早**需要修订的阶段 - 代码错则回到 Execute，验收标准错则回到 Plan。每次重入都是一轮新的，追加到 journal 的 `## Log`。

澄清只有一套策略，无论发生在何处：首次**澄清**、引入新歧义的反馈轮，以及 Execute 或 Verify 之后回到 Plan，都遵循 `references/plan-phase.md`。只重开受影响的分支，保留仍然成立的已定答案，清晰的纯代码修复直接回到 Execute。

- **Prepare** - 新任务的入口契约：只读的 intake 与核验过的基线，其后才是看板与记录的写入。不是持久化的阶段。细节：`references/prepare-phase.md`。
- **Plan** - 与人类澄清、独立于工作量规模选定风险路线（direct / standard / elevated）、按需 explore、在 elevated 路线批判 spec、起草计划、与人类迭代、定稿。不碰任何项目代码。细节：`references/plan-phase.md`。
- **Preflight** - 进入 Execute 的闸（见下）。
- **Execute** - 实现定稿的计划。细节：`references/execute-phase.md`。
- **Verify** - 两条分别记录的轨道：项目与计划点名的工程检查，以及逐条验收步骤的独立评审。细节：`references/verify-phase.md`。
- **Submit** - commit，随后要么仅本地搁置，要么已授权的 push 与 draft merge request。细节：`references/submit-phase.md`。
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

若宿主或项目无法隔离、或不允许隔离，那是已文档化的回退，不是静默替换：coordinator 自己完成该角色的工作，遵守 `references/roles.md` 定义的同输出契约与写权限，在 journal 中记为降级；若是评审，报为**没有独立 reviewer**。不得把这类工作描述为新鲜或独立的，未能执行的检查标 `untested`。任务记录仍归 coordinator - 该回退是 coordinator 的职能，不会给 implementer 任何写 `.agent/` 的权限。

## 角色

三个可委派角色，定义在 `references/roles.md`：

| 角色 | 用途 | 写权限 |
|---|---|---|
| explorer | 收集可用于计划的上下文 | 无（只读） |
| implementer | 实现计划 | 项目代码 |
| reviewer | 独立验证 | 无（只读） |

coordinator 是主 agent，没有 brief。要担任某角色，把其 brief 连同任务细节装载进一个隔离上下文；委派的机制本身由宿主 agent 负责，不属本 skill。

Verify 的两条轨道都不需要第四个角色：工程检查是通过任何被允许的宿主能力运行的命令，elevated 路线的 spec 批判是对 explorer brief 的范围化使用。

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
| `references/prepare-phase.md` | 准备新任务：intake 与基线 |
| `references/plan-phase.md` | 进入 Plan |
| `references/execute-phase.md` | 进入 Execute |
| `references/verify-phase.md` | 进入 Verify |
| `references/submit-phase.md` | 进入 Submit |
| `references/wrap-up.md` | 进入 Wrap-up |
| `references/roles.md` | 即将担任 explorer / implementer / reviewer 角色 |
| `references/knowledge.md` | 写入或检索项目记忆（收尾时，或一次记忆查询） |
| `references/user-profile.md` | 更新用户档案（路径在 `.agent/AGENTS.md` 中声明） |
| `references/handoff-notes.md` | 会话在任务未完成时结束 |

## 项目覆盖

用户档案路径是 `.agent/AGENTS.md` 中的一般声明，不是覆盖项：只写一次（模板写在「开始前先读」里）。已交由项目决定的事项，如记忆的存储与跟踪方式，仍由项目决定。

其他受支持的默认值变更写在确切标题 `## Overrides of task-workflow` 下；项目模板里没有生效的覆盖（其中的注释示例不生效）。

- 项目记忆的准入门槛（`references/knowledge.md`）- 绝不是 `references/user-profile.md` 中的用户档案准入规则；
- 委派偏好：是否允许使用 subagent，以及改动文件数阈值；
- 更严格的任务入口默认值 - 绝不是更宽松的。

仅此而已。这不是"任何引用都可覆盖"的通行规则。以下不受影响：人类显式授权、阶段与轮次语义、preflight 闸、`references/roles.md` 的角色输出与写权限契约、诚实的降级与 `untested` 标注，以及宿主自身的权限模型。规则保持与宿主无关 - 覆盖声明的是项目事实，不是某个宿主的优先级机制、插件或 agent 框架。

与受保护规则冲突的覆盖属于未决冲突：问人类。绝不静默绕过。

## 会话结束

若会话在任务未完成时结束，在停止前按 `references/handoff-notes.md` 写入 `## handoff notes`。
