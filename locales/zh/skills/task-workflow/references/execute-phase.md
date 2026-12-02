# Execute 阶段

在任务分支上按复杂度等级实现定稿计划，遵循项目编码规范，并通过本地快速检查自检。

产物：项目代码改动，加上 `journal.md` 中的执行证据与 `plan.md` 中已勾选的任务项。`implementer` 角色绝不编辑 `.agent/` 任务记录 - 那些归 coordinator 所有。

## 步骤

1. **通过 Preflight（`SKILL.md`）。** 确认 VCS 状态、工作区干净、已从对齐的基线提交签出独立任务分支（如 `feat/{task-id}`），且 `plan.md` 标记为 `Status: final` - `L1` 自动定稿，`L2`/`L3` 记录了人类计划确认，`L4` 记录了人类架构拍板以及获批的计划/拆解。Preflight 未通过前绝不改代码。
2. **按复杂度等级调度：**
   - **`L1`（低）**：coordinator 可直接实现，或在上下文隔离有帮助时委派给隔离的 `implementer`（`references/roles.md`）。
   - **`L2`（中）**：把 `implementer` brief 连同定稿的 `plan.md`、相关 `## Findings`（含编码规范与可复用工具）与目标任务分支装载进隔离上下文。
   - **`L3` / `L4`（高 / 已获批的极高）**：委派给隔离的 `implementer`。当改动清单存在明显独立的依赖波次或互不重叠的子系统时，coordinator 可调度串行的波次运行（或在互不重叠的文件集上并行运行），并在波次之间核验集成结果。
   - *（宿主回退）*：若隔离委派不可用或被禁止，coordinator 按 `implementer` 契约执行，并在 `journal.md` 记为 `degraded`。
3. **对齐项目编码规范与既有抽象。** 编码前与编码过程中，主动参照已发现的编码约定（`.agent/AGENTS.md`、风格指南、linter/formatter 配置、邻近代码写法），并复用仓库既有 helper/工具，而不是重复实现逻辑。
4. **按依赖顺序实现。** 遵循 `plan.md` 中的 `depends:` 边，而不是 ID 顺序。每次 `implementer` 运行都上报已完成的任务 ID（`T1`、`T2`…）、改动文件与确切的检查输出；由 coordinator 在 `plan.md` 中勾选已完成项。
5. **运行快速验证通道与计划测试。** 结束 Execute 前必须运行：
   - `plan.md` 点名的任务专属单测/回归测试；以及
   - 仓库可用的快速验证通道（`format` / `prettier`、`lint`、`build` / `typecheck`、快速 `test` 目标），把格式、lint、编译与测试回归就在 Execute 内部修干净，绝不把破损代码交给 Verify。
6. **写入 `journal.md`。** 在 `## Log` 下追加本轮记录：已完成的任务 ID、改动文件、确切的验证命令与结果（作为 Verify 的原始证据），以及任何实现备注。

## 若发现计划本身有误

停下。不要在破损假设或冲突约束周围即兴发挥。退回 **Plan**：更新 `plan.md`，重评复杂度（若 `L1` 任务暴露出 `L2`+ 耦合或风险则上调），按复杂度卡点要求取得人类确认，重新定稿，再作为新一轮重入 Execute。

## 然后

直接进入 **Verify**（`references/verify-phase.md`）。
