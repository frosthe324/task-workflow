---
name: task-workflow
description: 端到端编排一个受跟踪的编码任务 - 准备、计划、实现、验证、收尾与提交 - 按任务复杂度将各阶段委派给隔离上下文。当开始或继续一个位于 `.agent/tasks/` 下的任务、当用户说"开始任务 <id>"、"做 <jira-id>"、"接手 <task>"、"开始做 <task> 任务"，或要求继续或收尾一个受跟踪任务时使用。
---

# 任务工作流

受跟踪工作的单一入口。**coordinator** - 即主 agent - 端到端拥有任务：运行各阶段、评估复杂度、把工作委派给隔离上下文、保持任务目录最新，并且是唯一与人类交互的接口。要交付物，不要空谈：每个阶段都在磁盘上留下产物。

## 文风

内部描述性文本 - `plan.md`、`journal.md`、`review.md`、handoff notes 与记忆文件 - 在宿主提供 `caveman` skill 时优先使用它：读该 skill，再按其默认档位书写。这是针对这些持久化记录的显式选择，`caveman` 默认对它们使用正常文风。

- 没有 `caveman` 可用，或人类显式指定文风：用项目语言与项目默认文风书写。绝不因此等待、请人类安装或自行安装。
- 清晰重于简短：否定、约束、理由、确切命令与结果、证据、待办项一律完整保留。
- 范围仅限这些任务记录与项目记忆。代码、代码注释、commit 消息、ADR、`CHANGELOG.md`、对外 merge-request 文本沿用各自的惯例 - 按仓库生效，绝不是机器级全局设置。
- 委派时一并传递：写进加载的 brief。它只影响描述性文本，角色契约、权限与写权限仍以 `references/roles.md` 为准。

## 任务布局

    .agent/tasks/{task-id title}/    # 无外部任务 ID 时为 {yyyy-MM-dd title}
    ├── plan.md      # 计划、验收标准与复杂度规格
    ├── journal.md   # coordinator 的实时记录（见「Journal 分段」）
    └── review.md    # 验证阶段的结论

    .agent/tasks/completed/          # 归档（MR 合并后或本地直接结项时移入）
    .agent/kanban.md                 # 本地看板
    .agent/memory/MEMORY.md          # 项目判据（见 knowledge.md）

## 入口

无需任何项目预初始化文件。若仓库中存在项目指令文件（`AGENTS.md`、`CLAUDE.md`、`.agent/AGENTS.md` 或 `.claude/CLAUDE.md` - 不存在则静默略过），则先读取其中的项目约束、自定义检查、外部编码规范源或 `## Overrides of task-workflow`。相对路径从仓库根解析；`~` 按宿主的家目录约定展开。

**默认约定（未声明时由运行时自动推断）：**

| 配置项 | 默认值 |
|---|---|
| 任务源 | 对话直接输入 -> **Jira**（已配置或提供单号/链接时）-> 本地 `.agent/kanban.md` 回退 |
| 基线分支 | 仓库默认主干（`origin/HEAD`、`origin/main` / `origin/master`） |
| 编码规范 | 按涉及语言分层发现（项目内文档/配置 -> 声明的外部源或宿主语言 skill -> 社区规范兜底） |
| 验证检查 | 运行时从仓库 manifest/配置/CI 自行推断（`format`、`lint`、`build`/`typecheck`、`test`）+ 项目声明检查（如有） |
| 知识与变更记录 | `.agent/memory/`（是否纳入 git 由用户自行决定）、`docs/adr/`（或 `.agent/adr/`）、仓库维护时的 `CHANGELOG.md` |
| 用户档案 | 用户全局 `AGENTS.md`/`CLAUDE.md` 中声明的路径（未声明则干净跳过；绝不猜路径或隐式创建） |

**Prepare**（`references/prepare-phase.md`）是新任务的入口契约：按优先级链提取任务（对话直接输入 -> 声明的外部数据源 -> 本地 `.agent/kanban.md` 回退），将工作区对齐到基线分支最新提交，使人类与 agent 读到同一份代码（工作区脏、存在未推送提交或已分叉时警告 - 绝不 stash），随后自主完成 `Backlog -> WIP` 看板更新与 `.agent/tasks/{task}/` 建目录，无需再单独讨要授权。

继续一个已有目录的任务：

1. 先取一份新鲜的本地快照（`git status --short && git log --oneline -5`；非 Git：记录 VCS 状态）。续做不重启 intake，也不自动切换分支或 pull。
2. 读其 `journal.md` 的 `## Status` 与 `## handoff notes`；`## Status` 始终是权威。
3. 从 `## Status` 指明的阶段重新进入状态机。

## 状态机

    Prepare -> Plan -> Implement -> Verify -> [Human Confirm] -> Wrap-up -> Submit -> (In Review)

各阶段**可重入**；没有硬编码的回边。需要返工时，coordinator 选择**最早**需要修订的阶段 - 代码错则回到 Implement，验收标准错则回到 Plan。每次重入都是新一轮，追加到 journal 的 `## Log`。

澄清只有一套策略，无论发生在何处（首次**澄清**、计划迭代中引入的新歧义，或 Implement、Verify 之后回到 Plan）：`references/plan-phase.md`。绝不猜测缺失需求；只重开受影响的分支，保留仍然成立的已定答案，清晰的纯代码修复直接进 Implement。

- **Prepare** - intake、基线对齐、归档清扫、记录声明的编码规范索引、`WIP` 看板条目与任务目录。
- **Plan** - 澄清、探索代码、按涉及语言解析分层编码规范与快速检查、评定 `L1`–`L4`、过计划卡点；产物 `plan.md`。
- **Implement** - 通过入口闸门（干净工作区、独立任务分支、已定稿计划；非 VCS 先确认）、按共享编码规范实现，并过完成硬门控（`format`/`lint`/`build`/`test`）；产物代码 + `journal.md`。
- **Verify** - 工程检查 + 多视角独立评审（复用同一份编码规范清单）-> `review.md`，交人类本地确认。
- **Wrap-up** - 确认后的收尾：经验沉淀、ADR、`CHANGELOG.md`。
- **Submit** - 提交、推送 **Draft MR**（或仅本地提交），状态 -> `In Review`。
- **In Review** - 团队评审；MR 合并后归档至 `.agent/tasks/completed/`（后续任务被动检测，或由人类告知）。

## 复杂度驱动的委派

Plan 基于五项工程指标收敛出单一**复杂度等级（`L1`–`L4`）** - 变更离散度、耦合度 $C_a$/$C_e$、爆炸半径与可逆性、Cynefin 因果确定性、验证预言机完备度（完整量表见 `references/plan-phase.md`）：

| 复杂度 | Explore（探索） | Plan 卡点 | Implement（实现） | Verify（检查 + `reviewer`） |
|---|---|---|---|---|
| **`L1`（低）** | coordinator 直接读 | 一致性自检通过后**自动定稿**（不额外停顿） | coordinator 或隔离 `implementer` | 1 路隔离 `reviewer`，覆盖三视角（A + B + C） |
| **`L2`（中）** | 隔离 `explorer` | **人类审阅并确认**（需要时多轮打磨） | 隔离 `implementer` | 1 路隔离 `reviewer`，覆盖三视角（A + B + C） |
| **`L3`（高）** | 隔离 `explorer` + 规范/风险批判 | **人类多轮打磨与确认** | 隔离 `implementer`，可按波次分片 | **3 路并行隔离 `reviewer`**，各领一个视角 |
| **`L4`（极高）** | 隔离 `explorer`，摸清边界与触发依据 | **停下并交还人类决策**：放弃、降低复杂度（重评至 `L1`–`L3`）或拆分为 `L1`–`L3` 子任务 | — *（不直接进入 Implement）* | — *（仅降级或拆分至 `L1`–`L3` 后执行）* |

**隔离到新上下文**的场景：需要**独立性**（`reviewer` 绝不共享 `implementer` 的推理）、**上下文卫生与专注度**（`L2`+ 的实现、代码库探索、单一视角评审），或需要**并行**（3 路并发评审视角、互不重叠的探索、独立的 `L3` 实现波次）。

**回退绝不是静默替换。** 宿主无法隔离上下文或无法运行并行 subagent 时，由 `references/roles.md` 定义回退方式：仅并行能力缺失时改为**串行隔离上下文**（仍保持独立），否则由 coordinator 自审并在 journal 记为**降级（degraded）**、明确**没有独立 reviewer**，无法执行的检查标 `untested`。`.agent/` 下的记录始终归 coordinator 维护。

## 角色

可委派角色定义在 `references/roles.md`：

| 角色 | 用途 | 写权限 |
|---|---|---|
| explorer | 收集上下文，并承担 `L3` 只读规范/风险检查 | 无（只读） |
| implementer | 按定稿计划实现 | 仅项目代码 |
| reviewer | 独立验收与代码验证 | 无（只读） |

coordinator 没有 brief；把某个角色的 brief 装载进隔离上下文。具体委派机制由宿主提供。

## Journal 分段

`journal.md` 是 coordinator 的实时记录，也是续做锚点：

- `## Status` - 当前阶段 + 轮次 + 复杂度（提交后附 MR 链接）；任务所处位置的单一事实源。
- `## Decisions` / `## Findings` - 复杂度判定依据、架构取舍与已敲定决策；intake 摘要、基线溯源与探索产出。
- `## Pending verification / decisions` - 未决事项。永远不要丢失这个列表。
- `## Log` - 只追加，每轮一块；`## handoff notes` - 会话在任务未完成时结束前写入（`references/handoff-notes.md`）。

探索发现、测试证据与 MR 链接都落在这里 - 不再有别的旁路文件。

## 产物与引用

模板在 `assets/`（`kanban.md`、`plan.md`、`journal.md`、`review.md`、`MEMORY.md`、`completed-index.md` - 按需初始化到 `.agent/`；以及 `task-summary.md` - 仅终端输出的人类确认简报模板，绝不写入任务目录）。不要原地编辑模板。

引用在 `references/`，仅在需要时读取：

| 读这个 | 何时 |
|---|---|
| `references/prepare-phase.md` | 新任务：intake、基线对齐、看板与目录初始化 |
| `references/plan-phase.md` | 进入 Plan：澄清、探索、量表、计划卡点 |
| `references/implement-phase.md` | 进入 Implement（入口闸门、委派、完成硬门控） |
| `references/verify-phase.md` | 进入 Verify；向人类汇总审查结果 |
| `references/wrap-up.md` | 人类本地确认 -> 经验沉淀、ADR、Changelog、归档 |
| `references/submit-phase.md` | 提交、Draft MR、任务状态流转 |
| `references/roles.md` | 准备承担 explorer、implementer 或 reviewer 角色 |
| `references/knowledge.md` | 写入或检索项目记忆 |
| `references/user-profile.md` | 更新用户档案（路径在用户全局 `AGENTS.md`/`CLAUDE.md` 中声明） |
| `references/handoff-notes.md` | 会话在任务未完成时结束 |

## 项目覆盖

可选的项目声明与覆盖可写在 `AGENTS.md`、`CLAUDE.md`、`.agent/AGENTS.md` 或 `.claude/CLAUDE.md` 中（默认值够用时完全可省略）。策略偏离项写在确切标题 `## Overrides of task-workflow` 下：

- 项目记忆准入门槛（`references/knowledge.md`）- 不含用户档案规则（`references/user-profile.md`）；
- 委派偏好：是否允许 subagent，或更严格的卡点（如 `L1` 也须人类确认计划）；
- 更严格的任务入口或发布默认值。

覆盖项不能静默绕过的受保护约束：需求不明绝不猜测、`L2`/`L3` 计划须人类确认、`L4` 升级闸门（交还人类决定放弃、降低复杂度至 `L1`–`L3` 或拆分任务，绝不以 `L4` 直接进入 Implement）、Implement 入口闸门（干净工作区、独立任务分支、已定稿计划；非 VCS 先确认）、`implementer` 对已配置检查的完成硬门控、Wrap-up/Submit 前须人类本地确认、`references/roles.md` 的角色写权限边界、诚实的降级与 `untested` 标注，以及宿主权限模型。与受保护规则冲突的覆盖项属于未决状态：向人类确认。

## 会话结束

若会话在任务未完成（尚未走完 Wrap-up/Submit）时结束，按 `references/handoff-notes.md` 写入 `## handoff notes`。
