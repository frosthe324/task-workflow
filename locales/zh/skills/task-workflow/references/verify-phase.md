# Verify 阶段

对照计划独立验证实现。

产物：`review.md`。

## 步骤

1. 决定：担任 `reviewer` 角色（`roles.md`），还是自审。reviewer 必须独立 - 若 coordinator 或 implementer 评审自己的工作，在 journal 条目中标注**降级（没有独立 reviewer）**。
   琐碎改动（文档、笔误）可跳过独立评审，但必须带此标注。
2. 把定稿的 `plan.md`、改动文件或 diff、implementer 的证据交给 reviewer。不要给它 implementer 的推理。每条验收步骤都注明了验证方式与预期结果 - reviewer 据此判定，而不是对照 implementer 的摘要。
3. 按下方契约写 `review.md`。

## `review.md` 契约

对计划中的**每一条**验收步骤，一行，保留其编号以便映射回计划：

    - [ ] <n>. <步骤> - pass | fail | untested - <证据>

`untested` 不算 pass。然后：

- **代码问题** - bug、安全、坏味，带路径与行号。
- **计划缺口** - 按字面无法验证的验收步骤，引用验收编号。缺口是计划缺陷，不是实现缺陷。

## 失败时

`fail` 不会自动回到 Execute。决定最早需要修订的阶段：

- 代码错 -> **Execute**；
- 验收标准错 -> **Plan**。

从那里作为新一轮重入。不要硬编码"回到 Execute"。

## 然后

所有验收步骤通过、且无计划缺口 -> Submit。
