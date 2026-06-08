# AGENTS.md — obsidian-vault-skill

## Project Overview

OpenCode Skill 项目：将普通 Markdown 知识库一键改造为 Karpathy 风格的 Obsidian 双链知识库。
核心 spec 见 `prompt.txt.txt`。

## Architecture

- **双引擎分工**：Node.js (.mjs) 脚本处理确定性/正则操作；LLM (opencode) 逐文件处理语义操作，严格防溢出。
- **8 步流水线**：pre-check → 修图引用 → 生成全局索引 → 逐文件生成 frontmatter → 生成链接候选 → 逐文件插入正文双链 → 跨域桥接 → MOC/看板。
- **global_index.json**：轻量级索引（path/title/domain），所有 LLM 批次操作的上下文基础，替代读取全量文件。

## Conventions

### Git
- 每次批量操作后自动 `git add -A && git commit`。
- Commit message 格式：`feat: 并入知识库 - 文档名` / `chore: 知识库体检 - 修复N个断链` / `chore: 批量补充 frontmatter (10篇)`。

### Frontmatter Schema
```yaml
title: 一级标题或文件名
date: 文件修改时间或当前日期
domain: 所在目录名
status: draft | active | mature
tags: [小写中横线格式, 如 system-design]
```

### 正文双链插入规则
- **优先**：在正文第一次出现 anchor_text 的位置替换为 `[[target|anchor_text]]`。
- **降级**：正文找不到时，文末追加 `## 相关笔记` 列表。
- **禁止**：链接堆砌在文末；跳过 frontmatter、代码块、已有 `![[]]` 区域。

### 错误日志
- 统一写入根目录 `_automation_errors.md`，按 `## 图片缺失` / `## 断链文档` / `## 孤立笔记` 分章节。

### MOC / 看板
- 严禁硬编码文档列表，必须使用 Dataview / DataviewJS 动态渲染。
- 看板 `index.md` 使用 HTML div+class 卡片布局，样式由 `.obsidian/snippets/dashboard.css` 提供。

## Scripts

| 脚本 | 职责 |
|---|---|
| `step0_pre_check.mjs` | 检查 dataview 插件，要求用户备份确认 |
| `step1_fix_images.mjs` | 统一图片引用为 `![[]]` 格式 |
| `step2_generate_index.mjs` | 生成 global_index.json |
| `step7_generate_mocs.mjs` | 生成目录 MOC + 看板 index.md |
| `step8_deploy_config.mjs` | 部署 CSS + 注册 opencode commands |
| `health_check.mjs` | 全局体检（断链/图片缺失/孤立笔记） |

## Commands (opencode)

| Command | 触发方式 | 作用 |
|---|---|---|
| `init-note` | 主动触发 | 单文件入网：补全 frontmatter + 插入正文双链 → auto commit |
| `vault-check` | 主动触发 | 全局体检：执行 health_check.mjs → 写入 _automation_errors.md → auto commit |
| `init-vault` | 主动触发 | 完整 8 步初始化流水线 |

## LLM Batch Constraints

- Frontmatter：逐文件处理，每 10 篇 commit 一次。
- 链接候选：每批 ~30 篇索引信息喂给 LLM，生成 link_candidates.json。
- 正文插入：逐文件处理，每 10 篇 commit 一次。
- Markdown 代码块内禁止用 `#` 写标题（防外层格式溢出）。

## Setup

- 依赖 Obsidian Dataview 插件（step0 会检查）。
- 图片统一存放在 `附件/images/` 目录。
- Node.js >= 18（ESM modules，.mjs 扩展名）。
