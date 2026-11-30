# Submit 阶段

发布已验证的工作，或先将其留在本地，再交给人类评审。

仅在 Verify 通过**且人类决定继续**后进入。Verify 通过不等于发布授权：授权属于人类，且一次授权可以覆盖一批已言明的动作 - commit、push、draft MR - 而不必逐步批准。

## 请求授权之前

只核对真正卡住决定的因素。无关的未决项留在原处：

1. 每条既有验收仍然成立 - Verify 之后没有改动。
2. 无计划缺口，且 `## Pending verification / decisions` 中没有影响 Verify 或本次授权范围的事项。
3. 每个 **required** 工程检查均已通过；`advisory` 结果只记录，不作替代。
4. commit 范围里不会夹带无关改动。

既不影响证据、也不影响范围的事项不阻塞这次请求：记下来，继续。请求授权本身也不是需要清掉的缺陷 - 它就是下一步。

然后说明你要请求的范围：

- 改动将发布到的 base 或目标分支；
- 任务分支上已有的 commit；
- 确切的已验证 diff；
- 是否包含 push 与 merge request，以及该 merge request 是否为 draft。

对尚未 commit 的候选不报任何 SHA - 它还不存在；续做或已 commit 的任务则报已有的 SHA。发布范围就是这个 base 与这个 diff 之间，且属于授权的一部分：超出范围的工作不在覆盖之内。

## 此后，两条轨道都先做：commit 已验证的 diff

若已验证的 diff 尚未 commit，现在就在任务分支上 commit - 只提交这份 diff，别的都不要。项目要求的 `CHANGELOG.md` 记录属于这份 diff，且已在 Verify 中验证过；绝不在 Verify 之后追加。

然后读取实际产生的 commit，并在 journal 中记录：提交后的 SHA、它所基于的 base、以及仍被搁置的步骤（push、merge request、tracker、CI）。确认发布范围 - base 到该 SHA - 就是 Verify 通过的那份 diff。若不是，停下并回到 Verify。

## 轨道 A - 仅本地搁置（不 push）

人类可以只授权本地 commit 并就此停下。这是合法的 Submit 结果，不是失败：

- 上面那次 commit 就是终点：不 push、不开 merge request、不调用远端 CI、不写 tracker。看板**不**移到 `In Review`，而是留在 `WIP` 并记下搁置。本地工作绝不呈现为"评审中"。
- 从搁置继续：取一份新鲜快照，确认权威修订仍是记录下来的已验证 SHA，且不重复 commit。从搁置转为发布需要**新的、显式**授权 - 仅本地的批准不会自动长成发布授权。
- 与该 SHA 相比发生实质变化的内容，先回到 Verify，并回到最早需要修订的阶段 - 绝不直接发布。

## 轨道 B - 已授权发布

内容未变的续做不是新决策：若分支尖端、diff 与记录下来的 SHA 仍一致，且授权已覆盖该范围，就从记录的步骤继续，不必再问。

1. 确认记录下来的 SHA 仍是分支尖端。若分支已越过授权范围 - 因他处 push 或之后的本地 commit - 这些额外 commit 不在批准之内：停下并询问。绝不用旧批准发布额外的工作；新范围需要自己的授权，若其内容有实质变化，还需要自己的 Verify。
2. push 分支 - 仅当授权包含 push，且只推授权发布范围内的 commit。
3. 开 merge request（GitLab 用 `glab` 或等价工具），在宿主或客户端支持时**默认 draft**，并在创建时就带上 Overview：改了什么、为什么、如何验证，以及验收结果。不要用只覆盖 draft 的批准去发布非 draft 的 merge request，也绝不自行置为 ready、批准或合并。若宿主或客户端无法创建 draft，而批准只覆盖 draft，则在开 ready merge request 之前停下并询问人类。
4. 在移动看板条目**之前**把 merge-request 链接记入 journal - 该链接是随后等待期的续做锚点。然后把看板条目移到 **In Review**。

## CI（存在时）

CI 是可选的、可移植的契约：只读状态，不做集成。读 CI 是对已发布候选的事后观察 - 不是 Submit 前的证据。

- 只读已知的 merge request 与已知的 commit。诚实报告状态：未知就是未知，pending 就是 pending，绝不说"绿"。
- 只取最小证据 - 失败的 job 与其日志，而不是整条流水线转储。
- 给等待设时限。结果不来就把状态交给人类，而不是无限等待或猜测。
- 绿流水线不会追溯性地替代 Verify 从未运行的必需工程检查。只有项目或计划已批准、且针对候选 commit 运行的测试才算 Verify 证据 - 单看 CI 不算。
- retry、修复或重新 push 需要新的显式人类批准与有限上限 - 例如每次授权跟进最多三轮修复。每轮都重入对应阶段：代码修在 Execute，标准修在 Plan，然后 Verify 与发布重新授权。到达上限就停下并报告 - 不要为绕过它而扩大范围。

## Tracker（存在时）

- 只在 merge request 存在之后提出状态流转，且只从 tracker 实际提供的状态中选择。不要猜状态名。
- 写 tracker 是外部写：需要点名该写入的显式授权。发布批准不隐含它。

## 然后

- 轨道 B：任务进入 **In Review** - 由人类评审拥有的异步状态。工作流不在其上阻塞。当人类报告 merge request 已批准或已合并时，运行 Wrap-up。
- 轨道 A：任务留在 `WIP` 并记录搁置的步骤，直到人类授权下一步。搁置既不是评审结果，也不是收尾。
