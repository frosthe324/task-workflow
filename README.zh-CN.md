# 任务驱动的 Agent 编程工作流（`task-workflow`）

[English](./README.md) | **简体中文**

一个可移植、与具体 Agent 宿主解耦的编程工作流，打包为单一 Skill。使用 `"start task <id>"` 触发，自动对齐 Git 基线、评估工程复杂度（`L1`–`L4`）、按仓库编码规范分派隔离角色、通过快速检查与多视角评审完成验证、输出终端确认简报，并在本地确认后执行 Wrap-up 与 Submit 收尾。

## 核心亮点

- **按阶段懒加载。** `SKILL.md` 即路由入口，仅在进入各阶段前按需读取对应的 `references/` 与 `assets/`。
- **需求澄清。** 面对模糊需求时，调用宿主澄清技能或回退至内置终端提问模板，避免带着歧义开工。
- **任务复杂度分级治理（`L1`–`L4`）。** 在代码库探索之后基于五项软件工程指标定级；不可逆的单向门（One-Way Door）强制至少 `L3`，`L4` 立即交还人类决策。
- **三视角隔离验证 + 3 轮熔断。** 在独立上下文中从 Intent、Reuse/Standards、Efficiency 三个视角评审（`L1`/`L2` 单评审员全视角，`L3` 三路并行），返工默认单评审员增量复核（delta re-review），连续 3 轮 Verify 未过自动熔断。
- **知识沉淀。** Wrap-up 将经验分流至 `.agent/lessons/`（零立法权的排障提示）与人类显式勾选的 `.agent/architecture/`（架构视图 + ADR 同批次投影），统一采用精简 [Google OKF v0.3](https://okf.md/) YAML frontmatter。

## 快速开始

通过 [Agent Skills CLI](https://skills.sh/)（`npx skills`）安装：

```bash
# 从 Git 仓库或本地克隆全局安装
npx skills add <repo-git-url> -g
npx skills add ./path/to/task-workflow -g

# 仅安装到指定宿主，或使用复制替代软链接（例如未开启开发者模式的 Windows）
npx skills add <repo-git-url> -g -a claude-code codex opencode kilo pi
npx skills add <repo-git-url> -g --copy

# 更新或卸载
npx skills update task-workflow -g
npx skills remove task-workflow -g
```

在任意项目中启动或恢复任务：

```text
start task <ticket-id-or-slug>
```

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
    CONFIRM -->|确认通过| CLOSE["Wrap-up（lessons、architecture/ADR、CHANGELOG）-> Submit（提交、Draft MR）"]
```

### 复杂度分级治理（`L1`–`L4`）

Plan 阶段基于五项指标定级 - **结构分散度（Structural Dispersion）**、**依赖耦合度（$C_a$/$C_e$）**、**影响面与可逆性（Blast Radius & Reversibility）**、**Cynefin 确定性域** 与 **验证预言机完备度（Verification Oracle Readiness）** - 写入 `plan.md`、向人类公布等级并按级分派角色：

| 等级 | Explore | Plan 门控 | Implement | Verify（`reviewer`） |
| --- | --- | --- | --- | --- |
| **`L1` 低** | 直接读取 | 自动定稿（公布定级） | Coordinator 或 `implementer` | 1 名隔离 `reviewer`（覆盖三视角；极简文档/拼写可 `degraded` 自检） |
| **`L2` 中** | 隔离 `explorer` | 人类审批 | 隔离 `implementer` | 1 名隔离 `reviewer`（覆盖全部三视角） |
| **`L3` 高** | 隔离 `explorer` + 风险评审 | 多轮人类审批 | 隔离 `implementer`（分波推进） | **3 名并行 `reviewer`**（Intent / Reuse & Standards / Efficiency） |
| **`L4` 极高** | 隔离 `explorer` | **停止并交还人类**：放弃、降级（`L1`–`L3`）或拆分 | — *（降级/拆分至 `L1`–`L3` 后）* | — *（降级/拆分至 `L1`–`L3` 后）* |

<details>
<summary>复杂度评分标准与软件工程参考文献</summary>

- 完整评分细则与判定规则：
  [`skills/task-workflow/references/plan-phase.md`](skills/task-workflow/references/plan-phase.md#3-assess-complexity-l1l4)
- **Structural Dispersion**：Kamei et al.,
  [*A Large-Scale Empirical Study of Just-in-Time Quality Assurance*](https://doi.org/10.1109/tse.2012.70)
  (*IEEE TSE*, 2013)；Jimenez et al.,
  [*SWE-bench: Can Language Models Resolve Real-World GitHub Issues?*](https://arxiv.org/abs/2310.06770)
  (*ICLR*, 2024)
- **Dependency Coupling ($C_a$/$C_e$)**：Robert C. Martin,
  [*OO Design Quality Metrics: An Analysis of Dependencies*](https://condor.depaul.edu/dmumaugh/OOT/Design-Principles/oodmetrc.pdf)
  (1994)；Chidamber & Kemerer,
  [*A Metrics Suite for Object Oriented Design*](https://doi.org/10.1109/32.295895)
  (*IEEE TSE*, 1994)
- **Blast Radius & Reversibility**：Jeff Bezos,
  [*2015 Letter to Shareholders*](https://www.sec.gov/Archives/edgar/data/1018724/000119312516530910/d168744dex991.htm)
  （Type 1 单向门 vs. Type 2 双向门）
- **Determinism Domain (Cynefin)**：Kurtz & Snowden,
  [*The New Dynamics of Strategy*](https://doi.org/10.1147/sj.423.0462)
  (*IBM Systems Journal*, 2003)；Snowden & Boone,
  [*A Leader's Framework for Decision Making*](https://hbr.org/2007/11/a-leaders-framework-for-decision-making)
  (*HBR*, 2007)
- **Verification Oracle Readiness**：Weyuker,
  [*On Testing Non-Testable Programs*](https://doi.org/10.1093/comjnl/25.4.465)
  (*The Computer Journal*, 1982)；Barr et al.,
  [*The Oracle Problem in Software Testing: A Survey*](https://doi.org/10.1109/tse.2014.2372785)
  (*IEEE TSE*, 2015)

</details>

## 知识库架构

知识库均按需创建，零侵入项目仓库。

| 存储 | 目录结构 | 权限与创建规则 |
| --- | --- | --- |
| **Lessons** | `.agent/lessons/LESSONS.md` + `cases/{yyyy-MM-dd} {kebab-case}.md` | Wrap-up 阶段按 *Clear keep / Clear drop / Borderline* 三档分流。 |
| **Architecture & ADRs** | `.agent/architecture/ARCHITECTURE.md` + `{topic}.md`（`## Scope & Anchors`）+ `adr/NNNN-*.md` | 持久化架构视图与 ADR。仅在**人类显式勾选**时创建；支持通过 Overrides 映射到项目指定的文档目录，如 `docs/architecture/` 与 `docs/adr/` 等 |

所有持久化任务与知识文档（`plan`、`journal`、`review`、`lesson`、`adr`、`architecture`）均携带精简原生 [**Google OKF v0.3**](https://okf.md/) YAML frontmatter。

## 自定义配置

开箱即用；仅在需要覆盖默认行为时声明差异项。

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

或配置更加复杂的 in-context model routing:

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

将占位符替换为你宿主中可用的模型即可；为 `<cross-family-reviewer>` 选用与实现模型不同家族的模型有助于避免同源盲区。

### 项目级配置（`AGENTS.md`、`CLAUDE.md`、`.agent/AGENTS.md`、`.claude/CLAUDE.md`）

在标题 `## Overrides of task-workflow` 下声明项目级策略差异：

```markdown
## Overrides of task-workflow

- Architecture path: `docs/architecture/`
- ADR path: `docs/adr/`
- Lessons admission thresholds: <...>
- Delegation: human plan approval even on `L1`
- Stricter task entry: require a linked ticket before Prepare
```

## 仓库目录结构

```text
skills/task-workflow/
├── SKILL.md                  # 阶段状态机、Read Gate 与复杂度治理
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
