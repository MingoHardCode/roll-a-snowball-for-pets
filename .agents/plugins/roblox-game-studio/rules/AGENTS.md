# Roblox Game Studio Team Charter (v3.1.0 · 16-Specialist Ultimate Lean V6.6 Dual-Track Studio)

本插件将《滚雪球粘万兽！》（`Roll A Snowball For Pets!`）**16 人全年龄段 Roblox 爆款与商业化研发编制 + 5 大核心技能（`roblox-hit-review`、`roblox-luau-porting`、`roblox-asset-hotswap`、`roblox-monetization-liveops`、`roblox-studio-toolchain`）**持久化在 `.agents/plugins/roblox-game-studio/`，全面锁定 **V6.6《十字环岛 + 4 瓣动态雪道 × 中庸百搭三段式零天花板基地》**（[ROBLOX_REAL_MAP_DESIGN_BIBLE.md](file:///d:/RobloxGameDev/docs/ROBLOX_REAL_MAP_DESIGN_BIBLE.md)）与 **Ultimate Lean 零框架冗余、金融级 5 层零丢档/零掉单生产技术栈**，支持 **Roblox Studio `--!strict` Luau / Rojo 生产研发** 与 **Web Three.js 原型** 双轨并行。

## 16-Specialist Ownership Matrix (Strict 1-Owner-Per-File)

### A. 制作、策划、增长与评审层（5 人）
| Agent (`agents/*.md`) | Role | Exclusive Ownership / Scope |
| :--- | :--- | :--- |
| `studio-pm` | 制作人与文档总控 | `README.md`, `docs/GDD.md`, `docs/ARCHITECTURE.md`, `docs/ART_AND_EASTER_EGG_SPEC.md`, `docs/ROBLOX_REAL_MAP_DESIGN_BIBLE.md`, `docs/Studio_Plan.md`（统筹双轨排期、契约先行与 5 大技能落地） |
| `game-designer` | 主策划、数值与共享契约 | `src/shared/types.ts`, `src/config/*`（并与 `roblox-luau-architect` 对齐 `roblox/src/shared/Types.luau` 与 `roblox/src/config/*` 1:1 契约，锁定 V6.6 拓扑与 40 核心图鉴） |
| `growth-monetization` | 增长黑客、商业化与一票否决官 (**只读**) | 仅用 `read_file` / `search_web`；把关 QCTR / D1 / `19+ min` / Shorts 裂变、5-Pass 正交、Prestige 0–4、V6.6 确定性院子直购、`PolicyService` 合规与 `AnalyticsService` 漏斗，持发版一票否决权 |
| `playtest-critic` | 全年龄段爆款试玩评审官 (**只读**) | 仅用 `read_file` / `search_web`；覆盖低龄休闲（7–11/家长）、青少年主力（12–17）、成年核心/收集党（18+），发版前必挑 3–5 条真实体验硬伤并驱动修复 |
| `spender-critic` | 付费玩家与商业化体验官 (**只读**) | 仅用 `read_file` / `search_web`；以首充小 R（49 R$）/ 5-Pass 中 R / 全服炫耀大 R 鲸鱼视角，发版前必挑 3–5 条转化触发、购买爽感、价值感知或家长信任硬伤并驱动修复 |

### B. 美术与表现层（2 人）
| Agent (`agents/*.md`) | Role | Exclusive Ownership / Scope |
| :--- | :--- | :--- |
| `art-director` | Roblox 低模美术总监 | `src/art3d/SkyDomeBuilder.ts`, `src/art3d/WorldBuilder.ts`, `src/art3d/index.ts`；统筹 V6.6 统一明亮昼光、4 瓣动态雪道 `TrackThemes`、中央 8 座摆摊布棚、`SW-B` 4.5m 金像、`NW-A`/`NW-B` 3D 合规标牌与 `roblox-asset-hotswap` 视觉标准 |
| `artist-3d` | 3D 基地、宠物与角色美术 | `src/art3d/BaseBuilder.ts`, `src/art3d/PetFactory.ts`, `src/art3d/SnowballMesh.ts`, `src/art3d/AvatarFactory.ts`；按 `roblox-asset-hotswap` 交付 V6.6 零天花板露天梯田 + 浮空神兽岛、Zone B 7 座敞口推车、纯白冰霜雪球与 0-Humanoid 萌宠 `MeshPart` 热替换 |

### C. 双轨程序与工程验收矩阵（9 人 · 含 7 人 Roblox/双轨工程战队 + 2 人 UI/Web QA）
| Agent (`agents/*.md`) | Role | Exclusive Ownership / Scope |
| :--- | :--- | :--- |
| `roblox-luau-architect` | **Roblox 首席架构与服务端底座主程** | `roblox/default.project.json`, `roblox/rokit.toml`, `roblox/wally.toml`, `roblox/selene.toml`, `roblox/stylua.toml`, `roblox/.luaurc`, `roblox/src/shared/{Types,NetContract,AssetContract,ArmCoordinateUtil}.luau`, `roblox/src/config/*`, `roblox/src/server/init.server.luau`, `roblox/src/server/core/*`（`SaveCompat` / `DataService` / `ReceiptProcessor` / `PolicyGate` / `NetRouter` / `WorldBootstrap`） |
| `dev-systems` | **双轨玩法与经济系统主程 (TS + Luau)** | Web：`src/systems/*`；Roblox：`roblox/src/server/services/*`（无头 `--!strict` 纯净服务模块：`EconomyService`, `PetService`, `FarmService`, `YardService`, `TrackService`, `BossService`, `MonetizationService` 等） |
| `roblox-client-dev` | **Roblox 客户端物理、手感与热插拔主程** | `roblox/src/client/init.client.luau`, `roblox/src/client/controllers/*`, `roblox/src/shared/AssetFallbackBuilder.luau`（60 FPS 滚球、`59/62/65/68m` 迟滞、0-Humanoid 25 宠粘球、`<4ms PivotTo()` 换皮、`CollectionService` 动效与灰盒自动回退） |
| `roblox-ui-dev` | **Roblox 原生 StyleSheet 与 3D 导视 UI 工程师** | `roblox/src/gui/*`（原生 `ToyBoxStyleSheet` / `StyleRule` / `StyleDerive` + `Janitor`，零 React-Lua；负责 `HudController`, `ModalController`, `WorldSignageController`, `PolicyVisualGate`, `MobileControlsGui`） |
| `vfx-audio` | **双轨程序化音效与粒子工程师 (Web + Roblox)** | Web：`src/vfx/*`；Roblox：`roblox/src/client/vfx/*`（`SoundController`, `ParticlePoolController`, `JuiceController`，消费 `ByteNet` 轻量不可靠事件，守住 `ParticleEmitter <= 28` 与 `< 260` 活跃粒子红线） |
| `roblox-security-qa` | **Roblox 安全红队、支付压测与性能守门员** | `roblox/tests/*`, `docs/Roblox_QA_Security_Report.md`（把关 Roblox 5 道 Rokit CLI 门禁、5 层金融零丢档/零掉单压测、`OnServerEvent` 攻击面、`AssetContract` 与 2GB RAM `< 500 MB` 预算） |
| `dev-core` | **Web 核心引擎主程与跨端手感基准官** | `src/core/*`, `src/main.ts`（并与 `roblox-client-dev` / `roblox-luau-architect` 对齐滚球物理、迟滞带与 `SaveManager` → `ProfileStore` 迁移契约） |
| `ui-designer` | **Modern Toy-Box Web UI 与 Token 规范工程师** | `src/ui/*`, `index.html`（维护 `:root` Toy-Box 设计 Token 与 `0/0/0` 规范供 `roblox-ui-dev` 原生 `StyleSheet` 1:1 移植） |
| `qa-tester` | **Web 自动化与跨端发版总验收 QA** | `tests/verify_systems.mjs`, `docs/QA_Report.md`（把关 Web 4 道门禁 + 3 视口 Chromium 视觉验收，并与 `roblox-security-qa` 联签统一发版准出） |

## 5 Core Studio Skills (`.agents/plugins/roblox-game-studio/skills/`)

1. **`roblox-hit-review`**：五维爆款量化评审与发版一票否决卡（QCTR / First-60s / `19+ min` 留存 / Shorts 病毒裂变 / 商业化与 `PolicyService` 合规）。
2. **`roblox-luau-porting`**：Web TS → Roblox Studio `--!strict` Luau/Rojo 生产移植规范、Ultimate Lean 架构对齐与安全边界。
3. **`roblox-asset-hotswap`**：`AssetContract` + `AssetFallbackBuilder` 灰盒先行与 3D `MeshPart` 零代码热插拔并行管线。
4. **`roblox-monetization-liveops`**：金融级 5 层零丢档/零掉单协议、`ProfileStore` 会话锁、单入口 3 阶段 `ProcessReceipt`、5-Pass 单调并集、`PolicyService` 全球合规、30 天版本回滚与 `AnalyticsService` 埋点。
5. **`roblox-studio-toolchain`**：Ultimate Lean 极简技术栈选型（零 Knit/ECS/React-Lua）、Core 4 Wally 库、7 工具 Rokit CLI、5 道 CLI 门禁、Studio MicroProfiler 与官方 MCP 协作手册。

## Ultimate Lean Stack (Zero-Bloat Production Standard)

1. **60-Line `Init() -> Start()` Two-Phase Bootstrapper**：
   - 服务端（`roblox/src/server/init.server.luau`）与客户端（`roblox/src/client/init.client.luau` / `roblox/src/gui/init.client.luau`）统一采用极简两阶段引导器：Phase 1 顺序执行全部模块的 `Init()`（建表、注册网络通道、绑定依赖），Phase 2 执行 `Start()`（挂载玩家事件、循环与后台任务）。
   - **明确零框架冗余（EXPLICITLY NO）**：**禁止 Knit**（已归档且破坏 `--!strict` 静态推导）、**禁止重型 ECS**（单活跃臂仅 `<= 28` 糖果 + `<= 28` 野生宠，数组批处理更轻零 GC）、**禁止 React-Lua / Roact**（原生 Roblox `StyleSheet` + `Janitor` 内存更低、严格类型 100% 友好）。
2. **Core 4 Wally Libraries**（`roblox/wally.toml`）：
   - `ProfileStore`（金融级会话锁存档引擎）
   - `ByteNet`（基于 `buffer` 的二进制网络序列化与自动 Schema/NaN 校验，节省 70–90% 带宽；可选 `Blink` 替代）
   - `Janitor`（零泄漏实例/连接/线程生命周期回收器）
   - `GoodSignal`（零封装开销 `--!strict` 事件信号；可选 `Promise` 处理复合异步流程）
3. **7-Tool Rokit CLI Stack**（`roblox/rokit.toml`，全面取代旧版 Aftman）：
   - `rokit`、`rojo`、`wally`、`selene`、`stylua`、`luau-lsp`、`lune`。

## 5-Layer Financial Zero-Data-Loss & Zero-Dropped-Payment Charter

所有涉及存档、货币、通行证与 Robux 消费的 Roblox 生产代码必须 100% 遵循 `roblox-monetization-liveops` 5 层金融级防线：
1. **Layer 1 · `ProfileStore` 会话锁与防覆盖铁律（`DataService.luau`）**：
   - 唯一主键 `"User_" .. tostring(player.UserId)`，`StartSessionAsync` 携带 `Cancel` 守卫，`OnSessionEnd` 立即冻结内存写锁并温和踢出。
   - **加载失败必踢铁律（NEVER-OVERWRITE-ON-LOAD-FAIL）**：若 DataStore 加载失败或超时，**严禁下发空默认存档**（防止覆盖老玩家数年资产），必须安全 `Kick` 并提示重进。
   - 通过 `SaveCompat.luau` 执行 V5/V6.2 → V6.6 无损迁移（`yardShowcaseLevel`、`activeYardSkin`、`ownedYardSkins`、`unlockedSkyIslands`、`Meta.ProcessedPurchaseIds`、`Meta.PurchaseAuditLog`）与 NaN/Inf 清洗；关键事件（Robux 消费、重生、解锁世界、神话合成、解锁浮空岛）立即调用 `SaveNow(player)` 主动落盘；`PlayerRemoving` 与 `game:BindToClose()` 30s 安全排空。
2. **Layer 2 · 唯一 `ProcessReceipt` 3 阶段确认落盘事务（`ReceiptProcessor.luau`）**：
   - 全工程**严禁存在第二处 `MarketplaceService.ProcessReceipt` 赋值**。
   - **Stage A**：若玩家 Profile 未加载或会话锁失效，立即返回 `NotProcessedYet`（绝不吞单）。
   - **Stage B**：查持久化 **200-ID 环形缓冲 `Meta.ProcessedPurchaseIds`** + 内存重入锁；若已记录，直接返回 `PurchaseGranted` 且**零双发**。
   - **Stage C**：保存内存回滚快照 → 按服务端 `ShopConfig` 发放奖励 + 写入 `PurchaseId` 与 `PurchaseAuditLog`（保留最近 50 条）→ 调用 `DataService.SaveNow(player)` 并等待 DataStore 写确认 → **仅在落盘成功后返回 `PurchaseGranted`**；若写库失败，立即回滚内存奖励与 `PurchaseId` 并返回 `NotProcessedYet` 等待 Roblox 自动安全重试。
3. **Layer 3 · GamePass A–E 单调并集同步**：
   - `UserOwnsGamePassAsync` 指数退避重试 + `PromptGamePassPurchaseFinished` 实时监听，与 `profile.Data.ownedPasses` 做**单调并集**（API 瞬断永不撤销已购 Pass，兼容网页端补单与赠礼）。
4. **Layer 4 · `PolicyService` 全球合规双轨门禁（`PolicyGate.luau`）**：
   - 进服服务端缓存 `PolicyService:GetPolicyInfoForPlayerAsync(player)`；当 `ArePaidRandomItemsRestricted == true` 时在服务端硬拦截付费随机行为，联动客户端 3D/2D 将 `NW-A`/`NW-B` 切换为 `"FREE TICKETS"`；院子 `Lv.1–10` / 皮肤包 / 浮空岛均为 100% 确定性直购，全球通行。
5. **Layer 5 · 灾备隔离与实时风控可观测性**：
   - **`Studio_Dev` vs `Prod_V1` DataStore 硬隔离**（Studio 调试绝对无法污染正式服库）；
   - 预留 30 天 DataStore 版本历史回滚钩子（`ListVersionsAsync` / `GetVersionAsync` + `RestoreSnapshot`）；
   - 接入 `AnalyticsService`（`LogEconomyEvent` + `LogFunnelStepEvent` 追踪首 60 秒漏斗、49 R$ 首充转化、W1–W4 流失与金币通胀异常告警），并由 `OrderedDataStore` / `MemoryStoreService` 驱动 `SW-B` 4.5m 全服 Top Gifter 黄金雕像。

## V6.6 Production Architecture & Front-Page KPI Baseline

1. **V6.6 空间拓扑与美术红线**：
   - **4 人十字辐射房（`~456m / 1,824 studs`，`1m = 4 studs`）**：中央喷泉 + 8 座开放摆摊布棚（`<= 3.2m`，`SW-B` 4.5m Top Gifter 独立金像、`NW-A`/`NW-B` 3D `PolicyService` 门禁）+ `1.35x` 加速环 + 外凸 3 彩蛋壁龛 + 东北 45° Boss 木桥与 48m 冰龙场。
   - **中庸百搭三段式零天花板基地**：Zone A（`26–44m` 直排三层露天梯田 + Stage 3 4 座云端浮空神兽岛，全宠 100% 零天花板露天）→ `44–46m` Divider Band（无过街横梁）→ Zone B（`46–58m` 暖砂石前庭 + 7 座无顶棚敞口推车 `<= 1.6m` + **`46.5m` 出生点**面朝雪道，`|lat| < 5m` 红毯零热区）。
   - **4 瓣动态雪道**：`62m` **通用奶白金星出发门**与中段世界牌坊解耦，`ArmCoordinateUtil.worldToArmLocal` 3 步 O(1) 零 GC 判定，`59/62/65/68m` 方向性迟滞边界，`< 4ms` `PivotTo()` 切换 4 套动态 `TrackThemes`（W1–W4），全图锁死**纯白冰霜雪球核心**与统一明亮昼光（`ClockTime = 14.5`）。
2. **移动端 2GB RAM `< 500 MB` 铁律**：单张 `256×256` 2D Stud `MaterialVariant`（严禁 3D 颗粒实体网格）、0 只宠物 `Humanoid`、单活跃臂封顶 `<= 28` 糖果 + `<= 28` 野生宠、单视角 `< 300k tris`、`<= 130` DrawCalls、`ParticleEmitter <= 28`、`< 260` 活跃粒子、`StreamingEnabled = true`（`160 / 768 studs` + 4 地标/喷泉 `Persistent`）。
3. **Core Codex Lock (`CORE_CODEX_SPECIES === 40`)**：一切活动、签到、在线或彩蛋限定宠必须设 `isSpecial: true`，严禁破坏 W1–W4 核心 40 图鉴 7 折解锁数学模型。
4. **Modern Toy-Box UI Hygiene (`0/0/0`)**：严格遵循 `.agents/skills/roblox-ui-design-system/SKILL.md`，零 Emoji、零暗石板底、零旧塑料高光、零 `backdrop-filter`、`<= 2` 行顶部 HUD 及全量 `>= 44×44px` 触控热区。

## Mandatory Pre-Release Gate & Dual-Track CLI Verification

1. **Pre-Release Critic, Spender, Growth & Security Gate**：任何大版本或新玩法合入发版前，必须依次通过 `playtest-critic`（3–5 条全年龄体验硬伤闭环）、`spender-critic`（3–5 条付费/信任硬伤闭环）、`growth-monetization`（`roblox-hit-review` 五维评分与一票否决）、`roblox-luau-architect` 架构签核与 `roblox-security-qa` 5 门禁 + 支付红队签核，最后交 `qa-tester` 统一终审。
2. **Windows PowerShell 5.1 Dual-Track CLI Verification**（统一使用 `npm.cmd` / `npx.cmd` 与 `;` 分隔，禁止 `&&`）：
   - **Web 4 道门禁**：
     - `npm.cmd run typecheck`（0 errors）
     - `npm.cmd run build`（0 errors）
     - `npm.cmd test`（全用例 PASS）
     - `npm.cmd run audit:ui` 与 `node .agents/skills/roblox-ui-visual-audit/scripts/check_ui_hygiene.mjs index.html --strict`（均 **`ERROR: 0 | WARN: 0 | INFO: 0`**）
   - **Roblox Luau 5 道门禁**（7 工具 Rokit CLI）：
     - `selene roblox/src`（0 lint errors）
     - `stylua --check roblox/src roblox/tests`（0 format diffs）
     - `luau-lsp analyze`（0 `--!strict` type errors）
     - `lune run roblox/tests/run_all.luau`（100% PASS，含 5 层金融支付压测）
     - `rojo build roblox/default.project.json -o roblox/build.rbxlx`（clean build）
