# Podcast to Obsidian Skill 设计文档

**日期**: 2026-05-23
**状态**: 已确认，已实现

## 概述

一个 Claude Code Skill，输入播客链接，自动生成 Obsidian 格式的知识库文档。流程为：下载音频 → ASR 转录 → Claude 知识提取 → 生成结构化 MD 文件。

## 需求

- **输入**: 播客链接（YouTube、小宇宙、Apple Podcasts、Spotify 等）
- **输出**: Obsidian 知识库文件（总纲 + 知识点文件，支持双向链接和图谱视图）
- **约束**: 全本地运行，ASR 模型本地部署，不依赖付费 API

## 整体流程

```
用户输入播客链接
    │
    ▼
Step 1: 验证链接 — 检查 yt-dlp 是否支持，不支持则提示手动下载
    │
    ▼
Step 2: 下载音频 — yt-dlp -x --audio-format wav <url>
    │                              保存到 ~/.cache/podcast-skills/
    │
    ▼
Step 3: 音频格式转换 — ffmpeg 转为 16-bit WAV 16kHz 单声道
    │
    ▼
Step 4: ASR 转录 — whisper.cpp（从源码构建，Metal GPU 加速）
    │              模型: ggml-medium.bin（~1.5GB）
    │              输出: 纯文本 + 时间戳
    │
    ▼
Step 5: 知识提取 — Claude 分析完整转录稿
    │              识别核心知识点（3-20 个）
    │              分析知识点之间的逻辑关系
    │              为每个知识点打标签
    │              提取播客元信息
    │
    ▼
Step 6: 生成 Obsidian 文件 — 写入 vault 目录
    │                         总纲 + 知识点文件
    │
    ▼
清理临时音频文件
```

## 技术选型

### ASR 引擎

| 引擎 | 模型 | 说明 |
|------|------|------|
| whisper.cpp（已选） | ggml-medium.bin (~1.5GB) | 从源码构建，Metal GPU 加速，Apple Silicon 优化，通用多语种支持 |

whisper.cpp 构建方式：
- `git clone https://github.com/ggml-org/whisper.cpp.git`
- `cmake -B build && cmake --build build --config Release -j`
- Metal GPU 自动启用（Apple Silicon）
- 可选 Core ML ANE 加速

模型存放在 `~/.local/share/podcast-skills/models/whisper/`。
whisper.cpp 仓库在 `~/.local/share/whisper.cpp/`。

### 音频下载

使用 `yt-dlp`，支持主流播客平台。不支持的平台降级为提示用户手动下载。

### 知识提取

由 Claude 直接分析转录稿，不额外调用 API。

## Obsidian 文件输出

### 设计原则（非固定模板）

1. **总纲文件**（`_index.md`）始终生成，包含：概述、知识点列表（`[[]]` 链接）、关系图谱（mermaid）、播客元信息
2. **知识点文件数量**根据内容丰富度决定（3-20 个）
3. **每个知识点的结构和深度**根据内容性质灵活调整
4. **标签**从内容中提取，不预设分类体系
5. **双向链接**根据实际逻辑关系建立
6. **frontmatter 必须包含**: type、source（指回总纲）、tags、created

### 目录结构

```
vault/Podcasts/<播客名>/
├── _index.md           # 总纲索引
├── <知识点1>.md        # 知识点文件
├── <知识点2>.md
└── ...
```

### 总纲文件要素

- frontmatter: type=podcast-index, title, podcast, episode, date, source, tags, asr
- 概述段落
- 知识点索引列表（带 `[[]]` 双向链接和一句话摘要）
- mermaid 关系图谱（知识点之间的逻辑关系）
- 时间线（可选，基于 ASR 时间戳）

### 知识点文件要素

- frontmatter: type=podcast-note, source=[[_index]], tags, related, created
- 标题
- 核心观点 / 摘要
- 详细内容（根据内容性质灵活组织）
- 关联知识点（`[[]]` 链接）

## 配置管理

### 文件结构

```
~/.cc-switch/skills/podcast-to-obsidian/
├── SKILL.md              # Skill 定义（可共享）
└── config.local.yaml     # 用户私有配置（不共享）
```

### config.local.yaml 格式

```yaml
asr:
  default: whisper
  model_path: ~/.local/share/podcast-skills/models/
  whisper_cpp_path: ~/.local/share/whisper.cpp

output:
  vault_path: <用户 Obsidian vault 路径>

cache:
  dir: ~/.cache/podcast-skills/
```

Skill 运行时优先读取 `config.local.yaml`，找不到则提示用户创建。

## 前置依赖

| 依赖 | 用途 | 安装方式 |
|------|------|---------|
| yt-dlp | 音频下载 | `brew install yt-dlp` |
| ffmpeg | 音频格式转换 | `brew install ffmpeg` |
| cmake | 构建 whisper.cpp | `brew install cmake` |
| whisper.cpp | ASR 转录 | 从源码构建（Metal GPU） |

Skill 首次运行时检查依赖，缺少时提示安装命令。

## 实现方案

**纯 Claude Code Skill**（已确认）

整个流程作为 Claude Code Skill 运行，利用 Claude 的 Bash + Write 工具完成全流程。无需额外 Python 代码或 API 调用。

## 用户环境

- Apple M2 MacBook Air, 16GB
- 本地部署 ASR 模型完全可行
- Obsidian 用户，使用双向链接和图谱视图
