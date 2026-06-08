---
trigger: init-vault
---

== {{title: 知识库完整初始化}} ==

加载 obsidian-vault skill 并按 8 步流水线顺序执行知识库初始化。

执行方式：
- Steps 0, 1, 2, 7, 8：执行对应的 .mjs 脚本
- Steps 3, 5：逐文件调用 LLM（frontmatter / 双链插入）
- Steps 4, 6：分批调用 LLM 生成链接候选

完成后执行 git add -A && git commit -m "feat: 知识库初始化完成"