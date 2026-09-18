# {项目名} Agent 工作流

本项目使用基于任务的 agent 编码工作流。行为规则和 skill 用法在全局提示词或 `/workflow` slash command 中。操作规则在各 skill 的 SKILL.md 中。本文件声明项目特定的结构和约定。

## 目录结构

```
.agent/
├── kanban.md               # 项目看板 (Backlog + WIP + Completed)
├── tasks/                  # 进行中的任务
│   ├── {jira-id title}/    # 或 {yyyy-mm-dd title} (无 Jira)
│   │   ├── plan.md
│   │   ├── journal.md
│   │   └── handoff.md
│   └── completed/          # 已归档任务
│       └── index.md        # 完整已完成任务历史
└── memory/                 # 项目记忆库
    ├── MEMORY.md           # 判据索引（检索入口）
    └── {yyyy-MM-dd} {entry}.md  # case 文件
```

## 开始前先读

1. `~/.agents/user-profile.md` - 全局用户画像
2. `.agent/kanban.md` - 项目看板（当前工作状态）
3. `.agent/memory/MEMORY.md` - 项目判据索引
4. 本文件

## 任务启动

1. 读 `.agent/kanban.md` — 检查 Backlog 和 WIP
2. 如果任务在 Backlog → 移到 WIP 段
   如果是新任务（不在看板里）→ 在 WIP 段新增条目
3. `mkdir -p .agent/tasks/{jira-id title}/`
4. 从 `~/.agents/agent-workflow/templates/` 复制 `plan.md` 和 `journal.md`
5. 写 `plan.md`：目标、计划、验证方式

## Skills

| Skill | 职责 |
|---|---|
| `wrap-up` | 任务完成：journal → 分流 → memory + profile → 归档 → 更新看板 |
| `handoff` | 会话中断：定基线 + 读 journal + 写 handoff.md |
| `memory-curation` | Case 格式、准入、查重、体检 |
| `user-profile` | 全局用户画像维护 |

通过宿主 agent 的 skill 机制按触发加载。完整规则在各 SKILL.md 中。

---

<!-- 项目自定义：在下方添加项目特定的约定、环境说明、硬约束 -->
