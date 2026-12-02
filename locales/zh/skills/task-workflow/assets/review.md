# {任务标题} Review

> 由验证阶段（`references/verify-phase.md`）产出。产物：`review.md`。
> 在 `L1`/`L2` 上由 1 路隔离 `reviewer` 覆盖视角 A+B+C；在 `L3`/`L4` 上由
> 3 路并行隔离 `reviewer` subagent 分发（各领一个视角）。

<!-- 确切候选 SHA，尚未提交时为确切工作 diff 摘要。 -->
Revision: {候选 SHA | 确切工作 diff}

## 验收步骤

<!-- 每条验收步骤一行，对应 plan.md 的编号（视角 A）。 -->
- [ ] {n}. {步骤} - pass | fail | untested - {证据}

## 工程检查

<!-- 仓库快速验证通道（build/typecheck/test/lint/prettier）、项目声明检查与计划点名检查。
     缺失或失败的 required 检查阻塞 Wrap-up/Submit。 -->
- {检查名} - required | advisory - pass | fail | untested - {修订或 diff} - {证据}

## 多视角审查发现

<!-- 汇总去重自视角 A（bug/安全性）、视角 B（代码复用/简洁度与编码规范）、视角 C（执行效率）。
     无问题则写「无」。 -->
- [{bug/safety | standards | reuse/simplicity | efficiency}] `{path}:{line}` - {问题与修复方向}

## 计划缺口

<!-- 按字面无法验证的验收步骤，引用验收编号。 -->
- {n}. {步骤} - {为什么}

## 结论

{pass / fail} - {通过时：向人类呈交总审汇报与 Wrap-up 预览等待本地确认；失败时：退回 Implement 或 Plan}
