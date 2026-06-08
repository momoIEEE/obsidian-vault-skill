---
trigger: vault-check
---

== {{title: 知识库全局体检}} ==

执行全局体检，扫描断链、图片缺失和孤立笔记。

执行步骤：
1. 运行 scripts/health_check.mjs（从 vault root 执行）
2. 脚本将扫描结果写入 _automation_errors.md，按章节分类：
   - ## 断链文档
   - ## 图片缺失
   - ## 孤立笔记
3. 读取 _automation_errors.md 并向用户报告问题摘要
4. git add -A && git commit -m "chore: 知识库体检 - 修复N个断链"