# Implement 阶段

在任务分支上按复杂度等级实现定稿计划，遵循 coordinator 分发的共享编码规范清单，并在交给 Verify 前通过完成硬门控确认。

产物：项目代码改动，加上 `journal.md` 中的执行证据与 `plan.md` 中已勾选的任务项。`implementer` 角色绝不编辑 `.agent/` 任务记录 - 那些归 coordinator 所有。

## 步骤

1. **通过 Implement 入口闸门（以下全部成立前绝不修改项目代码）：**
   - **存在 VCS** - 工作目录是仓库吗？不是则跳过下方工作区与分支检查，并在改代码前先与人类确认。
   - **工作区干净** - 没有无关的未提交改动（`.agent/` 下的未跟踪任务文件在被 gitignore 时可忽略；若被跟踪，则保持提交范围收敛）。绝不在脏的项目文件上强行切分支。
   - **独立任务分支就位** - 从已对齐的基线提交创建或签出任务分支（如 `feat/{task-id}`）。除非人类显式要求，绝不把任务代码提交到 `master`/`main`。
   - **计划已定稿** - `plan.md` 已填写 `L1`–`L3` 的 `Complexity` 等级且标记为 `Status: final`（无歧义 `L1` 自动定稿；`L2`/`L3` 记录了人类计划确认）。`L4` 任务绝不直接进入 Implement - 必须先在 Plan 中降低复杂度至 `L1`–`L3` 或拆分为 `L1`–`L3` 子任务。
2. **按复杂度等级调度（分发共享编码规范清单）：**
   向 `implementer` 传入定稿的 `plan.md`、目标任务分支，以及 `journal.md` `## Findings` 中冻结的**编码规范清单**与可复用工具，确保 `implementer` 与 Verify 阶段的 `reviewer` 对齐同一份规范来源：
   - **`L1`（低）**：coordinator 可直接实现，或在上下文隔离有帮助时委派给隔离的 `implementer`（`references/roles.md`）。
   - **`L2`（中）**：把 `implementer` brief 连同定稿的 `plan.md`、相关 `## Findings`（共享编码规范清单、可复用工具与快速检查命令）与目标任务分支装载进隔离上下文。
   - **`L3`（高）**：委派给隔离的 `implementer`。当改动清单存在明显独立的依赖波次或互不重叠的子系统时，coordinator 可调度串行的波次运行（或在互不重叠的文件集上并行运行），并在波次之间核验集成结果。
   - *（宿主回退）*：若隔离委派不可用或被禁止，coordinator 按 `implementer` 契约实现，并在 `journal.md` 记为 `degraded`。
3. **对齐分发的编码规范与既有抽象。** 编码前与编码过程中，遵循 coordinator 分发的共享编码规范清单（按需查阅引用的风格文档/配置），并复用仓库既有 helper/工具，而不是重复实现逻辑。
4. **按依赖顺序实现。** 遵循 `plan.md` 中的 `depends:` 边，而不是 ID 顺序。每次 `implementer` 运行都上报已完成的任务 ID（`T1`、`T2`…）、改动文件与确切的门控输出；由 coordinator 在 `plan.md` 中勾选已完成项。
5. **通过完成硬门控（结束 Implement 前不可跳过的确认）。** 在宣告实现完成或回传 coordinator 前，`implementer` 必须针对当前 diff 逐项执行全部适用通道并给出确切命令证据：
   - **格式检查**（`format` / `prettier` 等）、**`lint`**、**`build` / `typecheck`**、**`test`**（`plan.md` 点名的回归测试 + 仓库快速测试目标），以及项目声明的其他检查（如有）。
   - **失败禁止交差**：在 Implement 内部修清格式、lint、编译或测试失败并重跑至通过；若因计划假设有误或环境不可用卡死，停下并显式上报 `blocked`，绝不把破损代码交给 Verify。
   - **如实逐项汇报**：仓库未配置的通道标 `not configured`，缺少工具/环境的标 `untested (reason)` - 绝不静默省略，也绝不凭记忆声称通过。
6. **写入 `journal.md`。** 在 `## Log` 下追加本轮记录：标注 `Re-entry`（`none`，或返工时的来源阶段与原因）、`Dispatched` 角色人次与模型（已知模型 ID 或 `host-default`；回退时标 `degraded`）、已完成的任务 ID、改动文件、逐通道的完成门控命令与结果（作为 Verify 的原始证据），以及任何实现备注。

## 若发现计划本身有误

停下。不要在破损假设或冲突约束周围即兴发挥。退回 **Plan**：更新 `plan.md`，重评复杂度（若 `L1` 任务暴露出 `L2`+ 耦合或风险则上调），按复杂度卡点要求取得人类确认，重新定稿，再作为新一轮重入 Implement。

## 然后

直接进入 **Verify**（`references/verify-phase.md`）。
