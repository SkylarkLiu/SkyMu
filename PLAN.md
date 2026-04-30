
## `PLAN.md`

```md
# PLAN.md

## 项目名称
SkyMu

## 总目标
完成一个具备以下能力的 MVP：
- 可安装的 PWA
- 可对话的 Agent 界面
- 基于 GLM 的结构化意图输出
- 音乐搜索/推荐/播放控制
- 用户偏好与记忆持久化
- 今日计划和时间场景建议
- 低饱和、空旷、静谧的空间型 UI

## 阶段总览
- [x] Phase 0：项目初始化与约束固化
- [x] Phase 1：PWA 外壳与基础 UI
- [x] Phase 2：GLM Agent 最小闭环
- [x] Phase 3：音乐能力闭环
- [x] Phase 4：记忆与偏好系统
- [x] Phase 5：Today 与上下文注入
- [x] Phase 6：调度与语音系统
- [x] Phase 7：质量、测试、性能与部署

> 2026-04-24 进度：Sprint A 已完成最小闭环。工程骨架、PWA 外壳、五个页面骨架、设计 token、GLM provider 抽象、mock GLM Agent、schema 校验、chat API 与前端回显已落地。音乐、记忆、天气、日历、TTS 仍保持 provider/mock 边界，留待后续阶段扩展。

> 2026-04-24 进度：Phase 3 已完成 mock 音乐闭环。`music provider` 支持 search / recommend / play / pause / resume / previous / next / current，Agent actions 会执行到音乐工具并返回 `toolResults`，Now Playing 与 Home 可读取当前播放状态。真实音乐源、音频播放与持久化留待后续接入。

> 2026-04-24 进度：Phase 4 已完成记忆与偏好最小闭环。使用 Node 内置 SQLite 建立 `preferences` 与 `memory_events` 表，Preferences 页面支持新增、调权、删除，Agent context 会注入静态语料、偏好摘要与近期记忆，`memory.save` 可由 Agent 保存偏好，音乐推荐/播放会写入近期行为。

> 2026-04-24 进度：Phase 5/6/7 已完成 MVP 收口。Today 通过 `context.now()`、mock weather、mock calendar、preferences、recent memory 生成时段建议；scheduler 支持 due-slot 检查与手动触发；mock TTS 支持 speak/stop 与缓存 key；补充错误边界、not-found 页面、架构/部署文档、上下文/调度/语音测试。真实天气、日历、音频生成、部署持久盘仍待生产化。

> 2026-04-24 进度：MVP 硬化第一步完成。为 Chat / Now Playing / Preferences / Today 增加稳定 `data-testid` 契约，并将 Playwright E2E 从首页 smoke 扩展到 Agent 推荐驱动播放器、偏好读取、Today 上下文读取的关键路径。

> 2026-04-24 进度：MVP 硬化第二步完成。Playwright 现在使用 `tests/e2e/.tmp/skymu-e2e.sqlite` 作为隔离数据库，并新增 Preferences 新增、调权、删除的浏览器级 CRUD 覆盖，避免污染本地开发库。

> 2026-04-24 进度：MVP 硬化第三步完成。E2E 增加 Today Speak/Trigger 与 Chat `memory.save` 保存偏好的覆盖；脑模型 provider 增加 DeepSeek v4-compatible HTTP 选项，可通过 `SKYMU_BRAIN_PROVIDER=deepseek` 显式启用，默认仍保持 GLM。

> 2026-04-24 进度：音乐 provider 增加 `NeteaseCloudMusicApi` 接入。默认仍使用 mock；设置 `SKYMU_MUSIC_PROVIDER=netease` 后，搜索、推荐和播放元数据会通过网易云 API provider 执行，播放链接可写入 `Track.streamUrl`。

> 2026-04-24 进度：Phase 6 语音能力继续扩展。新增 Edge TTS provider，可通过 `VOICE_PROVIDER=edge` 调用 `edge-tts` CLI 生成缓存 mp3 与 SRT 字幕；新增 `/api/radio/render` 生成中文电台 DJ 文案、语音和字幕 JSON；Now Playing 接入左队列右电台布局、中文 UI 与字幕同步播放闭环。

> 2026-04-24 进度：Agent 与 Radio 闭环继续收束。`radio.render` 已注册进 Agent action schema 与执行器；电台文案改为 GLM/DeepSeek-compatible brain provider 优先生成、deterministic mock 兜底，并注入时间、偏好与近期记忆；radio render 返回 ducking plan；调度增加 `tts-cache-cleanup` 用于清理过期 TTS mp3/SRT 缓存。

> 2026-04-25 进度：Radio 播放体验继续补齐。Agent Chat 对 `radio.render` 结果展示轻量播放器和“前往正在播放”入口；Now Playing 消费 ducking plan，在电台播报播放时渐进压低本地音乐音量并在结束/暂停后恢复；TTS 缓存清理增加 Node runtime 启动维护循环，并通过 schedule 状态暴露最近维护信息。

> 2026-04-25 进度：Radio 与部署维护继续硬化。Agent Chat 的 radio preview 增加当前字幕同步；E2E 通过 `SKYMU_MOCK_STREAM_URL` 覆盖 Now Playing 的 `streamUrl` 到 `<audio>` 播放链路；新增 `/api/cron/tts-cache-cleanup` 与 `vercel.json` daily cron 配置，部署平台可定时清理 TTS 缓存。

> 2026-04-25 进度：播放器架构调整。入口 `/` 与 PWA start_url 改为进入 `/now`；底部导航移除首页与今日；音乐与电台 audio 提升到全局 `PlayerProvider`，切换页面时不再卸载；播放曲目会先播电台文案再播歌曲，歌曲结束后自动切到下一首并重复该流程；Now Playing 增加低饱和封面与音量控制模块，缺少专辑封面时使用默认 SkyMu 封面。

> 2026-04-25 进度：真实推荐流程接入主人初始歌单。新增 `data/seed-playlist.json` 保存截图中的种子曲目；Agent context 注入 `seedPlaylist`，GLM prompt 要求基于初始歌单输出 `music.recommend`；fallback/mock GLM 也会使用种子歌单；Netease provider 的 recommend 会将多首种子歌拆成多条搜索并合并成播放队列，Now Playing 继续基于推荐队列生成电台文案并播放网易云 streamUrl。

> 2026-04-27 进度：真实推荐流程补上歌单分析层。新增 `data/seed-playlist-analysis.json` 与 `features/music/playlist-analysis.ts`，用分析 prompt “根据以下歌曲内容{歌单文件}，分析用户的听歌品味与喜好”生成/缓存用户口味分析；Agent context 注入 `seedPlaylistAnalysis` 与推荐规则 prompt；默认 mock 队列改为主人推荐歌单；Netease 空队列会从种子歌单构建推荐；电台文案返回 `scriptSource`，fallback 时 UI 提示“当前文案为系统生成”，浏览器未播放时提示“当前文案未被播放”。

> 2026-04-27 进度：歌单分析维护显式化。新增 `pnpm analyze:playlist`，通过 `scripts/analyze-playlist.mjs` 检测 `data/seed-playlist.json` 的 hash，变化时调用 GLM/DeepSeek 生成分析 JSON，模型不可用时写入 deterministic fallback；hash 未变化时跳过。补充隔离测试覆盖首次生成与命中缓存。

> 2026-04-27 进度：歌单分析 prompt 对齐真实输入。`playlist-analysis` 现在会在调用 GLM/DeepSeek 前把 `{歌单文件}` 替换为 `data/seed-playlist.json` 的完整 JSON 内容；`analysisPrompt` 输出字段仍保留模板原文，方便缓存与审计。补测试确保填充后的 prompt 包含真实曲目与歌手。

> 2026-04-27 进度：Netease 登录维护闭环落地。新增 `pnpm netease:auth`，启动时先检查 `NETEASE_COOKIE` 登录状态，有效则调用 `login_refresh` 并写回 `.env.local`；无效或缺失时生成二维码 HTML，轮询扫码结果并保存新 cookie。Netease provider 首次请求前也会尝试 `login_status -> login_refresh`，失效时在播放问题中提示运行 `pnpm netease:auth`。

> 2026-04-28 进度：推荐队列调试闭环落地。Netease 推荐现在会记录每条 seed query 的第一条命中、无结果、同名过滤、同歌手限制和请求失败原因，并通过 `PlaybackState.recommendationDebug` 暴露给 Now Playing；播放队列下方新增克制的“推荐调试”折叠面板，用于判断少歌是搜索失败还是规则过滤。

> 2026-04-28 进度：电台文案本地缓存闭环落地。新增 `RADIO_SCRIPT_CACHE_PATH` 与 radio script cache，LLM/brain 成功生成的歌曲电台文案会按歌曲身份和 tone 存入本地；Now Playing 自动播报优先读取本地文案，用户点击“重新生成电台播报”时才强制重新调用 brain 并刷新缓存。

> 2026-04-28 进度：电台文案缓存维护 UI 落地。Now Playing 的电台文案区域新增“文案来源 / 缓存状态”小调试区，展示当前文案来自本地缓存、LLM 生成或系统 fallback；新增 `/api/radio/script-cache` 维护接口与“清除本地文案”按钮，可清除当前歌曲当前 tone 的本地文案缓存，便于调试 LLM 文案质量。

> 2026-04-28 进度：字幕/歌词联动体验修复。Now Playing 在电台字幕播放结束后会自动切换到歌曲歌词；歌词当前行跟随改为只滚动字幕容器内部，不再通过 `scrollIntoView` 拉动整页滚动，保留用户手动滚动后短暂停止自动跟随的机制。

> 2026-04-28 进度：偏好页重构为种子歌单维护台。Preferences 页面现在展示 `data/seed-playlist.json` 的完整曲目与元数据，支持删除种子曲目，并可按歌名/歌手名通过 NeteaseCloudMusicApi 搜索候选后加入歌单；修改会写回 seed-playlist 文件，Agent 推荐与“按我的歌单推荐”会读取同一份更新后的歌单。

> 2026-04-28 进度：种子歌单元数据编辑闭环落地。Preferences 页面每首种子歌曲新增“编辑元数据”面板，支持修改备注、moodTags、sourceTags、vocalType 与 energy；新增 seed-playlist PATCH API，保存后写回 `data/seed-playlist.json`，让 GLM 推荐、电台文案和场景匹配读取更细的歌曲线索。

> 2026-04-28 进度：种子歌曲自动元数据分析落地。新增 `/api/seed-playlist/analyze` 与 GLM track metadata 调用，Preferences 的元数据编辑区增加“自动分析这首歌”按钮，可根据歌名、歌手、专辑自动补 notes、moodTags、sourceTags、vocalType 与 energy，并立即保存回 seed-playlist；GLM 不可用时使用 deterministic fallback。

> 2026-04-28 进度：播放队列改为歌单粒度加载。`MusicProvider` 新增 `loadPlaylist("seed")`，Now Playing 播放队列现在带有 playlist 元信息并按 seed-playlist 整体加载；偏好页对 seed-playlist 的新增、删除、更新会在服务端同步重载当前播放队列，解决“偏好页添加歌曲后 Now Playing 队列不出现”的问题，并为后续接入“由种子歌单生成的推荐歌单”预留 playlistId 扩展点。

> 2026-04-29 进度：音乐播放 provider 切换到 LX Music 本地开放 API。新增 `SKYMU_MUSIC_PROVIDER=lx` 与 `LX_MUSIC_API_BASE_URL` 配置，SkyMu 通过 `lxmusic://music/searchPlay` 把歌曲交给 LX Music 桌面端搜索播放，并通过本地 HTTP Open API 读取播放状态、歌词与基础控制；Netease provider 保留为 legacy 可选项，mock 仍用于离线测试。

> 2026-04-28 进度：推荐歌单数据结构落地。新增 `recommended-playlist` 服务模块，GLM 会基于 `seed-playlist` 与歌单分析生成 `data/recommended-playlist.json`，模型不可用时使用 deterministic fallback；`MusicProvider.loadPlaylist` 扩展为支持 `seed` / `recommended`，Now Playing 播放队列新增“种子歌单 / 推荐歌单”切换，切换后按歌单粒度重新加载播放队列。

> 2026-04-28 进度：推荐歌单维护入口补齐。Now Playing 播放队列区域新增“刷新推荐歌单”按钮，显式调用 `loadPlaylist("recommended", { forceRefresh: true })`，用于在 seed-playlist 调整后立即让 GLM 重新生成推荐歌单；README 同步补充项目视觉风格与推荐歌单刷新说明。

> 2026-04-29 进度：Now Playing 电台氛围细节补齐。新增 `AudioWaveWidget` 装饰组件，放置在主播放器左侧封面下方，以 16 根低对比圆角 bar 呈现柔和音乐波浪；组件接入 `isPlaying`，播放时轻微呼吸动画，暂停时降低透明度，保持 SkyMu 的浅色玻璃拟态、弱边框和安静电台氛围。

> 2026-04-29 进度：音乐波形从装饰动画升级为频谱驱动。`AudioWaveWidget` 替换为 `MusicWaveWidget`，优先通过播放器的 HTMLAudioElement 接入 Web Audio API、AnalyserNode 与 `getByteFrequencyData` 压缩成 18 根真实频段音柱；跨域音频无法安全采样时使用固定 `waveFrames` 兜底，避免随机跳动和影响网易云播放链路。主播放器音量控件缩短并移动到“下一首”按钮后方。

> 2026-04-29 进度：Now Playing 主卡片细节对齐。`MusicWaveWidget` 宽度改为复用封面图的响应式宽度，确保频谱与上方专辑封面等长；“SKYMU Radio” 文案移动到频谱正下方居中；桌面端播放控制行改为不换行，短音量控件稳定停在“下一首”右侧。

> 2026-04-29 进度：Now Playing 主卡片控件继续精修。移除主播放器内的网易云不可用调试提示栏，避免播放焦点被错误信息抢走；“上一首 / 继续 / 下一首”改为标准图标按钮样式；`MusicWaveWidget` 与播放进度控件统一为 76px 高度的长条玻璃控件，保持主卡片左右区域视觉节奏一致。

> 2026-04-29 进度：推荐歌单新鲜度规则增强。GLM 推荐歌单 prompt 明确要求“风格相似、偶尔温和创新、不要同一首歌的不同版本”，并禁止原歌单同名、翻唱、Remix、Live、DJ、伴奏、加速等变体；`recommended-playlist` 在服务端增加 seed 同名/近似同名过滤和风格候选补位，fallback 不再复制 seed 原歌单，而是生成相近但耳目一新的推荐曲目。

> 2026-04-29 进度：大脑 provider 默认切换为 DeepSeek。`SKYMU_BRAIN_PROVIDER` 默认值改为 `deepseek`，运行时入口从 `getGlmProvider` 调整为 `getBrainProvider`；Agent、Radio、歌单分析、歌曲元数据、推荐歌单全部继续通过统一 brain provider 路由。对外文案、README、PWA manifest、部署文档和 source 字段改为 Brain/DeepSeek 语义，GLM 仅作为显式 `SKYMU_BRAIN_PROVIDER=glm` 的可选备用。

> 2026-04-30 进度：TTS provider 切换到 Xiaomi MiMo VoiceDesign。新增 `MimoTtsProvider`，通过 MiMo Speech Synthesis v2.5 的 `mimo-v2.5-tts-voicedesign` 模型按自然语言音色 prompt 生成电台播报 wav；Now Playing 电台文案右上方新增“御姐音色 / 萝莉音色”选择，TTS 缓存清理扩展到 wav 文件和 MiMo 输出目录。Edge TTS 保留为 legacy provider，mock 继续用于离线测试。

> 2026-04-30 进度：LX Music 本地链路增加 smoke 诊断。新增 `pnpm smoke:lx`，会检查 LX Music 本地 Open API 的 `/status`、`/lyric`、`/volume`，并尝试通过 `lxmusic://music/searchPlay` 调起桌面端搜索播放，方便区分 SkyMu 配置问题和 LX Music 本地服务问题。

> 2026-04-30 进度：播放启动时序收紧。Now Playing 的播放、下一首、上一首和队列点歌改为先准备电台文案与 TTS 音频，音频可加载后再同步启动歌曲与播报；若浏览器仍拒绝电台音频，会暂停本地歌曲并提示重新点击。Radio render 结果增加 TTS cache key / cache hit 状态，文案缓存与声音缓存可在调试区一起观察；默认 MiMo 音色切换为“萝莉音色”。

> 2026-04-30 进度：Now Playing 交互与首屏适配继续收紧。上一首/下一首/队列点歌共用播放准备锁，避免 TTS 尚未完成时重复触发导致状态错位；电台字幕改用 `requestAnimationFrame` 读取 audio currentTime，并按真实音频 duration 校正 MiMo 估算字幕轴。Now 页面外层宽度增大、留白和主卡高度下调，封面、频谱、进度条与字幕区域更贴合当前屏幕。

> 2026-04-30 进度：Now Playing 增加种子歌单收藏入口。主播放控件行新增爱心按钮，透明空心表示当前歌曲不在 `seed-playlist`，点击后复用歌曲元数据分析接口自动补 mood/source/vocal/energy 并写入种子歌单；深色实心表示已收藏。写入后只刷新 seed-playlist 视图，不主动切换当前播放。

> 2026-04-30 进度：歌单操作改为不打断当前播放。种子歌单新增/删除/编辑不再触发 music provider 重新加载，也不刷新 Now Playing 的 current；Now Playing 的种子/推荐歌单切换只更新队列视图和调试信息，保留当前歌曲、进度、电台文案与播放状态。若当前歌曲不在新队列中，用户点击下一首/上一首时再进入新队列。

> 2026-04-30 进度：推荐歌单缓存语义收紧。点击“推荐歌单”优先读取本地 `recommended-playlist.json`，即使 seed-playlist 后续变化也不自动重建；只有“刷新推荐歌单”会设置 `forceRefresh` 并重新调用 brain。刷新时会把 seed-playlist 与上一期推荐歌单合并为排除列表，服务端 normalize/fallback 阶段也会过滤同名、同曲变体与上一期歌曲。

---

## Phase 0：项目初始化与约束固化

### 目标
建立可稳定推进的工程骨架。

### 任务
- 初始化 Next.js + TypeScript 项目
- 配置 Tailwind、ESLint、Prettier
- 开启 strict mode
- 集成 Zustand、TanStack Query、Zod、Pino
- 配置 Vitest、Testing Library、Playwright
- 创建目录结构
- 创建 `AGENT.md`、`PLAN.md`、`DESIGN.md`
- 创建 `.env.example`
- 创建 `README.md`

### 验收
- `pnpm dev` 可启动
- `pnpm lint` 可运行
- `pnpm test` 可运行
- `pnpm build` 可通过

### Codex 输出要求
完成后汇报：
- 初始化了哪些依赖
- 新建了哪些目录
- 哪些脚本可用
- 尚未接入的外部能力有哪些

---

## Phase 1：PWA 外壳与基础 UI

### 目标
先把 SkyMu 做成一个可安装、可访问、风格正确的应用壳。

### 任务
- 配置 `manifest.webmanifest`
- 配置 Service Worker
- 实现离线壳缓存
- 完成全局 layout 与主题 token
- 搭建 Home / Now Playing / Agent Chat / Today / Preferences 五个页面
- 实现底部导航或轻侧边导航
- 建立基础组件：Card / Panel / SoftButton / Input / Nav / PageShell
- 首轮落实 `DESIGN.md` 的视觉方向

### 验收
- 浏览器可安装
- 离线可打开应用壳
- 五个页面可访问
- UI 风格符合“边缘空间”氛围

### Codex 输出要求
完成后汇报：
- PWA 配置文件位置
- 页面和基础组件清单
- 哪些视觉 token 已落地
- 哪些交互动效已实现

---

## Phase 2：GLM Agent 最小闭环

### 目标
打通用户输入到结构化动作输出的最小链路。

### 任务
- 实现 `lib/glm/client.ts`
- 实现 GLM provider 抽象
- 实现 `features/agent/router.ts`
- 实现 `features/agent/context.ts`
- 定义输出 schema
- 实现 chat route handler
- 在 Agent Chat 页面接入对话
- 展示 `say`、`actions`、弱化展示 `reason`
- 增加错误兜底和超时处理

### 验收
- 用户输入后能得到结构化响应
- 前端能消费响应并回显
- schema 校验失败时不会崩溃

### Codex 输出要求
完成后汇报：
- GLM 接入方式
- schema 放在哪里
- fallback 如何处理
- 哪些动作已经可以执行

---

## Phase 3：音乐能力闭环

### 目标
打通搜索、推荐、播放、暂停、切歌。

### 任务
- 抽象 `music provider`
- 实现 `music.search`
- 实现 `music.recommend`
- 实现 `music.play/pause/next/current`
- 接入一个实际或 mock 音乐源
- 在 Now Playing 页面展示当前播放
- 在 Home 页面展示推荐结果
- 建立播放器状态管理

### 验收
- 通过指令可触发音乐动作
- 当前播放状态可展示
- 推荐结果能被解释

### Codex 输出要求
完成后汇报：
- 音乐 provider 接口定义
- mock 与真实源的切换方式
- 当前播放状态如何持久化

---

## Phase 4：记忆与偏好系统

### 目标
让 SkyMu 开始稳定记住用户。

### 任务
- 定义 memory / preference schema
- 建立 SQLite 数据表
- 支持保存喜欢/不喜欢/场景偏好
- 支持读取近期行为
- 把静态语料注入 Agent 上下文
- Preferences 页面支持增删改查
- Agent 在推荐时读取偏好

### 验收
- 偏好可持久化
- 刷新后不丢失
- 推荐结果受偏好影响

### Codex 输出要求
完成后汇报：
- 数据表设计
- 哪些偏好字段已接入
- Agent 如何读取偏好

---

## Phase 5：Today 与上下文注入

### 目标
让建议具备时间感和环境感。

### 任务
- 实现 `context.now()`
- 预留 `context.weather()`
- 预留 `context.calendarToday()`
- 实现 Today 页面结构
- 根据时间段生成今日建议
- 将 `taste.md`、`routines.md`、`mood-rules.md` 注入上下文
- 支持晨间/工作/夜晚不同 prompt 片段

### 验收
- Today 页面可生成内容
- 不同时间段建议有明显差异
- 规则文件可影响输出

### Codex 输出要求
完成后汇报：
- 上下文拼装顺序
- 时间/天气/日历哪些是 mock
- Today 页的数据流怎么走

---

## Phase 6：调度与语音系统

### 目标
让 SkyMu 具备轻度主动服务能力。

### 任务
- 实现 `scheduler.ts`
- 增加固定时间任务
- 实现 `tts.ts`
- 增加音频缓存
- 支持播报中断
- 处理 TTS 与音乐播放冲突
- 在 UI 中提供播报触发入口

### 验收
- 可手动或定时触发建议
- 可播报文本内容
- 音乐与播报不会混乱叠加

### Codex 输出要求
完成后汇报：
- 调度触发策略
- TTS 缓存策略
- 播放与播报协同策略

---

## Phase 7：质量、测试、性能与部署

### 目标
让项目进入可持续开发状态。

### 任务
- 为 Agent 核心逻辑补单元测试
- 为 memory / music 工具补测试
- 为关键页面补 E2E
- 优化首屏性能
- 增加错误边界
- 补部署文档
- 补架构说明图
- 补环境变量说明

### 验收
- 关键路径具备自动化测试
- 构建稳定
- 新开发者能按 README 启动项目

### Codex 输出要求
完成后汇报：
- 测试覆盖了什么
- 还有哪些高风险点未覆盖
- 部署前还缺什么

---

## 建议执行节奏

### Sprint A
完成：Phase 0 + Phase 1 + Phase 2

### Sprint B
完成：Phase 3 + Phase 4

### Sprint C
完成：Phase 5 + Phase 6 + Phase 7

原因：
- 先做壳与最小脑回路
- 再做音乐与记忆核心
- 最后补上下文、主动服务与质量建设

---

## 交给 Codex 的总执行指令

你正在实现项目 **SkyMu**。

在开始任何编码之前，请按以下顺序阅读并遵守：
1. `AGENT.md`
2. `PLAN.md`
3. `DESIGN.md`

执行要求：
- 使用 Next.js + TypeScript + Tailwind 构建一个 PWA
- 大脑模型统一使用 GLM
- 所有实现、重构、测试与文档工作由你（Codex）完成
- 优先保证模块边界清晰、结构化输出稳定、项目随时可运行
- 每次只推进一个明确阶段，不要无节制扩写无关代码
- 外部服务不确定时，先抽象 provider 并提供 mock，实现最小闭环
- 完成后必须说明：改了哪些文件、实现了什么、还缺什么、下一步建议是什么
- 每完成一个阶段，更新 `PLAN.md` 的进度状态

### 第一轮建议你执行的任务
1. 初始化项目骨架
2. 搭建 PWA 外壳
3. 落地基础设计 token 与五个页面骨架
4. 打通 GLM Agent 最小闭环

### 输出格式要求
每次阶段完成后，统一输出：
- Changed Files
- What Was Implemented
- Architectural Decisions
- Remaining Gaps
- Next Recommended Step
