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

1. `~/.agents/user-profile.md` - 全局用户画像
2. `.agent/kanban.md` - 看板（当前工作状态）
3. `.agent/memory/MEMORY.md` - 项目判据
4. 本文件

## 任务启动

任务由人类在看板上创建。

1. 读 `.agent/kanban.md`，取选定的任务，Backlog -> WIP。
   若任务不在看板上，请人类补一条 - 不要自己加。
2. 创建 `.agent/tasks/{task}/`，从 skill 的 `assets/` 复制 `plan.md` 和 `journal.md` 模板。
3. 从 `task-workflow` skill 的 **Plan** 阶段进入。

## Skills

| Skill | 职责 |
|---|---|
| `task-workflow` | 整个受跟踪生命周期：Plan -> Execute -> Verify -> Submit -> Wrap-up。记忆维护、用户档案、handoff notes 都是它内部的引用。 |

通过宿主 agent 的 skill 机制按触发加载。完整规则在 skill 中。

---

<!-- 项目自定义：在下方添加项目特定的约定、环境说明、硬约束 -->