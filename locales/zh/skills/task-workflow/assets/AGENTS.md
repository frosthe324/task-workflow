# {项目名} Agent 工作流

本项目使用基于任务的 agent 编码工作流，以 `task-workflow` skill 交付。该 skill 是入口，拥有各阶段规则。本文件声明项目特定的结构和约定。

## 目录结构

```
.agent/
├── kanban.md               # 看板 (Backlog + WIP + In Review + Completed)
├── tasks/                  # 进行中的任务
│   ├── {jira-id title}/    # 或 {yyyy-MM-dd title}（无 Jira）
│   │   ├── plan.md
│   │   ├── journal.md
│   │   └── review.md
│   └── completed/          # 已归档任务
│       └── index.md        # 完整已完成任务历史
└── memory/                 # 项目记忆库
    ├── MEMORY.md           # 判据索引（检索入口）
    └── {yyyy-MM-dd} {entry}.md  # case 文件
```

## 开始前先读

1. 本文件 - 项目结构、声明的用户档案、可选的任务来源与默认基线、覆盖项。
2. 此处声明的路径上的用户档案（`<fill in per project>`，相对仓库根或按宿主的 `~`）。未声明，或占位符未填：跳过档案，在任务记录存在后把这次跳过记入 journal。绝不自行创建，也绝不猜位置。
3. `.agent/kanban.md` - 看板（当前工作状态）
4. `.agent/memory/MEMORY.md` - 项目判据
5. 任何已声明的项目检查 - Verify 实际运行的确切命令（`references/verify-phase.md`）。未声明时，Verify 只使用计划点名的检查。

<!-- 可选声明，普通文字 - 适用时取消注释并填写，不适用则删掉这块。skill 把它们当项目事实读取，不是 schema，也不是覆盖项；不写同样有效，此时 coordinator 会问人类，而不是自行推断。

## Task source and baseline

- Task source: `.agent/kanban.md` 的 Backlog 条目。coordinator 只读这一个来源，绝不从任务 ID 推断 tracker。
- Default baseline: `origin refs/heads/main`。coordinator 精确拉取这个远端与完整 ref，并记录它读到的提交 SHA。

## Project checks

- `npm test` - required，整库，Node 20，本地与 CI 一致。
- `npm run lint` - required，仅改动文件，同环境。
- CI job `unit` - required，merge request 提交所在的流水线。
- 某个 benchmark 脚本 - advisory，仅手动运行，开发者机器。

-->

## 任务启动

任务默认由人类创建。coordinator 只在人类显式授权时添加看板条目，并在任务记录存在后把该授权记入 journal 的 `## Decisions`。没有授权，先问人类。

1. 执行 skill 的 **Prepare** 契约（`references/prepare-phase.md`）：读声明的任务来源，并记录核验过的基线。两者都是只读的，且这些事实在任务记录存在前只在对话里报告。
2. 读 `.agent/kanban.md`，取选定的任务，Backlog -> WIP。
   若任务不在看板上且人类未授权 coordinator 添加，则问人类。
3. 创建 `.agent/tasks/{task}/`，从 skill 的 `assets/` 复制 `plan.md` 和 `journal.md` 模板，然后把 Prepare 汇总写进 `## Findings`。
4. 从 `task-workflow` skill 的 **Plan** 阶段进入。

## Skills

| Skill | 职责 |
|---|---|
| `task-workflow` | 整个受跟踪生命周期：Plan -> Execute -> Verify -> Submit -> Wrap-up。记忆维护、用户档案、handoff notes 都是它内部的引用。 |

通过宿主 agent 的 skill 机制按触发加载。完整规则在 skill 中。

---

## Overrides of task-workflow

<!-- 对 skill 默认值的偏离写在此确切标题下；skill 在应用这些默认值前会读取。上面的用户档案路径是一般声明 - 留在那里，不要在此重复。已有的项目自决事项，如记忆的存储与跟踪方式，仍由项目决定。允许写在这里的：仅项目记忆的准入门槛（`references/knowledge.md`，不含用户档案准入规则）、委派偏好（是否允许 subagent、改动文件数阈值）、更严格的任务入口默认值。其他一切 - 人类显式授权、阶段与轮次、preflight、角色输出与写权限契约、降级/untested 标注、宿主权限 - 仍以 skill 为准。未决的冲突是向人类提问，不是静默绕过。

- memory admission (project memory only): <fill in per project>
-->

<!-- 项目自定义：在下方添加项目特定的约定、环境说明、硬约束 -->
