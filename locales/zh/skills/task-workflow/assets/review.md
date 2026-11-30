# {任务标题} Review

> 由验证阶段（`references/verify-phase.md`）产出。产物：`review.md`。

<!-- 确切候选 SHA，尚未提交时为确切工作 diff 摘要。 -->
Revision: {候选 SHA | 确切工作 diff}

## 验收步骤

<!-- 每条验收步骤一行，对应 plan.md 的编号。 -->
- [ ] {n}. {步骤} - pass | fail | untested - <证据>

## 工程检查

<!-- 每个点名检查一行 - 项目声明的或计划点名的。缺失或失败的 required 检查阻塞 Wrap-up/Submit；
     advisory 结果绝不代替验收结论。 -->
- {检查名} - required | advisory - pass | fail | untested - {修订或 diff} - {证据}

## 代码问题

- {path}:{line} - {问题}

## 计划缺口

<!-- 按字面无法验证的验收步骤，引用验收编号。 -->
- {n}. {步骤} - {为什么}

## 结论

{pass / fail} - {通过时：向人类呈交总审汇报与 Wrap-up 预览等待本地确认；失败时：退回 Plan 或 Execute}
