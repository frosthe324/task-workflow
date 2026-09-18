## 基于任务的 Agent 编码工作流

任务按项目组织在 `.agent/tasks/` 下。看板 `.agent/kanban.md` 追踪
Backlog、WIP 和近期 Completed。经验在任务收尾时提炼到
`.agent/memory/`。用户层面的偏好全局存放在 `~/.agents/user-profile.md`。

### 目录布局

    .agent/
    ├── kanban.md               # 项目看板 (Backlog + WIP + Completed)
    ├── tasks/                      # 活跃任务
    │   ├── {jira-id title}/        # 或 {yyyy-mm-dd title}（无 Jira）
    │   │   ├── plan.md             # 计划、改动清单、验证
    │   │   ├── journal.md          # 原始观测、失败、弯路
    │   │   └── handoff.md          # 交接信（由 handoff skill 产出）
    │   └── completed/              # 已归档任务
    │       └── index.md            # 完整已完成任务历史
    └── memory/
        ├── MEMORY.md               # 判据索引（检索入口）
        └── {yyyy-MM-dd} {entry}.md # case 文件（证据）

### 全局资源

- `~/.agents/agent-workflow/skills/` — 共享 skills (wrap-up, handoff, memory-curation, user-profile)
- `~/.agents/agent-workflow/templates/` — 项目脚手架模板
- `~/.agents/user-profile.md` — 全局用户画像（跨项目）

### 任务生命周期

**启动：**
1. 读 `.agent/kanban.md` — 检查 Backlog 和 WIP
2. 如果任务在 Backlog → 移到 WIP；如果是新任务 → 在 WIP 新增条目
3. `mkdir -p .agent/tasks/{jira-id title}/`（无 Jira 时用 `{yyyy-mm-dd title}`）
4. 从 `~/.agents/agent-workflow/templates/` 复制 `plan.md` 和 `journal.md`
5. 写 `plan.md`：目标、计划、验证方式
6. 读 `~/.agents/user-profile.md` 和 `.agent/memory/MEMORY.md`

**进行中：**
- 往 `journal.md` 追加原始观测（现象、失败、弯路）
- 不要判断观测够不够格进 memory — 那是 wrap-up 的事
- 不要在任务进行中启动 `wrap-up`、`handoff` 或 `memory-curation`

**会话中断（任务未完）：**
- 调用 `handoff` skill 产出 `handoff.md` — 总结本次会话发生了什么
  让下一个 agent 能快速了解进度并继续
- `handoff` 独立于 `wrap-up`；它只写信，不做分流

**收尾（任务完成）：**
- 调用 `wrap-up` skill 提炼值得记的信息，分流到项目 memory
  （`memory-curation` skill）或用户画像（`user-profile` skill），
  归档任务到 `.agent/tasks/completed/`，更新看板（WIP → Completed）+ 已完成索引

### Skills

| Skill          | 职责                                         | 何时使用                        |
| -------------- | -------------------------------------------- | ------------------------------- |
| handoff        | 会话中断：定基线 + 读 journal + 写 handoff.md | 会话结束但任务未完             |
| wrap-up        | 任务完成：journal → 分流 → memory + profile → 归档 → 看板 | 任务已验证并完成        |
| memory-curation | Case 格式、准入、查重、体检                  | 由 wrap-up 委托，或独立写入/检索 |
| user-profile   | 全局用户画像维护                              | 由 wrap-up 委托，或用户说"记下我的偏好" |

Skills 在 `~/.agents/agent-workflow/skills/{name}/SKILL.md`。按触发加载；不要在这里复制它们的规则。

### 关键行为规则

- **memory 只在收尾时做。** 批量回看才看得出跨观测的模式；逐条即时写产空话判据。
- **journal 不入库。** handoff 的"未验"段必须与 journal 的"待验/待决"清单逐条对账 — 漏一条就永久丢失。
- **不要补写稀疏 journal。** 从补写内容提炼 case 产出虚假证据 — 比不写更糟。
- **看板由人和 agent 共同维护。** agent 在任务启动时移 Backlog → WIP，收尾时移 WIP → Completed。
- **靠目录移动归档**，不用状态行。`ls .agent/tasks/` 只显示活跃任务。

### 在新项目中采纳

    cp -r ~/.agents/agent-workflow/templates/* .agent/
    # 编辑 .agent/AGENTS.md — 填入项目名，添加项目特定约定
