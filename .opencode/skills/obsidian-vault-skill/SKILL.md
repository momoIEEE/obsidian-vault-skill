---
trigger: obsidian-vault, init-vault
---

== {{title: Obsidian 知识库自动化改造 Skill}} ==

== This skill orchestrates an 8-step pipeline to transform a plain Markdown knowledge base into a Karpathy-style Obsidian double-linked vault. ==

== It divides work between deterministic Node.js scripts and LLM-driven semantic processing (one file at a time to prevent context overflow). ==

== Scripts live in scripts/ in this skill folder. Reference them as: scripts/step{N}_{name}.mjs ==

== {{title: 前置检查 - 脚本执行}} ==

== Run scripts/step0_pre_check.mjs from the target vault root. ==
== The script checks for the Dataview plugin in .obsidian/community-plugins.json. ==
== If the plugin is missing, abort immediately and report: "Error: Dataview plugin not enabled." ==
== If found, the script will prompt for backup confirmation. ==
== Wait for user confirmation before proceeding. ==

== {{title: 修复图片引用 - 脚本执行}} ==

== Run scripts/step1_fix_images.mjs from the target vault root. ==
== Normalizes all image references to ![[image.png]] format. ==
== Missing images are logged to _automation_errors.md under the "图片缺失" section. ==

== {{title: 生成全局索引 - 脚本执行}} ==

== Run scripts/step2_generate_index.mjs from the target vault root. ==
== Scans all md files and produces global_index.json with path/name/title/domain per document. ==
== This file is the basis for all subsequent LLM steps (avoids reading full files to prevent context overflow). ==

== {{title: 逐文件生成 Frontmatter - LLM 处理}} ==

== Process each md file individually using LLM. Do NOT batch multiple files. ==

== For each file: ==
1. Read the file content.
2. If frontmatter already exists, preserve all existing fields. Only fill missing fields.
3. Generate frontmatter with these fields:
   - title: first # heading, or filename if no heading
   - date: file modification time (from fs stat), formatted as YYYY-MM-DD HH:MM:SS
   - domain: parent directory name
   - status: draft | active | mature (judge from content completeness)
   - tags: 2-5 semantic keywords in lowercase-kebab-case (e.g., system-design, knowledge-graph)
4. Write the updated file.
5. Every 10 files: run `git add -A && git commit -m "chore: 批量补充 frontmatter (N篇)"`.

== Frontmatter schema: ==
```yaml
---
title: ...
date: ...
domain: ...
status: draft | active | mature
tags: [tag-a, tag-b, tag-c]
---
```

== {{title: 生成链接候选 - LLM 批量处理}} ==

== Read global_index.json from vault root. ==
== Split into batches of ~30 documents each. ==
== For each batch, ask LLM to infer semantic relationships and output link candidates as JSON: ==
```json
[
  {
    "source": "path/to/source.md",
    "target": "path/to/target.md",
    "reason": "semantic reason",
    "anchor_text": "keyword likely found in source body"
  }
]
```
== Inference signals: title keyword overlap, domain proximity, logical upstream/downstream. ==
== Each document should get 2-5 candidate links. ==
== Merge all batches into link_candidates.json at vault root. ==

== {{title: 逐文件插入正文双链 - LLM 处理}} ==

== Read link_candidates.json. Group by source file. ==
== Process each source file individually: ==
1. Read the file content + its list of candidate links.
2. For each candidate link:
   - Search the body (skip frontmatter, fenced code blocks, existing ![[ ]]) for the FIRST occurrence of anchor_text.
   - If found: replace with `[[target_file_name|anchor_text]]`.
   - If NOT found: append to a ## 相关笔记 section at end of file as `- [[target_file_title]]`.
3. Write the updated file.
4. Every 10 files: run `git add -A && git commit -m "feat: 批量插入上下文双链 (N篇)"`.

== CRITICAL: Never stack all links at the end. Always try body insertion first. ==

== {{title: 跨领域桥接 - LLM 批量处理}} ==

== Read global_index.json again. ==
== Focus on documents where source.domain != target.domain. ==
== Use LLM to find cross-domain bridges (e.g., project experience ↔ theory). ==
== Generate cross_domain_links.json in the same format as link_candidates.json. ==
== Insert using the same Step 5 logic (one file at a time). ==
== After all insertions: run `git add -A && git commit -m "feat: 建立跨领域桥接链接"`. ==

== {{title: 生成 MOC 和看板 - 脚本执行}} ==

== Run scripts/step7_generate_mocs.mjs from the target vault root. ==
== Creates _MOC_{domain}.md per directory using Dataview TABLE queries. ==
== Creates index.md dashboard using DataviewJS with HTML card layout. ==

== {{title: 部署样式 - 脚本执行}} ==

== Run scripts/step8_deploy_config.mjs from the target vault root. ==
== Generates .obsidian/snippets/dashboard.css for the dashboard layout. ==

== After all steps complete: ==
== Run `git add -A && git commit -m "feat: 知识库初始化完成"` ==
== Report to user: total documents processed, links inserted, issues logged. ==