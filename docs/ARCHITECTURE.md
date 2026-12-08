# 🏗️ 《滚雪球粘万兽！》技术架构与 Roblox Studio 1:1 复刻指南 (`ARCHITECTURE.md`)

> **工程技术栈**：Vite 6 + TypeScript 5（严格模式）+ Three.js 0.170 + Procedural Canvas Textures + Web Audio API（零外部贴图、模型与音频文件，零网络 404）。

---

## 一、 分层模块架构（`src/` 全量 63 个源文件零循环依赖）

```text
  src/main.ts
     │
     ▼
  src/core/GameEngine.ts  ──▶ 单向 50ms 节流只读快照 GameStateSnapshot ──▶ src/ui/* (Modern Toy-Box DOM/SVG)
     │        ▲                                                                   │
     │        └────────────────────── UIActionCallbacks 用户意图派发 ──────────────┘
     ├──▶ src/systems/*  (纯 TypeScript 逻辑/数值/存档状态机，可独立运行于 Node 测试与 Roblox Server)
     ├──▶ src/art3d/*    (纯 Three.js 程序化低模网格、0-GC 荣耀进化切换、60 FPS 远景裁剪)
     ├──▶ src/vfx/*      (对象池粒子系统、Hitstop/FOV/震屏与程序化 Web Audio 合成器)
     └──▶ src/config/*   (纯数据配置表与纯计算公式，依赖 src/shared/types.ts)
```

### 各目录精确职责
1. **`src/shared/types.ts`**：全仓库唯一的共享领域契约（世界、宠物、图鉴、任务、签到、成就、LiveOps、荣耀阶梯、`GameStateSnapshot`、`UIActionCallbacks`）。
2. **`src/config/`**（10 份只读配置与聚合导出模块）：
   - `worlds.ts`：`HOME_BASE_PLOTS`、`UNIFIED_WORLD_BOUNDS`、`PLAZA_CONFIG`、`WORLDS_CONFIG`（含亮丽高饱和 Toy-Box 光照色板）与 `getWorldIdForPosition()`、`getWorldEffectiveUnlockCost()`。
   - `pets.ts`：44 只图鉴表（`CORE_CODEX_SPECIES` 严格 40 只 + 4 只特别神宠含第 44 只 `secret_sunglasses_duck`）、4 档变异/星级/5 档体型倍率及权重函数。
   - `upgrades.ts`：雪球 3 维升级曲线、圣诞树 `Lv.1–50` 与转生公式、`getFeedCostCoins()`。
   - `shop.ts`：49 R$ 首充包、Pass A–D、全服事件 Dev Product 与 `PRESTIGE_TIERS_CONFIG`。
   - `liveops.ts`：6 套开局捏脸预设、3 种 5 分钟药水、8 档在线时长礼包、8 扇区转盘与 6 枚兑换码。
   - `easterEggs.ts`：8 大病毒式整活彩蛋配置 `EASTER_EGG_CONFIGS` / `EASTER_EGG_MAP` / `getEasterEggConfig()`。
   - `quests.ts` / `calendar.ts` / `achievements.ts`：12 条任务、12 日签到、9 大成就（含 `ach_prank_master` 与 `title_prank_master` 整活大师）与 `DEFAULT_GAME_SETTINGS`。
   - `index.ts`：统一聚合导出全部配置模块。
3. **`src/systems/`**（10 大业务子系统 + 存档向下兼容层 `_saveCompat.ts`）：
   - `EconomyManager`、`PetManager`、`FarmManager`、`EventManager`、`MonetizationManager`、`QuestManager`、`CalendarManager`、`AchievementManager`（支持 `easter_egg_count` 统计）、`LiveOpsManager`、**`EasterEggManager`**（8 彩蛋首发现/独立冷却/复触/`15s` 大头计时/8/8 全奖与旧档清洗）。
   - 与 Three.js / DOM **100% 解耦**，支持通过 `esbuild` 直接在 Node 环境跑 `tests/verify_systems.mjs`（18 / 18 PASS）。
4. **`src/art3d/`**（零外部资源程序化低模 3D 渲染）：
   - **`SkyDomeBuilder.ts`**：`createSkyDome()` 构建 `r=820m` 三段式渐变天空穹顶 Shader、20 朵 `InstancedMesh` 低模蓬松云与 4 大生态天象（极光/黄金日/双环土星/灯笼满月），随相机跟随锚定。
   - `PetFactory.ts`：10 套萌系 Q 版低模骨骼（高光萌眼 + 4 档变异着色 + 外挂踢腿动作）及第 44 只 **`secret_sunglasses_duck`** 墨镜整活鸭皇专属造型与摇摆步。
   - `AvatarFactory.ts`：Blocky Roblox 玩家/AI 模型、实时换肤换名牌 `updateAvatarAppearance`、**`setBigHeadMode`** 0-GC 大头整活模式、亮白贴纸名牌、0-GC 荣耀饰品与软接触阴影。
   - `SnowballMesh.ts`：4 种世界球皮程序化表面纹理（雪晶/椰壳/赛博六角/红金祥云）、Sticky Fever 双层脉冲光环、斐波那契球面 25 宠防穿模挂载与地面阴影。
   - `BaseBuilder.ts`：Modern Toy-Box 亮白大理石开放展台、奶油白圆角描边牌匾、雪砖迎宾纹理地板与积雪木栈道、左右 3D 升级台、C 位冠军展台、0-GC `.visible` Tier 0–4 基地/雪橇进化、垂直稀有度光柱与 3D 射线 `userData`。
   - `WorldBuilder.ts`：`buildUnifiedContinent()` 构建 940m 一体化大陆、4 主题高耸动态地标（W1 摩天轮/钟楼/高架火车、W2 灯塔/提基火山、W3 悬浮机甲星环、W4 盘龙宝塔天灯）、程序化纹理地面、8 大搞笑彩蛋 3D 道具与 `triggerEasterEggVisual()`、3 座主题世界牌楼大门、东西翼广场与 Boss/Top-3 领奖台及 `updateVisibilityForZ()` 视距裁剪。
5. **`src/core/`**：
   - `GameEngine.ts`：60 FPS 主循环（`toneMappingExposure = 1.12` / `2048px` 阴影）、50ms 节流 UI 快照、动态景深后拉 + `THREE.Raycaster` 3D 场景与彩蛋直点、Sticky Fever & 80ms Hitstop 联动、烟囱大炮 `2.2s` 抛物线飞天特技 / UFO `2.0s` 悬浮转圈 / 红按钮 `15s` 大头整活、`window.__gameDebug` 调试接口。
   - `SnowballController.ts`：假物理滑动碰撞、连粘 5 次 8s Fever、磁吸、`addDiameterBonus`/`setForcedVerticalOffset` 特技接口与 3 座大门交互。
   - `AIAgents.ts`：5 名 AI 玩家常驻 W1–W4 各自赛道刷球并周期瞬回展示大道炸宠炫耀，驱动排行榜与雷达实时同步。
   - `WorldManager.ts` / `InputManager.ts` / `TutorialGuide.ts` / `SaveManager.ts`：`SkyDomeHandle` 三段渐变天空平滑插值与跟随、`Q/E`+右键旋转相机、地面流光箭头与 `discoveredEasterEggIds` 版本号存档迁移。
6. **`src/vfx/`**：对象池管理爆炸/雪花/金币流/五彩纸屑/水花/十连烟花/舞池光环/UFO光束粒子（`ParticleSystem` + `triggerEasterEggParticles`）、Web Audio 实时合成 BGM 与 7 套喜剧彩蛋音效（`SoundEngine` + `playEasterEggSfx`）、顿帧震屏/FOV（`JuiceEffects`）。
7. **`src/ui/`**：严格遵守 **2025–2026 Modern Toy-Box** 规范的零豆腐块（全纯内联 SVG `svgIcons.ts` 含 `egg`/`duck`/`sparkleStar` + CSS 金币徽章）、零暗石板背景、零旧塑料高光条、零 `backdrop-filter`、全按钮 `>= 44×44px` 与移动端抽屉收纳体系；`QuestsModal.ts` 内嵌「搞笑彩蛋 (X/8)」页签，`UIManager.ts` 提供轻量彩蛋欢呼横幅（`.easter-egg-banner`）。

---

## 二、 UI 设计 Token 体系与自动化审计

项目内置两套配套规范与零依赖审计脚本（位于 `.agents/skills/`）：
- 设计规范：[`roblox-ui-design-system/SKILL.md`](../.agents/skills/roblox-ui-design-system/SKILL.md)
- 视觉审计：[`roblox-ui-visual-audit/SKILL.md`](../.agents/skills/roblox-ui-visual-audit/SKILL.md)

执行严格扫描命令（已集成至 `package.json`）：
```bash
npm run audit:ui
```
当前结果：**`src/ui` 21 份文件 + `index.html` 均达到 `ERROR: 0 | WARN: 0 | INFO: 0`**。

---

## 三、 1:1 Roblox Studio（Luau）复刻映射路线

| Web 模块 / 目录 | Roblox Studio 对应落点 | 复刻要点 |
| :--- | :--- | :--- |
| `src/shared/types.ts` + `src/config/*.ts` | `ReplicatedStorage/Shared/Types.luau` + `Config/*.luau` | 直接 1:1 译为 Luau `--!strict` 类型表与常量 `ModuleScript`，保持数值阶梯完全一致 |
| `src/systems/*` + `SaveManager.ts` | `ServerScriptService/Systems/*.server.luau` | 经济/抽取/兑换码/解锁门槛全量放服务端权威校验；存储接入 **`ProfileService` / `DataStore2`**；模拟 R$ 替换为真实 **`MarketplaceService`** 校验 |
| `src/core/AIAgents.ts` | 真实多人服务器（`Players.MaxPlayers = 6~10`） | 由真实同服玩家替代 5 个 AI 房客；空余展示槽仍可选留 1~2 名引导展示 NPC |
| `src/core/SnowballController.ts` + `GameEngine.ts` | `StarterPlayerScripts/SnowballClient.client.luau` + `RunService.Heartbeat` | 假物理球体滚动、CFrame 叉乘自转、25 宠球面 `Weld` 挂载（防引擎卡顿）、3 座主题大门与 `ProximityPrompt` / `ClickDetector` 交互 |
| `src/art3d/*` | `Workspace/UnifiedContinent` + `ReplicatedStorage/Assets` | `BasePlot` 底座及 Tier 0–4 宫殿进化结构按属性开关显隐/透明度；远距区段利用 Roblox `StreamingEnabled` 裁剪 |
| `src/vfx/*` | `SoundService` + `ParticleEmitter` + `TweenService` | 保留 Sticky Fever 递增音高、`80ms` Hitstop 震屏（`Camera.CFrame` 微偏移）与弧线飘字金币 |
| `src/ui/styles.css` + `src/ui/*` | `StarterGui` + **`StyleSheet` / `StyleRule` / `StyleDerive`** | 将 `:root` 亮冰白/奶油色 Token 映射为 `StyleSheet:SetAttribute`，`UICorner` / `UIStroke` / `UIGradient` 对应糖果斜纹页眉与 3D 按钮押唇 |
