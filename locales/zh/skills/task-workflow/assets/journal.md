# {任务标题} Journal

> coordinator 的实时记录，也是续做锚点。
> 读 `## Status` 即可知道任务当前所处阶段。
> 走错方向与排查弯路也照实记录 - 弯路往往是最有价值的沉淀素材。

## Status

- Phase: {Plan | Implement | Verify | Wrap-up | Submit | In Review}
- 轮次: {N}
- Complexity: {L1 | L2 | L3 | L4 | pending}
- MR: {提交后的 Draft MR 链接，未提交则为 -}

## Decisions

<!-- 初始复杂度评估依据、后续复杂度升/降级记录、澄清敲定的决策与架构取舍，按时间顺序记录。 -->
- {yyyy-MM-dd} {决策} - {理由}

## Findings

<!-- Prepare 任务提取与基线对齐摘要、共享编码规范清单（按涉及语言的规范源与关键约束）、explorer 代码探索发现，以及 L3 规范/风险批判记录。 -->
{...}

## Pending verification / decisions

<!-- 任务进行中随时更新；永远不要丢失这个列表。中断交接时由 handoff notes 逐条对账。 -->
- [ ] {待验项：验什么、怎么验、卡在哪}
- [ ] {待决项}

## Log

<!-- 只追加，每轮一块。描述性文本遵循 SKILL.md 的文风规则。
     一条一点：结论在前，理由或证据在后。引用任务 ID（T1）与验收编号，
     不重复抄录计划或重放对话。保留确切命令、关键结果、测试证据与待办项；省略大段日志倾倒。
     如实记录 Re-entry 与 Dispatched，供 Verify 汇总输出 assets/task-summary.md。 -->
### {yyyy-MM-dd} 第 {N} 轮 — {Plan | Implement | Verify}

- Re-entry: {none | from <阶段> — <原因>}
- Dispatched: {none | <role> x<次数> (model: <已知模型或 host-default>)[, degraded]}
- Summary: {本轮做了什么；运行的测试及其结果；与计划的偏离}

## handoff notes

<!-- 会话在任务未完成时结束前写入。见 references/handoff-notes.md。 -->
