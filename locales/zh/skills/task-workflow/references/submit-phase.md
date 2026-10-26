# Submit 阶段

发布已验证的工作，交给人类评审。

仅在 Verify 通过**且人类决定继续**后进入。

## 步骤

1. 在任务分支上 commit 本次改动。
2. 把分支 push 到远端。
3. 开一个 merge request（GitLab 用 `glab` 或等价工具），填好 Overview：改了什么、为什么、如何验证，以及验收结果的链接。
4. 把 merge-request 链接记入 journal - 它是随后等待期的续做锚点 - 并把看板条目移到 **In Review**。

## 然后

任务进入 **In Review** - 一个由人类评审拥有的异步状态。工作流不在其上阻塞。当人类报告 merge request 已批准或已合并时，运行 Wrap-up。