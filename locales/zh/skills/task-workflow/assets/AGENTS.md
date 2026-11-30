# {项目名} Agent 工作流

本项目使用基于任务的 agent 编码工作流，以 `task-workflow` skill 交付。该 skill 是入口并拥有各阶段规则；本文件声明项目特定的目录结构、编码规范与快速验证约定。

## 目录结构

```
.agent/
├── kanban.md               # 本地看板 (Backlog + WIP + In Review + Completed)
├── tasks/                  # 进行中与评审中的任务
│   ├── {task-id title}/    # 无外部任务 ID 时为 {yyyy-MM-dd title}
│   │   ├── plan.md
│   │   ├── journal.md
│   │   └── review.md
│   └── completed/          # 已归档任务（MR 合并后或本地直接结项后移入）
│       └── index.md        # 完整已完成任务历史
└── memory/                 # 项目记忆库
    ├── MEMORY.md           # 判据索引（检索入口）
    └── {yyyy-MM-dd} {entry}.md  # case 文件
```

## 开始前先读

1. 本文件 - 项目结构、声明的用户档案路径、外部任务数据源、基线分支、编码规范、ADR/Changelog 位置、项目检查命令及覆盖项。
2. 此处声明路径上的用户档案（`<fill in per project>`，相对仓库根或按宿主的 `~`）。未声明或占位符未填：跳过档案并在 `journal.md` 记下跳过说明。绝不自行创建或猜路径。
3. `.agent/kanban.md` - 本地看板（当前工作状态）
4. `.agent/memory/MEMORY.md` - 项目判据
5. 下方声明的编码规范与快速验证检查（或由 Plan/Execute 从仓库配置中自动发现）。

<!-- 可选项目声明 - 适用时取消注释并按项目实际填写，不适用可删除。

## 任务源、基线、规范与沉淀落点

- 外部任务数据源：{如 Jira 项目 PROJ / 飞书任务表 / Linear 团队}，未配置或未命中时自动 fallback 到本地 `.agent/kanban.md`。
- 默认基线：`origin/master`（或 `origin/main`）。Prepare 在工作区干净时自动切到主干并 `git pull --ff-only`；若工作区脏或落后/分叉则提醒用户清理，确保人类与 Agent 读同一份本地代码。
- 项目编码规范：{如 `docs/coding-style.md`、ESLint + Prettier 配置}。`implementer` 与 `reviewer` 均主动对齐该规范。
- 项目内 ADR 目录：`docs/adr/`（持久化架构决策记录落点）。
- 变更日志：`CHANGELOG.md`（Wrap-up 阶段按需更新）。
- 记忆存储策略：`.agent/memory/` {随仓库提交跟踪 | 被 .gitignore 忽略仅存本地}。

## Project checks（快速验证通道）

- `npm run build` / `npm run typecheck` - required，编译与类型安全。
- `npm test` - required，单测与回归测试套件。
- `npm run lint` - required，静态代码规范检查。
- `npx prettier --check .` - required，代码格式一致性校验。
- 基准测试脚本 - advisory，仅手动运行，开发者机器。

-->

## 任务启动

当人类指示开始某个任务（如 `"开始做 PROJ-123 任务"`）：

1. 执行 **Prepare**（`references/prepare-phase.md`）：
   - 按「对话直接输入 -> 外部项目/任务数据源 -> 本地 `.agent/kanban.md`」优先级提取背景；
   - 对齐本地 Git 主干基线（干净时 `git checkout <base> && git pull --ff-only`，脏或分叉时提醒人类处理）；
   - 顺手将已合入主干的旧 `In Review` 任务归档至 `.agent/tasks/completed/`。
2. 自动更新 `.agent/kanban.md`（`Backlog -> WIP` 或新增 `WIP` 条目），并用 `assets/plan.md`、`assets/journal.md` 创建 `.agent/tasks/{task}/`，无需单独询问建档授权。
3. 进入 `task-workflow` 的 **Plan** 阶段：澄清歧义 -> 自动探索代码、编码规范与快速验证通道 -> 评估单一**复杂度等级（`L1`–`L4`）** -> `L1` 自动定稿推进、`L2`/`L3` 与人类多轮打磨确认、`L4` 由人类拍板架构方向并由 coordinator 起草计划与拆解任务 -> Execute（对齐规范 + 快速验证） -> Verify（工程检查 + 三路并行多视角审查） -> 汇总交人类本地确认 -> **Wrap-up & Submit**。

## Skills

| Skill | 职责 |
|---|---|
| `task-workflow` | 完整受跟踪生命周期：Prepare -> Plan -> Execute -> Verify -> [人类本地确认] -> Wrap-up -> Submit。记忆维护、用户档案与 handoff notes 均为其内部 `references/`。 |

通过宿主 agent 的 skill 机制按触发加载。完整规则见 skill。

---

## Overrides of task-workflow

<!-- 对 skill 默认阈值的偏离写在此确切标题下。允许调整：项目记忆准入门槛（`references/knowledge.md`，不含用户档案规则）、委派与复杂度门槛偏好（是否允许 subagent、是否要求 L1 计划也经人类确认）、更严格的入口或发布默认值。受保护的核心规则 - 需求不明绝不猜测、L2/L3 计划人类确认、L4 人类架构拍板、Preflight、Wrap-up/Submit 前人类本地确认、角色写边界、诚实的降级/untested 标注 - 不可静默绕过。

- memory admission (project memory only): <fill in per project>
-->

<!-- 项目自定义：在下方添加项目特定的约定、环境说明、硬约束 -->
