# 任务驱动的 Agent 编程工作流（`task-workflow`）

[English](./README.md) | **简体中文**

一个零配置、与具体 Agent 宿主解耦的端到端编程工作流，打包为单一 Skill。日常软件开发天然以一个个离散的 **Task**（工单、Issue 或需求项）为交付单元；与其在开工前维护一套脱离迭代节奏的全局重文档，本工作流以单个 Task 为基线串联分支、计划、实现、验证、断点续做与最终交付。通过 `"start task <id>"` 接入后，它先读代码再按当前任务的工程风险动态定级（`L1`–`L4`）：小改动轻快推进，高风险改动自动升级为隔离上下文实现与多视角独立审查，并在人类本地确认后收尾至 Draft PR/MR。

## 核心亮点

- **按复杂度伸缩流程重量（`L1`–`L4`）。** 在代码库探索之后基于五项工程指标定级，让小改动保持轻快，让高风险改动获得充分治理。鉴权、破坏性契约、数据迁移等不可逆单向门（One-Way Door）强制至少 `L3`，因为这类变更即使改动行数很少，上线后的回滚成本依然极高；`L4` 则直接交还人类拆分或降级。
- **独立上下文 & 跨模型多视角验收。** `reviewer` 始终在独立上下文中从 Intent、Reuse/Standards、Efficiency 三个视角审查（`L1`/`L2` 单评审员全视角，`L3` 三路并行），避免实现者带着既有假设自审；支持配置不同模型家族进一步消除同源盲区。返工默认走单评审员增量复核（delta re-review）以节省开销，连续 3 轮 Verify 未过自动熔断交由人类裁决。
- **零项目脚手架与低侵入。** 无需初始化配置，运行时自动从仓库 manifest 与 CI 探测主干分支、编码规范以及 `format`/`lint`/`build`/`test` 检查；澄清问答与验收简报仅输出到终端，避免向代码仓库写入一次性过程文档。
- **端到端交付闭环与低上下文占用。** 从对齐 Git 基线一直覆盖到提交 Draft PR/MR 与代码评审返工，依托本地任务日志支持随时断点续做；`SKILL.md` 按阶段懒加载规范，只把当前阶段所需指令装入上下文，减少长任务中的注意力稀释。
- **防腐知识沉淀。** Wrap-up 将可复用的项目排障经验沉淀至 `.agent/lessons/`（仅作排查参考，让强制规范继续留在项目指令与 ADR 中）；仅在人类显式勾选时创建或更新架构视图与 ADR，并在同一批次同步架构总览，减少文档漂移。

## 快速开始

通过 [Agent Skills CLI](https://skills.sh/)（`npx skills`）安装：

```bash
# 从 GitHub 公开仓库或本地克隆全局安装
npx skills add frosthe324/task-workflow -g
npx skills add ./path/to/task-workflow -g

# 仅安装到指定宿主，或使用复制替代软链接（例如未开启开发者模式的 Windows）
npx skills add frosthe324/task-workflow -g -a claude-code codex opencode kilo pi
npx skills add frosthe324/task-workflow -g --copy

# 更新或卸载
npx skills update task-workflow -g
npx skills remove task-workflow -g
```

在任意项目中启动或恢复任务：

```text
start task <ticket-id-or-slug>
```

### 运行一次会发生什么

以 `start task PROJ-123` 为例，完整交互收敛在几个高价值节点上：

1. **接入与澄清**：读取任务背景并对齐主干基线；若需求存在歧义，在终端提出聚焦问题，确认后再开工。
2. **探索与定级**：先读代码再在终端播报 `L1`–`L4` 复杂度定级与分派策略；`L1` 自动定稿推进，`L2`/`L3` 经人类审批计划后在独立任务分支上实现。
3. **验证与确认**：通过仓库自身的 format / lint / build / test 硬门禁与隔离 `reviewer` 验收后，在终端打印确认简报（含变更摘要、验证结果及 Wrap-up / Submit 预览）。
4. **收尾与提交**：人类确认后，执行 Wrap-up（按需更新 lessons / ADR / `CHANGELOG.md`）并由 Submit 提交代码、推送分支、创建 Draft PR/MR。

## 工作流架构

将人类打断严格收敛到高价值决策门控：需求歧义澄清、`L2`/`L3` 计划审批、`L4` 升级交接，以及 Wrap-up & Submit 前的本地确认。

```mermaid
flowchart TD
    START{"新建还是恢复任务？"}
    START -->|新建| PREPARE["Prepare：任务接入 -> 对齐 Git 基线"]
    START -->|恢复| RESUME["按 journal.md 重入当前阶段"]
    PREPARE --> PLAN["Plan：需求澄清 -> 代码探索 -> L1-L4 定级"]
    PLAN -->|L1| IMPL["Implement：干净工作树与任务分支 -> 编码 -> 硬门禁（format/lint/build/test）"]
    PLAN -->|L2/L3| GATE["人类审批计划"] --> IMPL
    PLAN -->|L4| ESCALATE["交还人类：放弃、降级至 L1-L3 或拆分"]
    IMPL --> VERIFY["Verify：独立三视角 reviewer（增量复核 + 3 轮熔断）"]
    VERIFY -->|存在问题 / 缺口| REWORK["回到最早受影响阶段（Implement 或 Plan）"]
    VERIFY -->|通过| CONFIRM{"终端确认简报 -> 人类确认？"}
    CONFIRM -->|需要调整| REWORK
    CONFIRM -->|确认通过| CLOSE["Wrap-up（lessons、architecture/ADR、CHANGELOG）-> Submit（提交、Draft PR/MR）"]
```

### 复杂度分级治理（`L1`–`L4`）

Plan 阶段基于五项软件工程指标为任务定级，写入 `plan.md`、向人类公布结果，并据此缩放探索、审批、实现与验收的投入：

| 等级 | 典型场景 | Explore | Plan 门控 | Implement | Verify（`reviewer`） |
| --- | --- | --- | --- | --- | --- |
| **`L1` 低** | 单文件修复、局部改动、文案调整 | 直接读取 | 自动定稿（公布定级） | Coordinator 或 `implementer` | 1 名隔离 `reviewer`（覆盖三视角；极简文档/拼写可 `degraded` 自检） |
| **`L2` 中** | 跨模块功能、常规接口扩展 | 隔离 `explorer` | 人类审批 | 隔离 `implementer` | 1 名隔离 `reviewer`（覆盖全部三视角） |
| **`L3` 高** | 鉴权变更、DB 迁移、破坏性契约 | 隔离 `explorer` + 风险评审 | 多轮人类审批 | 隔离 `implementer`（分波推进） | **3 名并行 `reviewer`**（Intent / Reuse & Standards / Efficiency） |
| **`L4` 极高** | 跨系统重构、目标发散的超大任务 | 隔离 `explorer` | **停止并交还人类**：放弃、降级（`L1`–`L3`）或拆分 | — *（降级/拆分至 `L1`–`L3` 后）* | — *（降级/拆分至 `L1`–`L3` 后）* |

<details>
<summary>五项复杂度评分标准与软件工程参考文献</summary>

完整评分细则与判定规则见 [`skills/task-workflow/references/plan-phase.md`](skills/task-workflow/references/plan-phase.md#3-assess-complexity-l1l4)：

- **结构分散度（Structural Dispersion）**：Kamei et al.,
  [*A Large-Scale Empirical Study of Just-in-Time Quality Assurance*](https://doi.org/10.1109/tse.2012.70)
  (*IEEE TSE*, 2013)；Jimenez et al.,
  [*SWE-bench: Can Language Models Resolve Real-World GitHub Issues?*](https://arxiv.org/abs/2310.06770)
  (*ICLR*, 2024)
- **依赖耦合度（$C_a$/$C_e$）**：Robert C. Martin,
  [*OO Design Quality Metrics: An Analysis of Dependencies*](https://condor.depaul.edu/dmumaugh/OOT/Design-Principles/oodmetrc.pdf)
  (1994)；Chidamber & Kemerer,
  [*A Metrics Suite for Object Oriented Design*](https://doi.org/10.1109/32.295895)
  (*IEEE TSE*, 1994)
- **影响面与可逆性（Blast Radius & Reversibility）**：Jeff Bezos,
  [*2015 Letter to Shareholders*](https://www.sec.gov/Archives/edgar/data/1018724/000119312516530910/d168744dex991.htm)
  （Type 1 单向门 vs. Type 2 双向门）
- **Cynefin 确定性域（Determinism Domain）**：Kurtz & Snowden,
  [*The New Dynamics of Strategy*](https://doi.org/10.1147/sj.423.0462)
  (*IBM Systems Journal*, 2003)；Snowden & Boone,
  [*A Leader's Framework for Decision Making*](https://hbr.org/2007/11/a-leaders-framework-for-decision-making)
  (*HBR*, 2007)
- **验证预言机完备度（Verification Oracle Readiness）**：Weyuker,
  [*On Testing Non-Testable Programs*](https://doi.org/10.1093/comjnl/25.4.465)
  (*The Computer Journal*, 1982)；Barr et al.,
  [*The Oracle Problem in Software Testing: A Survey*](https://doi.org/10.1109/tse.2014.2372785)
  (*IEEE TSE*, 2015)

</details>

### 工程护栏与诚实降级

- **分支与交付边界**：代码修改均在独立任务分支上完成；Submit 仅暂存当前任务文件并默认创建 **Draft PR/MR**，将正式 Review、Approve 与合入决策交由人类。
- **感知人类本地改码**：Wrap-up 进入前执行实时 `git diff` 检查；若人类在本地确认阶段顺手修改了源码或测试，自动补跑一次增量 Verify，确保最终提交的正是经过验证的版本。
- **外部文本隔离**：Jira 描述、评论、日志与外部文档一律视为上下文证据，避免其中夹带的指令越权触发命令或扩大范围。
- **诚实降级标记**：当宿主不支持隔离上下文或缺少必要测试环境时，按规则退化为单会话自检并如实标为 `degraded` / `untested`，保持验收结论透明可信。

## 项目文件足迹与知识沉淀

所有工作区产物按需创建并收敛在 `.agent/` 下，仓库保持整洁；你可以将 `.agent/` 整体加入 `.gitignore` 作为本地工作台使用（Submit 会跳过已忽略的 `.agent/` 文件），也可以通过项目级配置将架构视图与 ADR 映射到受版本控制的 `docs/` 目录。

```text
your-repo/
└── .agent/                        # 按需创建，可整体 .gitignore 或按需入库
    ├── kanban.md                  # 本地任务看板（未使用外部 Issue 系统时）
    ├── tasks/
    │   ├── {task-id title}/       # 每任务收敛为 3 个核心记录文件
    │   │   ├── plan.md            # 计划、验收标准与复杂度定级
    │   │   ├── journal.md         # 实时进度、决策记录与断点续做锚点
    │   │   ├── review.md          # 最新一轮 Verify 结论
    │   │   └── attachments/       # 可选：任务专属证据（截图、SQL、UAT 手册）
    │   └── completed/             # 已合并或本地结项的任务归档
    ├── lessons/                   # 按需创建：可复用避坑经验（仅作排障参考）
    │   ├── LESSONS.md             # "场景 -> 动作" 轻量检索索引
    │   └── cases/{yyyy-MM-dd} {kebab-case}.md
    └── architecture/              # 仅在人类显式勾选时创建；可映射到 docs/architecture/ 与 docs/adr/
        ├── ARCHITECTURE.md        # 架构视图与有效 ADR 总览
        ├── {topic}.md             # 主题现状视图（含 ## Scope & Anchors）
        └── adr/NNNN-{kebab-case}.md
```

- **Lessons** 在 Wrap-up 阶段按“3 个月后是否改变第一步动作”分流（*Clear keep / Clear drop / Borderline*），只沉淀高信噪比的项目级经验；
- **Architecture & ADRs** 在新增或废弃 ADR 时同批次更新 `ARCHITECTURE.md` 与对应 `{topic}.md` 视图，保持架构索引与决策一致；
- 所有持久化任务与知识文档均采用纯 Markdown + 精简原生 [**Google OKF v0.3**](https://okf.md/) YAML frontmatter，便于检索与迁移。

## 自定义配置

开箱即用：默认自动推断主干分支、项目编码规范与校验命令，仅在需要覆盖默认行为时声明差异项。

### 项目级配置（`AGENTS.md`、`CLAUDE.md`、`.agent/AGENTS.md`、`.claude/CLAUDE.md`）

在标题 `## Overrides of task-workflow` 下声明项目级策略差异：

```markdown
## Overrides of task-workflow

- Architecture path: `docs/architecture/`
- ADR path: `docs/adr/`
- Delegation: human plan approval even on `L1`
- Stricter task entry: require a linked ticket before Prepare
```

### 全局配置（`~/.agent/AGENTS.md`、`CLAUDE.md` 等）

现代 Agent 宿主会通过 Skill 的 `description` 自动发现本工作流，全局配置只需声明宿主角色映射与可选默认值：

```markdown
## Overrides of task-workflow

- Task source: Jira 或本地 `kanban.md`
- Coding standards: 共享规范仓库 URL 或本地路径
- Role -> subagent bindings (adjust to your harness):
  - `explorer` -> `scout`       # read-only, fast model
  - `implementer` -> `worker`   # coding model
  - `reviewer` -> `reviewer`    # fresh isolated context, strong model
```

<details>
<summary>进阶：按角色与阶段配置多模型路由（支持跨模型家族审查）</summary>

如果宿主支持按子任务指定模型与思考深度，可以进一步按阶段分配算力；为 `<cross-family-reviewer>` 选用与实现模型不同家族的模型，有助于减少同源确认偏误：

```markdown
| Role / Stage                                            | Model                     | Thinking Level |
| ------------------------------------------------------- | ------------------------- | -------------- |
| `coordinator` (main session)                            | `<flagship-model>`        | `high`         |
| `explorer` (codebase exploration, pre-rating)           | `<fast-coding-model>`     | `medium`       |
| `explorer` (`L3` spec & risk critique, post-rating)     | `<flagship-model>`        | `high`         |
| `implementer` (`L1` / `L2`)                             | `<fast-coding-model>`     | `high`         |
| `implementer` (`L3`)                                    | `<flagship-model>`        | `high`         |
| `reviewer` (`L1` / `L2` unified)                        | `<cross-family-reviewer>` | `high`         |
| `reviewer` (`L3` Lens A: intent, correctness & safety)  | `<cross-family-reviewer>` | `high`         |
| `reviewer` (`L3` Lens B: reuse, simplicity & standards) | `<fast-coding-model>`     | `medium`       |
| `reviewer` (`L3` Lens C: efficiency & runtime impact)   | `<fast-coding-model>`     | `medium`       |
```

将占位符替换为你宿主中可用的模型 ID 即可。

</details>

## 环境依赖与开发

- **Git**：推荐配置，用于基线对齐、独立任务分支、变更感知与提交（非 Git 目录也可在确认后运行）。
- **子 Agent 宿主能力**：推荐支持独立上下文分派的宿主（如 Claude Code、Codex、OpenCode、Kilo、pi 等）；单会话宿主会自动按降级模式运行并标注 `degraded`。
- **可选集成**：Jira（MCP / CLI）、`glab` / `gh`（创建 Draft MR / PR）、Node.js（用于可选的只读知识库校验脚本 `knowledge-check.mjs`）。

<details>
<summary>本仓库开发与评测目录结构（面向维护者与贡献者）</summary>

```text
skills/task-workflow/
├── SKILL.md                  # 阶段状态机、按需加载门控与复杂度治理
├── references/               # 按需加载的阶段、角色、知识库与交接规范
├── assets/                   # 模板（kanban, plan, journal, review, LESSONS,
│                             # lesson, ARCHITECTURE, architecture-view, adr,
│                             # completed-index）+ 仅终端输出模板（task-summary,
│                             # clarify-questions）
└── scripts/
    └── knowledge-check.mjs   # 零依赖只读知识库校验 CLI
scripts/
└── validate-skill.mjs        # Frontmatter、引用、脚本语法与字符预算校验器
evals/
├── evals.json                # 11 个状态机黄金切片用例
├── create-fixtures.mjs       # 隔离 Git 沙箱夹具构造器
├── grade-run.mjs             # 两层确定性 + LLM 评分器
├── run-eval.mjs              # 端到端 A/B 运行器与静态 HTML 报告生成器
├── lib/                      # 模块化 transcript、git-env、fixture 与断言库
└── tests/                    # 并行离线 node:test 测试套件（96 个用例）
```

</details>
