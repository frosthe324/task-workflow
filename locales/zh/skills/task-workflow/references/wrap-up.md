# Wrap-up 阶段

将任务产生的内容提炼到长期存储，然后归档。

输入：`plan.md`、`journal.md`、`review.md`。输出：记忆案例 + 索引更新，`.agent/AGENTS.md` 声明了档案时更新用户档案，任务移入 `completed/`，看板与 completed 索引更新。

## 清单

### 1. 建立基线

    git log --oneline -5 && git status --short     # 非 git：记录当前 VCS 状态

不可跳过，也不能用会话开始时的快照代替 - 那个不是实时的。

### 2. 通读 `journal.md`

不要凭记忆总结。具体细节（数字、版本、症状序列）正是判断之所以有分量的原因，而回忆无法还原它们。

### 3. 逐项分流

| journal 里有什么 | 归到哪里 |
|---|---|
| 可复用的跨任务判断、权衡、方法 | `.agent/memory/` 案例 -> `references/knowledge.md` |
| 与用户相关但与项目无关的偏好 | 用户档案（路径在 `.agent/AGENTS.md` 中声明）-> `references/user-profile.md` |
| 仅对本任务有效的临时约定 | 留在 journal |
| 代码结构、改了哪些文件、VCS 历史 | 哪里都不去 - 仓库自己会记住 |

问：三个月后，在类似情况下，这条会改变第一步动作吗？不会就别写。

案例候选先对照 `MEMORY.md` 查重，并抑制单实例判断（留在 journal）- 规则见 `references/knowledge.md`。

### 4. 写记忆案例 -> `references/knowledge.md`

按该引用的写作格式，同批次更新 `MEMORY.md`，并运行其自检确认两层同步。

### 5. 更新用户档案 -> `references/user-profile.md`

仅当 `.agent/AGENTS.md` 声明了档案路径时。未声明或仍是占位符：干净地跳过这一步，在 journal 中记下这次跳过 - 绝不创建档案文件，绝不猜位置，也绝不因此阻塞归档。

### 6. 归档

    mv ".agent/tasks/{task}" ".agent/tasks/completed/{task}"

完成状态由**目录位置**表达，不是状态行。移动后检查是否还有文件指向旧路径：

    rg -n "tasks/{task}" --type md . | rg -v "tasks/completed/"

### 7. 更新看板 + completed 索引

1. 从 `.agent/kanban.md` 的 `In Review`（或 `WIP`）段移除该任务。
2. 加到 Completed 段顶部：`- [x] {jira-id} {title} - {yyyy-MM-dd}`。
3. Completed 段裁剪到 5 条；其余在 completed 索引里。
4. 追加到 `.agent/tasks/completed/index.md`：
   `- [x] {jira-id} {title} - {yyyy-MM-dd} - `completed/{jira-id title}/``

若任务从未上过看板，跳过看板更新，但仍更新索引。

### journal 稀疏时

不要回填。回填的 journal 看似完整、实则已被扭曲；从中提炼会产生伪造证据的案例。跳过分流和案例，仅归档，并注明本轮过程记录不足。
