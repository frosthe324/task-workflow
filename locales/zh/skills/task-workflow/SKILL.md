---
name: task-workflow
description: 端到端编排一个受跟踪的编码任务 - 准备、计划、执行、验证、收尾与提交 - 按任务复杂度将各阶段委派给隔离上下文。当开始或继续一个位于 `.agent/tasks/` 下的任务、当用户说"开始做 <task> 任务"、"开始任务 <id>"、"做 <jira-id>"、"接手 <task>"，或要求继续/收尾一个受跟踪任务时使用。
---

# 任务工作流

受跟踪工作的单一入口。**coordinator**（协调者）- 即主 agent - 端到端拥有任务：运行各阶段、评估复杂度、把工作委派给隔离上下文、保持任务目录最新，并且是唯一与人类交互的接口。

要交付物，不要空谈：每个阶段都在磁盘上留下产物。

## 文风

内部描述性文本 - `plan.md`、`journal.md`、`review.md`、handoff notes 与记忆文件 - 在宿主提供 `caveman` skill 时优先使用它：读该 skill，再按其默认档位书写。这是针对这些持久化记录的显式选择，因为 `caveman` 默认要求持久化文本使用正常文风。

- 没有 `caveman`：用项目语言与项目默认文风书写。不要因此卡住、请人类安装或自行安装。
- 人类显式的文风要求优先。
- 清晰重于简短：否定、约束、理由、确切命令与结果、证据、待办项一律完整保留。
- 范围是这些任务记录与项目记忆。代码与代码注释、commit 消息、ADR、`CHANGELOG.md`、对外 merge-request 文本沿用各自的惯例。该选择按仓库生效，绝不是机器级或全局 agent 设置。
- 委派时一并传递：写进加载给 explorer、implementer、reviewer 的 brief。它只影响描述性文本 - 角色契约、权限与写权限仍以 `references/roles.md` 为准。

## 任务布局

    .agent/tasks/{task-id title}/     # 无外部任务 ID 时为 {yyyy-MM-dd title}
    ├── plan.md      # 复杂度评估、计划、验收标准（实时阶段与证据由 journal 承载）
    ├── journal.md   # coordinator 的实时记录（见「Journal 分段」）
    └── review.md    # 验证阶段的结论

    .agent/tasks/completed/           # 归档（MR 合并后或本地直接结项时移入）
    .agent/kanban.md                  # 本地看板
    .agent/memory/MEMORY.md           # 项目判据（见 knowledge.md）

## 入口

先读项目的 `.agent/AGENTS.md`：它声明用户档案位置、可选的外部任务数据源、默认基线分支、ADR/Changelog 路径、项目检查命令及默认策略偏离（见「项目覆盖」）。相对路径从仓库根解析；`~` 按宿主的家目录约定展开。

**Prepare** 是新任务的入口契约（`references/prepare-phase.md`）：

1. **任务源优先级**：人类在对话中直接提供的需求详情 -> 外部项目/任务数据源（如 Jira、飞书、Linear、GitHub/GitLab Issues 等项目声明或宿主工具可读的数据源） -> 自动 fallback 到本地 `.agent/kanban.md`。
2. **工作区基线对齐**：检查本地 Git 状态，在工作区干净时切换到基线分支（如 `master`/`main` 或项目声明的主干）并 `git pull --ff-only` 拉齐最新提交，确保人类与 Agent 阅读完全一致的本地代码。若工作区存在未提交变更、未推送提交或落后/分叉无法快进，立即提醒用户清理或确认后再继续。
3. **看板与任务目录自治**：当人类指示开始某个任务时，coordinator 直接更新 `.agent/kanban.md`（`Backlog -> WIP`，或新增 `WIP` 条目）并创建 `.agent/tasks/{task}/`，无需再向人类单独讨要建档授权。

继续一个已有目录的任务：

1. 先取一份新鲜的本地快照，而不是会话开始时的快照：
   `git status --short && git log --oneline -5`（非 Git：记录 VCS 状态）。续做不重启 intake，也不自动切换分支或 pull。
2. 读其 `journal.md` 的 `## Status` 与 `## handoff notes`。`## Status` 始终是权威。
3. 从 `## Status` 指明的阶段重新进入状态机。

## 状态机

    Prepare -> Plan -> [Preflight] -> Execute -> Verify -> [Human Confirm] -> Wrap-up -> Submit -> (In Review)

各阶段**可重入**；没有硬编码的回边。需要返工时，coordinator 选择**最早**需要修订的阶段 - 代码错则回到 Execute，验收标准错则回到 Plan。每次重入都是一轮新的，追加到 journal 的 `## Log`。

澄清只有一套策略，无论发生在何处：首次**澄清**、计划打磨轮次中引入的新歧义，以及 Execute 或 Verify 之后回到 Plan，都遵循 `references/plan-phase.md`。绝不猜测缺失需求；只重开受影响的分支，保留仍然成立的已定答案，清晰的纯代码修复直接回到 Execute。

- **Prepare** - 新任务入口契约：任务提取（外部数据源 -> `kanban.md` 回退）、主干基线对齐、顺带归档已合入主干的 `In Review` 旧任务，以及自动建立看板 `WIP` 条目与任务目录。细节：`references/prepare-phase.md`。
- **Plan** - 按需向人类澄清缺失需求、自动探索代码实现（含项目编码规范与快速验证通道）、基于软件工程科学指标给出单一**复杂度等级（`L1`–`L4`）**、`L4` 由人类拍板架构方向并由 coordinator 起草计划与拆解任务、`L1` 自动定稿推进、`L2`/`L3` 与人类多轮打磨确认后定稿。不修改任何项目代码。细节：`references/plan-phase.md`。
- **Preflight** - 进入 Execute 的闸门（见下），含从对齐基线切出独立任务分支。
- **Execute** - 对齐项目编码规范实现定稿计划，并在交出前执行快速验证通道（`build`、`typecheck`、`test`、`lint`、`format` / `prettier`）。细节：`references/execute-phase.md`。
- **Verify** - 双轨独立记录：工程检查（项目声明检查、计划点名检查及仓库快速验证通道 `build`/`test`/`lint`/`prettier`）+ 多视角独立评审（`L2`+ 启动 **3 路并行隔离 `reviewer` subagent** 分别审查*意图正确性*、*代码复用/简洁度/编码规范*、*执行效率*），随后由 coordinator 汇总结果呈交人类本地审查确认。细节：`references/verify-phase.md`。
- **Wrap-up** - 人类本地确认通过后触发的独立收尾步骤：趁会话上下文完整提炼 Lesson 入 `.agent/memory/`、沉淀项目内 ADR（及可选用户档案更新）、撰写/更新 `CHANGELOG.md`。细节：`references/wrap-up.md`。
- **Submit** - 紧随 Wrap-up 完成交付：在任务分支提交已验证源码与收尾文档、推送并创建 **Draft MR**（或按人类要求仅本地提交），同步将本地 `kanban.md` 与外部任务源状态从 `WIP`/`In Progress` 更新为 `In Review`。细节：`references/submit-phase.md`。
- **In Review** - 异步代码评审状态。当 MR 合并后（后续任务 Prepare 时自动检测或由人类告知），任务目录归档至 `.agent/tasks/completed/`，看板移入 `Completed`。

### Preflight（进入 Execute 的闸）

以下全部成立前，不要开始修改代码：

1. **存在 VCS** - 工作目录是仓库吗？不是则跳过 2-3，并在继续前与人类确认。
2. **工作区干净** - 没有无关的未提交代码改动（若 `.agent/` 被 `.gitignore` 忽略，其下新建任务记录不受影响；绝不在脏代码树上强行切分支）。
3. **任务分支就位** - 从已对齐的基线提交创建或切换到独立任务分支（如 `feat/{task-id}` 或项目约定命名）。除非人类显式要求，绝不直接在 `master`/`main` 上提交业务代码。
4. **计划已定稿** - `plan.md` 已填写 `Complexity` 等级且标记为 `Status: final`（无歧义 `L1` 自动定稿；`L2`/`L3` 须经人类认可）。

## 复杂度驱动的治理与委派

完成需求澄清与代码探索后，Plan 基于五项软件工程科学指标（变更离散度、扇入扇出耦合度 $C_a$/$C_e$、爆炸半径与可逆性、Cynefin 因果确定性、验证完备度；完整量表见 `references/plan-phase.md`）收敛出单一**复杂度等级（`L1`–`L4`）**，并由该等级统一驱动人类介入卡点与角色委派：

| 复杂度等级 | Explore（探索） | Plan 人类卡点 | Execute（实现） | Verify（评审） |
|---|---|---|---|---|
| **`L1`（低）** | coordinator 直接读（范围扩大时转派 `explorer`） | 一致性自检通过后**自动定稿**（不额外打断人类） | coordinator 直接实现或委派 `implementer`（对齐编码规范 + 快速验证） | 快速/声明检查 + 单路隔离 `reviewer` 覆盖三视角（仅纯文档/笔误允许标注降级自审） |
| **`L2`（中）** | 隔离委派 `explorer` | **须经人类审阅确认**（支持多轮打磨） | 隔离委派 `implementer`（对齐编码规范 + 快速验证） | 快速/声明检查 + **3 路并行隔离 `reviewer`**（意图正确性 / 复用与规范 / 效率） |
| **`L3`（高）** | 隔离委派 `explorer` + 只读 Spec/风险批判 | **须经人类多轮打磨与确认** | 隔离委派 `implementer`（可按波次分片，对齐编码规范 + 快速验证） | 快速/声明检查 + **3 路并行隔离 `reviewer`**（意图正确性 / 复用与规范 / 效率） |
| **`L4`（极高）** | 隔离委派 `explorer` 摸清边界与备选方案 | **人类拍板架构方向并引领决策；由 coordinator 起草 `plan.md` 与任务拆解**交确认 | 隔离委派 `implementer`（按获批拆解或子任务执行） | 快速/声明检查 + **3 路并行隔离 `reviewer`** |

**隔离到新上下文**的场景：

- 需要**独立性** - `reviewer` 绝不能共享 `implementer` 的推理上下文；
- **上下文卫生与专注度** - 代码库探索、`L2`+ 编码实现，或将 `L2`+ 评审拆分为聚焦单一维度的并行子 Agent 避免注意力稀释；
- 工作**可并行**且互不依赖（如 Verify 的三路并行审查视角、互不重叠的探索模块或独立的 `L3` 实现波次）。

若宿主或项目无法隔离、或不允许隔离，这是已文档化的回退而非静默替换：coordinator 遵守 `references/roles.md` 定义的同输出契约与写边界完成工作，在 journal 中明确记为**降级（degraded）**；若是评审，报为**没有独立 reviewer**，未能执行的检查标 `untested`。任务记录始终归 coordinator 维护。

## 角色

当前可委派角色矩阵定义在 `references/roles.md`（保持可扩展，便于后续演进接入独立 QA 等流程）：

| 角色 | 用途 | 写权限 |
|---|---|---|
| explorer | 收集代码实现上下文，并承担 `L3` 只读 Spec/风险检查 | 无（只读） |
| implementer | 按定稿计划实现代码与测试 | 仅项目代码 |
| reviewer | 对照验收标准与代码质量独立验证 | 无（只读） |

coordinator 是主 agent，没有 brief。要调度某角色，把其 brief 连同任务细节装载进隔离上下文；具体委派机制由宿主 agent 提供，不与本 skill 绑定。

## Journal 分段

`journal.md` 是 coordinator 的实时记录，也是续做锚点：

- `## Status` - 当前阶段 + 轮次 + 复杂度等级（及提交后的 MR 链接）。任务所处位置的单一事实源。
- `## Decisions` - 复杂度判定依据、架构取舍与已敲定决策，按时间记录。
- `## Findings` - 任务提取摘要、基线对齐信息与代码探索产出。
- `## Pending verification / decisions` - 未决事项。永远不要丢失这个列表。
- `## Log` - 只追加，每轮一块。
- `## handoff notes` - 会话在任务未完成时结束前写入（`references/handoff-notes.md`）。

所有探索发现、测试证据与 merge-request 链接都落在这里 - 工作流不在任务目录内新增旁路文件。

## 产物与引用

模板在 `assets/`；复制进项目或任务目录，不要原地编辑：

    assets/AGENTS.md   assets/kanban.md   assets/plan.md   assets/journal.md
    assets/review.md   assets/MEMORY.md   assets/completed-index.md

引用在 `references/`，按所处阶段按需读取：

| 读这个 | 何时 |
|---|---|
| `references/prepare-phase.md` | 启动新任务：提取任务源、对齐基线、建看板与目录 |
| `references/plan-phase.md` | 进入 Plan（澄清、探索、复杂度科学量表、计划卡点） |
| `references/execute-phase.md` | 进入 Execute |
| `references/verify-phase.md` | 进入 Verify 及向人类汇总审查结果 |
| `references/wrap-up.md` | 人类本地确认后 -> 提炼 Lesson、ADR、更新 Changelog 及归档 |
| `references/submit-phase.md` | 提交代码、创建 Draft MR、同步更新任务状态 |
| `references/roles.md` | 即将调度 explorer / implementer / reviewer 角色 |
| `references/knowledge.md` | 写入或检索项目记忆（Wrap-up 时，或记忆查询时） |
| `references/user-profile.md` | 更新用户档案（路径在 `.agent/AGENTS.md` 中声明） |
| `references/handoff-notes.md` | 会话在任务未完成时结束 |

## 项目覆盖

项目常规事实直接在 `.agent/AGENTS.md` 中声明（用户档案路径、外部任务数据源、默认基线分支、项目内 ADR 目录、`CHANGELOG.md` 约定、项目检查命令及 `.agent/memory/` 存储方式）。

对默认工作流阈值的调整写在确切标题 `## Overrides of task-workflow` 下：

- 项目记忆准入门槛（`references/knowledge.md`）- 不含 `references/user-profile.md` 的用户档案规则；
- 委派与复杂度门槛偏好：是否允许使用 subagent，或更严格的计划审批要求（例如要求 `L1` 也经人类确认）；
- 更严格的任务入口或发布默认值。

受保护的核心约束不可静默绕过：需求不明绝不猜测、`L2`/`L3` 计划须人类确认、`L4` 须人类拍板架构方向、Preflight 闸门、Wrap-up/Submit 前须经人类本地确认、`references/roles.md` 的写权限边界、诚实的降级与 `untested` 标注，以及宿主权限模型。若覆盖项与受保护约束冲突，停下向人类确认。

## 会话结束

若会话在任务未完成（尚未走完 Wrap-up/Submit）时中断结束，停止前按 `references/handoff-notes.md` 写入 `## handoff notes`。
