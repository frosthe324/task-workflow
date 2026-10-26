# Execute 阶段

实现定稿的计划。

产物：代码改动，外加 journal 条目。implementer 不写任务记录 - coordinator 写。

## 步骤

1. 确认 preflight 闸已通过（见 `SKILL.md`）。未通过则不要开始。
2. 决定：直接实现，还是担任 `implementer` 角色（`roles.md`）- 见 `SKILL.md` 的委派规则。小任务可由 coordinator 完成。
3. 实现计划的改动清单。
4. 运行计划指定的测试并捕获证据。
5. 在 journal 中记录：做了什么、改了什么、运行的测试及其结果（写入 `## Log`；那份证据是 Verify 要检查的）、以及与计划的任何偏离。

## 若计划被证明有误

停下。不要即兴发挥。回到 **Plan** 阶段，修订 `plan.md`，重新定稿，再重入 Execute。默默偏离计划的执行是无法验证的。

## 轮次

每次经过 Execute 都是一轮。向 journal 的 `## Log` 追加新块；不要覆盖先前的轮次。

## 然后

进入 Verify。