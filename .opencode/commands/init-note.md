---
trigger: init-note
arg: $FILE
---

== {{title: 单文件入网}} ==

对指定文件执行入网操作，将其整合进知识库双链网络。

目标文件：$FILE

执行步骤：
1. 读取文件内容
2. 补全或补全 frontmatter（title/date/domain/status/tags）
   - 保留已有字段，仅补充缺失项
   - tags 由 LLM 语义提取，2-5 个小写中横线格式标签
3. 读取 global_index.json，查找与本文件语义相关的 2-5 个候选文档
4. 在正文中首次出现相关关键词的位置插入 [[target|keyword]] 双链
   - 严格跳过 frontmatter、代码块、已有 ![[ ]] 区域
   - 若正文找不到关键词，在文末追加 "## 相关笔记" 列表
5. 写入修改后的文件
6. git add -A && git commit -m "feat: 并入知识库 - $FILE_FILENAME"
== 不使用 Hook，直接执行。 ==