# Podcast to Obsidian Skill 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 创建一个 Claude Code Skill，输入播客链接，自动生成 Obsidian 知识库文档（总纲 + 知识点 + 双向链接）。

**Architecture:** 纯 Skill 方案——SKILL.md 定义完整工作流，Claude 通过 Bash/Write 工具执行：yt-dlp 下载音频 → 本地 ASR 转录（SenseVoice/Whisper）→ Claude 分析转录稿提取知识点 → 生成 Obsidian MD 文件。配置与 Skill 分离，config.local.yaml 存敏感信息。

**Tech Stack:** Claude Code Skill, yt-dlp, FunASR/SenseVoice, whisper-cpp, ffmpeg, Obsidian Markdown

---

## File Structure

```
~/.cc-switch/skills/podcast-to-obsidian/
├── SKILL.md                    # Skill 主文件（可共享）
└── config.local.yaml           # 用户私有配置（不共享）

~/.local/share/podcast-skills/
└── models/
    ├── sensevoice/             # SenseVoice 模型（自动下载）
    └── whisper/                # Whisper ggml-medium.bin（手动下载）

~/.cache/podcast-skills/        # 临时音频文件（自动清理）
```

---

### Task 1: 创建 Skill 目录结构和配置文件

**Files:**
- Create: `~/.cc-switch/skills/podcast-to-obsidian/config.local.yaml`

- [ ] **Step 1: 创建目录结构**

```bash
mkdir -p ~/.cc-switch/skills/podcast-to-obsidian
mkdir -p ~/.local/share/podcast-skills/models/sensevoice
mkdir -p ~/.local/share/podcast-skills/models/whisper
mkdir -p ~/.cache/podcast-skills
```

- [ ] **Step 2: 创建 config.local.yaml**

写入 `~/.cc-switch/skills/podcast-to-obsidian/config.local.yaml`：

```yaml
# Podcast to Obsidian 用户配置
# 此文件包含个人路径和密钥，不要共享

asr:
  default: sensevoice
  model_path: ~/.local/share/podcast-skills/models/

output:
  # 修改为你的 Obsidian vault 路径
  vault_path: ~/ObsidianVault

cache:
  dir: ~/.cache/podcast-skills/
```

- [ ] **Step 3: 确认目录已创建**

```bash
ls -la ~/.cc-switch/skills/podcast-to-obsidian/
ls -la ~/.local/share/podcast-skills/models/
```

---

### Task 2: 编写 SKILL.md — 元数据和前置检查

**Files:**
- Create: `~/.cc-switch/skills/podcast-to-obsidian/SKILL.md`

这是 Skill 的主文件，内容较多，分多个 Task 完成。本 Task 写 frontmatter 和环境检查部分。

- [ ] **Step 1: 创建 SKILL.md — frontmatter 和依赖检查**

写入 `~/.cc-switch/skills/podcast-to-obsidian/SKILL.md`：

```markdown
---
name: podcast-to-obsidian
description: >
  输入播客链接，自动下载音频、转录、提取知识点，生成 Obsidian 知识库文档。
  支持总纲索引、知识点文件、双向链接、mermaid 关系图谱。
  当用户提供播客链接并希望整理成知识笔记时调用此 skill。
metadata:
  version: 1.0.0
  author: adamwang
  category: knowledge-management
  domain: podcast, obsidian, asr, knowledge-base
  updated: 2026-05-23
  tags: [podcast, obsidian, knowledge-base, asr, whisper, sensevoice, transcription]
---

# Podcast to Obsidian

将播客内容转化为 Obsidian 知识库文档。输入一个播客链接，输出结构化的 Markdown 文件。

## 触发条件

当用户提供播客链接并希望：
- 整理播客内容为知识笔记
- 将播客转为 Obsidian 文档
- 从播客提取知识点
- 生成知识库文件

## 前置环境检查

每次执行前，依次检查以下依赖。缺少时提示用户安装命令并中止。

### 必需依赖

| 依赖 | 检查命令 | 安装命令 |
|------|---------|---------|
| yt-dlp | `which yt-dlp` | `brew install yt-dlp` |
| ffmpeg | `which ffmpeg` | `brew install ffmpeg` |
| python3 | `which python3` | 系统自带 |
| FunASR | `python3 -c "import funasr"` | `pip3 install funasr modelscope` |
| whisper-cpp | `which whisper-cpp` | `brew install whisper-cpp` |

### 配置文件检查

读取 `~/.cc-switch/skills/podcast-to-obsidian/config.local.yaml`。
- 如果文件不存在，提示用户创建并填写 `vault_path`
- 验证 `vault_path` 指向的目录存在
- 如果目录不存在，询问用户是否创建

### 模型检查

根据配置的默认 ASR 引擎检查模型文件：

- SenseVoice: 模型会在首次运行时通过 FunASR/modelscope 自动下载到 `model_path/sensevoice/`
- Whisper: 检查 `model_path/whisper/ggml-medium.bin` 是否存在
  - 不存在时提示下载：
    ```bash
    curl -L -o ~/.local/share/podcast-skills/models/whisper/ggml-medium.bin \
      https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin
    ```
```

---

### Task 3: 编写 SKILL.md — 音频下载流程

**Files:**
- Modify: `~/.cc-switch/skills/podcast-to-obsidian/SKILL.md`（追加内容）

- [ ] **Step 1: 追加音频下载章节到 SKILL.md**

在 SKILL.md 末尾追加以下内容：

```markdown

## Step 1: 下载播客音频

使用 yt-dlp 从播客链接下载音频。

### 执行命令

```bash
# 创建以播客标题命名的临时目录
PODCAST_URL="<用户提供链接>"
CACHE_DIR=$(python3 -c "import yaml; c=yaml.safe_load(open('$HOME/.cc-switch/skills/podcast-to-obsidian/config.local.yaml')); print(c['cache']['dir'])")
mkdir -p "$CACHE_DIR"

# 下载音频（提取最佳音质，转为 wav）
yt-dlp -x --audio-format wav --audio-quality 0 \
  -o "${CACHE_DIR}%(title)s.%(ext)s" \
  "$PODCAST_URL"
```

### 获取播客元信息

下载完成后，用 yt-dlp 获取元信息（标题、节目名、日期等），后续写入 frontmatter：

```bash
yt-dlp --print title --print channel --print upload_date "$PODCAST_URL"
```

### 异常处理

- 如果 yt-dlp 报错 "Unsupported URL"：告知用户该平台不支持自动下载，请手动下载音频文件后提供本地路径
- 如果下载速度过慢：提示用户可以设置代理 `--proxy socks5://127.0.0.1:1080`
- 下载完成后记录音频文件路径，供下一步使用
```

---

### Task 4: 编写 SKILL.md — ASR 转录流程

**Files:**
- Modify: `~/.cc-switch/skills/podcast-to-obsidian/SKILL.md`（追加内容）

- [ ] **Step 1: 追加 ASR 转录章节到 SKILL.md**

```markdown

## Step 2: 语音转录

根据配置的默认 ASR 引擎转录音频文件。

### 读取 ASR 配置

```bash
python3 -c "
import yaml
c = yaml.safe_load(open('$HOME/.cc-switch/skills/podcast-to-obsidian/config.local.yaml'))
print(c['asr']['default'])
print(c['asr']['model_path'])
"
```

### SenseVoice 转录（默认）

```bash
python3 << 'PYEOF'
from funasr import AutoModel
import json, sys, os

model_path = os.path.expanduser("~/.local/share/podcast-skills/models/sensevoice")
audio_file = sys.argv[1]

model = AutoModel(
    model="iic/SenseVoiceSmall",
    model_revision="v2.0.4",
    hub="ms",  # modelscope
    device="mps",  # Apple Silicon GPU
)

result = model.generate(
    input=audio_file,
    language="auto",
    use_itn=True,
)

# 输出纯文本
text = result[0]["text"]
print(text)
PYEOF
```

注意：
- 首次运行会自动下载模型（~900MB），后续使用缓存
- `device="mps"` 启用 Apple Silicon GPU 加速
- 如果 mps 不可用，降级为 `device="cpu"`

### Whisper 转录（备选）

```bash
# 使用 whisper-cpp
MODEL_PATH=$(python3 -c "import yaml; c=yaml.safe_load(open('$HOME/.cc-switch/skills/podcast-to-obsidian/config.local.yaml')); print(c['asr']['model_path'])")

whisper-cpp \
  --model "${MODEL_PATH}whisper/ggml-medium.bin" \
  --language auto \
  --output-txt \
  --output-file "${CACHE_DIR}transcript" \
  "$AUDIO_FILE"
```

Whisper 备选（mlx-whisper，Apple Silicon 优化）：

```bash
python3 -c "
import mlx_whisper
result = mlx_whisper.transcribe(
    '$AUDIO_FILE',
    path_or_hf_repo='mlx-community/whisper-medium',
    language=None,
)
print(result['text'])
"
```

### 输出

转录完成后，将完整文本保存到变量中，供下一步知识提取使用。
记录使用的 ASR 引擎名称，写入最终文件的 frontmatter。
```

---

### Task 5: 编写 SKILL.md — 知识提取和文件生成

**Files:**
- Modify: `~/.cc-switch/skills/podcast-to-obsidian/SKILL.md`（追加内容）

- [ ] **Step 1: 追加知识提取章节**

```markdown

## Step 3: 知识提取与文件生成

拿到完整转录稿后，Claude 进行结构化分析，然后生成 Obsidian 文件。

### 知识提取原则

Claude 分析转录稿时，遵循以下原则（而非固定模板）：

1. **通读全文**，理解播客的整体脉络和主题
2. **识别知识点**：提取 3-20 个核心知识点，数量根据内容丰富度决定
3. **分析关系**：判断知识点之间的逻辑关系（因果、对比、递进、包含等）
4. **提取标签**：从内容中自然提取标签，不预设分类体系
5. **灵活结构**：每个知识点的文档结构根据其内容性质调整——
   - 技术类：核心观点 + 关键数据 + 技术细节
   - 观点类：核心观点 + 论证过程 + 正反论点
   - 故事类：核心情节 + 时间线 + 关键人物
   - 概念类：定义 + 例子 + 应用场景

### 文件生成

#### 确定输出目录

```bash
VAULT_PATH=$(python3 -c "import yaml; c=yaml.safe_load(open('$HOME/.cc-switch/skills/podcast-to-obsidian/config.local.yaml')); print(c['output']['vault_path'])")

# 以播客标题创建子目录
OUTPUT_DIR="${VAULT_PATH}/Podcasts/${PODCAST_TITLE}"
mkdir -p "$OUTPUT_DIR"
```

#### 生成总纲文件 `_index.md`

总纲文件必须包含：
- **frontmatter**：`type: podcast-index`、title、podcast（节目名）、episode（期数）、date、source（原始链接）、tags、asr（使用的引擎）
- **概述**：1-3 段话总结这期播客的核心内容
- **知识点索引**：列表形式，每个知识点用 `[[链接]]` 并附一句话摘要
- **mermaid 关系图谱**：用 mermaid 语法画出知识点之间的逻辑关系
- **时间线**（可选）：如果转录稿有时间戳，整理为时间-主题对照表

#### 生成知识点文件

每个知识点一个独立 `.md` 文件，必须包含：
- **frontmatter**：`type: podcast-note`、`source: [[总纲文件名]]`、tags、related（关联知识点链接列表）、created
- **标题**
- **核心内容**（结构根据内容性质灵活组织）
- **关联知识点**：用 `[[]]` 链接到其他相关知识点

#### 文件命名规则

- 使用中文或英文均可，保持简洁有意义
- 多个知识点有共同前缀时可以用 `前缀-主题` 格式（如 `GPU-并行计算架构`、`GPU-显存带宽瓶颈`）
- 避免文件名中的特殊字符（不用 `/`、`:`、`*`、`?` 等）
- 总纲文件固定命名为 `_index.md`

#### frontmatter 规范

所有文件使用 YAML frontmatter，关键字段：

```yaml
---
type: podcast-index | podcast-note
title: "标题"
source: "[[总纲标题]]"  # 知识点文件必须，指回总纲
podcast: "节目名"
episode: "EP123"
date: 2026-05-23
origin: "https://原始链接"
tags: [标签1, 标签2]
related: ["[[知识点A]]", "[[知识点B]]"]
asr: sensevoice | whisper
created: 2026-05-23
---
```
```

---

### Task 6: 编写 SKILL.md — 完整工作流和收尾

**Files:**
- Modify: `~/.cc-switch/skills/podcast-to-obsidian/SKILL.md`（追加内容）

- [ ] **Step 1: 追加完整工作流和清理章节**

```markdown

## 完整工作流

当用户提供播客链接时，按以下顺序执行：

### 用户输入格式

用户可以提供：
1. 播客链接：直接开始处理
2. 本地音频文件路径：跳过下载步骤，直接转录
3. 纯文本转录稿：跳过下载和转录，直接进入知识提取

### 执行流程

```
1. 识别输入类型（链接 / 本地文件 / 文本）
2. 前置环境检查（依赖、配置、模型）
3. 下载音频（如果是链接）
4. ASR 转录（如果是音频文件）
5. 知识提取（Claude 分析）
6. 确认输出目录
7. 生成 _index.md 总纲文件
8. 生成知识点 .md 文件
9. 清理临时文件
10. 告知用户完成，输出文件列表
```

### 交互确认

在知识提取完成后、生成文件之前：
- 展示识别到的知识点列表
- 让用户确认或调整（增删改知识点）
- 用户确认后再生成文件

### 清理

```bash
# 删除临时音频文件
CACHE_DIR=$(python3 -c "import yaml; c=yaml.safe_load(open('$HOME/.cc-switch/skills/podcast-to-obsidian/config.local.yaml')); print(c['cache']['dir'])")
rm -f "${CACHE_DIR}"*.wav "${CACHE_DIR}"*.mp3 "${CACHE_DIR}"*.m4a
```

## 用户可覆盖参数

运行时用户可以指定：

| 参数 | 默认值 | 示例 |
|------|--------|------|
| `--asr` | 配置文件中的 default | `--asr whisper` 使用 Whisper 转录 |
| `--output` | 配置文件中的 vault_path | `--output ~/OtherVault` 输出到其他 vault |
| `--keep-audio` | 不保留 | `--keep-audio` 保留下载的音频文件 |
```

---

### Task 7: 安装依赖和下载模型

**Files:**
- 无新文件，安装系统依赖和模型

- [ ] **Step 1: 安装 yt-dlp**

```bash
brew install yt-dlp
```

验证：`yt-dlp --version`

- [ ] **Step 2: 安装 FunASR（SenseVoice 依赖）**

```bash
pip3 install funasr modelscope
```

验证：`python3 -c "import funasr; print('OK')"`

- [ ] **Step 3: 安装 whisper-cpp**

```bash
brew install whisper-cpp
```

验证：`which whisper-cpp`

- [ ] **Step 4: 下载 Whisper-medium 模型**

```bash
curl -L -o ~/.local/share/podcast-skills/models/whisper/ggml-medium.bin \
  https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin
```

验证：`ls -lh ~/.local/share/podcast-skills/models/whisper/ggml-medium.bin`（约 1.5GB）

注意：SenseVoice 模型会在首次转录时自动下载，无需手动操作。

---

### Task 8: 端到端测试

**Files:**
- 无新文件

- [ ] **Step 1: 用一个短播客链接测试完整流程**

选择一个 5-10 分钟的短播客/视频链接，验证：
1. 链接识别和音频下载成功
2. ASR 转录输出完整文本
3. 知识点提取合理
4. Obsidian 文件生成正确（frontmatter、双向链接、mermaid 图谱）
5. 在 Obsidian 中打开文件，确认图谱视图正常显示

- [ ] **Step 2: 检查生成的文件在 Obsidian 中的表现**

在 Obsidian 中验证：
- 打开 `_index.md`，确认所有 `[[链接]]` 可点击跳转
- 打开图谱视图，确认知识点之间的关系线正确显示
- 检查 frontmatter 中的 tags 在 Obsidian 标签面板中可见

---

## Spec Coverage Checklist

| Spec 要求 | 对应 Task |
|-----------|----------|
| 多平台播客链接支持 | Task 3（yt-dlp） |
| SenseVoice 本地转录 | Task 4 |
| Whisper 本地转录 | Task 4 |
| 模型统一文件夹管理 | Task 1 |
| Claude 知识提取 | Task 5 |
| 灵活文件结构（非固定模板） | Task 5 |
| 总纲 + 知识点文件 | Task 5 |
| 双向链接 + mermaid 图谱 | Task 5 |
| 标签 + 元信息 frontmatter | Task 5 |
| config.local.yaml 配置分离 | Task 1 |
| 前置依赖检查 | Task 2 |
| 临时文件清理 | Task 6 |
| 用户交互确认 | Task 6 |
