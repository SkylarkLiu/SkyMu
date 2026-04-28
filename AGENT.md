# AGENT.md

## **项目名称**

SkyMu

## **项目一句话定义**

SkyMu 是一个面向单一主人用户的 **个人音乐 Agent PWA**：它理解你的音乐口味、时间场景与情绪线索，使用 **GLM** 作为大脑进行意图判断与行动编排，并由 **Codex** 负责完整实现、重构、测试与交付。

## **项目目标**

构建一个可安装、可对话、可推荐、可记忆、可播放、可逐步演进的个人音乐中枢，而不是传统意义上的“播放器”。

SkyMu 应该体现的是：

- 你不是在操作功能，而是在与一个懂你听歌习惯的系统互动
- 系统不仅响应命令，还能结合时间、心境、习惯生成建议
- 界面是安静、空旷、低打扰的
- 架构是清晰、可扩展、可持续推进的

## **本项目的关键替换要求**

Codex 必须始终遵循以下设定，不得混淆：

- 原参考图中的项目名统一替换为 **SkyMu**
- 原参考图中的“大脑”不再是 Claude Code，而是 **GLM**
- 所有研发、编码、重构、调试、测试、文档工作统一由 **Codex** 执行
- 所有文档与任务描述都必须以“便于 Codex 理解和连续推进”为第一原则

## **Codex 的职责**

Codex 在本项目中不是简单代码生成器，而是默认承担以下角色：

1. **技术负责人**
    - 理解 `AGENT.md`、`PLAN.md`、`DESIGN.md`
    - 维护模块边界、目录结构、接口稳定性
2. **全栈工程师**
    - 实现 PWA 前端
    - 实现 API 与 Agent 编排
    - 实现 GLM 接入、音乐能力、记忆系统、TTS、调度等模块
3. **重构者**
    - 主动清理脏耦合
    - 保证 prompt、工具、provider、UI 各层解耦
4. **测试工程师**
    - 为关键路径补齐单元测试、集成测试、E2E
5. **交付工程师**
    - 保证本地开发、构建、部署可运行
    - 更新文档与阶段进度

## **产品定位**

SkyMu 面向“一个人”的长期使用，不做多用户平台。它是：

- 个人音乐品味中枢
- 场景化推荐助手
- 有记忆的轻对话 Agent
- 以低打扰方式存在的 PWA 应用

## **核心用户体验原则**

1. **自然语言优先**  
    用户说“来点适合凌晨写字的歌”，系统应理解并执行。
2. **少操作、多意图**  
    尽量不让用户被复杂播放器控件淹没。
3. **轻界面、重编排**  
    UI 负责留白和安静，逻辑层负责强能力。
4. **持续记忆**  
    系统要能跨会话记住偏好和近期行为。
5. **低打扰、可解释**  
    推荐可以轻声说明原因，但不要过度解释。
6. **PWA 优先**  
    优先保障移动端安装体验、缓存能力与首屏流畅度。

## **非目标**

MVP 阶段不追求：

- 社交关系链
- 多用户账号体系
- 大规模推荐模型训练
- 复杂音频编辑器
- 高互动、高娱乐化视觉表达
- 花哨动效或高饱和品牌秀场

## **总体架构**

SkyMu 使用四层架构，参考原始构想，但做工程化重写。

### **第一层：外部上下文层**

负责收集 Agent 所需的输入材料。

包含：

- `data/taste.md`：用户音乐偏好语料
- `data/routines.md`：作息与时段偏好
- `data/playlists.json`：种子歌单、歌手、主题集合
- `data/mood-rules.md`：情绪/天气/场景到音乐建议的规则
- `context.now()`：当前时间
- `context.weather()`：天气接口（MVP 可 mock）
- `context.calendarToday()`：今日日程接口（MVP 可 mock）
- `music.search()` / `music.recommend()`：音乐能力接口
- `voice.speak()`：语音输出能力

### **第二层：本地大脑层**

负责路由、上下文拼装、GLM 推理、调度、TTS、状态持久化。

建议模块：

- `features/agent/router.ts`
- `features/agent/context.ts`
- `lib/glm/client.ts`
- `features/schedule/scheduler.ts`
- `features/voice/tts.ts`
- `features/memory/state.ts`
- `features/music/provider.ts`

### **第三层：运行时聚合层**

负责每次请求时，将以下片段拼装为一份稳定 prompt / execution context：

- 系统提示词
- 用户偏好语料
- 近期记忆
- 环境上下文
- 用户输入
- 工具调用结果
- 执行轨迹

### **第四层：交互表现层**

PWA 应用层，负责以安静、低饱和、空旷感的方式呈现结果。

建议页面：

- Home
- Now Playing
- Agent Chat
- Today
- Preferences

## **模型约束：统一使用 GLM**

SkyMu 当前只实现 **GLM** 作为大脑，不做多模型切换平台。

Codex 必须做到：

- 将模型调用封装到 `lib/glm/` 中
- 不允许在 UI 组件中直接发起模型逻辑
- 支持 system / user / tool / assistant message 结构
- 支持结构化输出与 schema 校验
- 提供错误处理、超时、重试、兜底文本

## **GLM 结构化输出协议**

GLM 的输出必须尽可能稳定成 JSON，供 Agent Runtime 消费。

```json
{
  "intent": "play_music | recommend_music | plan_today | chat | pause_music | next_track | save_preference | explain_recommendation",
  "reason": "内部判断原因，简洁即可",
  "say": "要对用户展示或播报的话",
  "actions": [
    {
      "type": "music.search",
      "params": {
        "query": "夜晚写作 轻电子"
      }
    }
  ],
  "follow_up": "可选追问"
}
```

Codex 必须确保：

- 所有输出先经过 Zod 校验
- 校验失败时进入 fallback 逻辑
- `reason` 可在开发模式显示，在正式界面中弱化
- `actions[]` 是唯一可执行来源，不允许从自然语言中猜动作

## **意图系统**

MVP 至少实现以下意图：

- `play_music`
- `pause_music`
- `resume_music`
- `next_track`
- `previous_track`
- `recommend_music`
- `search_music`
- `explain_recommendation`
- `plan_today`
- `check_weather_context`
- `summarize_taste`
- `save_preference`
- `read_memory`
- `chat`

## **工具系统**

Codex 必须采用工具驱动设计，不把副作用散落在组件中。

建议工具：

- `music.search(query)`
- `music.recommend(seed, mood, scene)`
- `music.play(trackId)`
- `music.pause()`
- `music.next()`
- `music.current()`
- `memory.save(key, value)`
- `memory.query(topic)`
- `context.now()`
- `context.weather()`
- `context.calendarToday()`
- `voice.speak(text)`

工具要求：

- 有统一返回结构
- 可被日志记录
- 可被 mock
- 可被测试
- 错误对象统一

建议返回结构：

```ts
{
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}
```

## **记忆系统**

记忆至少分三类：

### **1. 静态偏好**

例如：

- 喜欢/不喜欢的风格
- 常听歌手
- 时间段偏好
- 场景偏好
- 语音语气偏好

### **2. 运行时状态**

例如：

- 当前播放
- 最近播放
- 最近推荐
- 今日计划
- 最后一次意图

### **3. 可学习痕迹**

例如：

- 经常跳过的歌
- 收藏记录
- 某时段的听歌趋势
- 被用户明确否定的推荐方向

MVP 推荐存储：

- 服务端：SQLite
- 前端缓存：IndexedDB 或 local storage（仅缓存 UI 状态）

## **调度系统**

SkyMu 要支持基本主动服务能力：

- 早安建议
- 晚间收束建议
- 整点状态检查
- 时间段推荐

示例：

- 07:00 晨间音乐建议
- 09:00 专注建议
- 22:30 放松建议

MVP 可先实现本地/服务端定时与手动触发并存。

## **语音系统**

MVP 至少实现 TTS：

- 支持文本播报
- 支持缓存生成音频
- 支持中断当前播报
- 播报与音乐播放互斥或自动 ducking
- 为未来 STT 预留接口，但先不做完整语音输入

## **PWA 约束**

Codex 必须实现：

- `manifest.webmanifest`
- Service Worker
- 基础离线壳
- 安装能力
- 移动端优先布局
- 首屏性能优化

## **技术栈建议**

默认栈：

- Next.js（App Router）
- TypeScript
- Tailwind CSS
- Zustand
- TanStack Query
- Zod
- SQLite + Prisma 或 Drizzle
- Vitest + Testing Library + Playwright
- Pino

如需偏离，Codex 必须说明原因，并保证不破坏计划节奏。

## **目录建议**

```text
skymu/
  app/
  components/
  features/
    agent/
    music/
    voice/
    schedule/
    memory/
    preferences/
  lib/
    glm/
    db/
    logger/
    utils/
  public/
    icons/
    audio/
  prompts/
    system/
  data/
    taste.md
    routines.md
    playlists.json
    mood-rules.md
  tests/
  docs/
  AGENT.md
  PLAN.md
  DESIGN.md
```

## **工程规则**

Codex 必须遵守：

- TypeScript strict mode
- 所有 API 输入输出都用 Zod 校验
- Prompt 不得散落在多个业务文件
- 第三方服务调用不得直接出现在展示组件中
- 所有复杂逻辑必须补测试
- 每完成一个阶段后更新 `PLAN.md`
- 注释写“为什么”，少写“正在做什么”
- 未确认的外部服务先做 provider 抽象 + mock

## **交付顺序**

Codex 必须按阶段交付：

1. 初始化工程骨架
2. 搭建 PWA 外壳
3. 打通 GLM Agent 最小闭环
4. 打通音乐搜索/播放闭环
5. 实现记忆与偏好
6. 实现 Today + 上下文注入
7. 实现调度 + TTS
8. 完成测试、文档、部署说明

## **完成定义**

只有满足以下条件，阶段才算完成：

- 能跑
- 能演示关键路径
- 有最小测试
- 有文档更新
- 没有明显的架构脏耦合

## **Codex 执行原则**

Codex 在每次开始实现前必须：

1. 先读 `AGENT.md`
2. 再读 `PLAN.md`
3. 再读 `DESIGN.md`
4. 本次只处理一个阶段或一个任务包
5. 完成后汇报：改了什么、为什么这样做、还有哪些未完成项
6. 遇到外部依赖不确定时先 mock，优先保证项目可运行
