# Execute 阶段

在任务分支上按计划的复杂度等级实现已定稿的 `plan.md`，主动对齐项目编码规范并通过本地快速验证通道自检。

产物：项目代码与测试改动、`journal.md` 中的执行记录与验证证据，以及 `plan.md` 中勾选完成的任务项。`implementer` 角色绝不编辑 `.agent/` 任务记录 - 任务记录始终由 coordinator 维护。

## 步骤

1. **通过 Preflight 闸门（`SKILL.md`）。** 确认仓库状态正常、工作区无无关脏改动、已从对齐基线切出独立任务分支（如 `feat/{task-id}`），且 `plan.md` 标记为 `Status: final`（`L2`+ 已获人类计划确认）。未通过前绝不改代码。
2. **按复杂度等级调度实现角色：**
   - **`L1`（低复杂度）**：可由 coordinator 直接实现，或在需要隔离上下文时委派给 `implementer`（`references/roles.md`）。
   - **`L2`（中复杂度）**：将 `implementer` brief 连同定稿的 `plan.md`、相关 `## Findings`（含编码规范与可复用工具信息）及任务分支装载进隔离上下文执行。
   - **`L3` / `L4`（高复杂度 / 已拍板极高复杂度）**：委派给隔离的 `implementer`。当改动清单存在清晰的独立依赖波次或互不重叠的子模块时，coordinator 可按波次分阶段（或针对无交集文件集并行）调度多个 `implementer`，并在波次间核验集成状态。
   - *（宿主降级回退）*：若宿主无法或禁止创建隔离上下文，由 coordinator 按 `implementer` 契约执行，并在 `journal.md` 标注 `degraded`。
3. **主动对齐项目编码规范与既有公共抽象。** 编码前与编码过程中，主动参照已检索到的项目编码规范（`.agent/AGENTS.md`、风格指南、Linter/Formatter 配置及邻近代码惯例），优先复用仓库已有 helper / 工具模块，避免重复造轮子。
4. **按依赖顺序推进。** 严格按 `plan.md` 的 `depends:` 拓扑顺序实现，而非机械按编号顺序。每次 `implementer` 完成后上报已完成任务 ID（`T1`、`T2`…）、修改文件清单与检查命令结果；由 coordinator 在 `plan.md` 中勾选对应任务项。
5. **运行快速验证通道与计划测试。** 在结束 Execute 前，必须运行：
   - `plan.md` 点名的任务专属单测/回归测试；以及
   - 仓库存在的快速验证通道（`format` / `prettier`、`lint`、`build` / `typecheck`、快速 `test` 命令），在 Execute 内部即刻修干净排版、静态检查、编译/类型及测试报错，绝不把明显破损的代码甩给 Verify。
6. **写入 `journal.md`。** 向 `## Log` 追加本轮记录：完成的任务 ID、改动文件、运行的验证命令与结果（作为 Verify 的输入证据）及实现备注。

## 若发现计划假设不成立

立即停下，不要临场自由发挥绕过约束。退回 **Plan** 阶段：修订 `plan.md`，复核复杂度等级（若原 `L1` 任务暴露出跨模块耦合或单向门风险，按实上调为 `L2`+），按对应等级重新履行人类确认卡点并定稿后，再作为新一轮进入 Execute。

## 然后

进入 **Verify** 阶段（`references/verify-phase.md`）。
