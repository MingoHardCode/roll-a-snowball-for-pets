# 🏗️ 《滚雪球粘万兽！》技术架构与 Roblox Studio 1:1 复刻指南 (`ARCHITECTURE.md`)

> [!NOTE]
> **V6「十字环岛」地图已采纳（待开发）**，规格与需改模块清单见 [V6_CROSSROAD_MAP_SPEC.md](./V6_CROSSROAD_MAP_SPEC.md)。下面的空间布局章节仍是当前代码的 **V5 实现**，会在 V6 开发完成后替换。

> **工程技术栈**：Vite 6 + TypeScript 5（严格模式）+ Three.js 0.170 + Procedural Canvas Textures + Web Audio API（零外部贴图、模型与音频文件，零网络 404）。
> **V5 核心空间与性能架构**：**一排 4 户 `28×28m` 联排前院（`z=44`, 6m 巷距）× 门前横向商业开箱长街（`z=16`, 限高 `<= 3.5m`）× 步行/滚球 6m 迟滞状态机 × 云端 3 岛高空 `fog: false` LOD 天际线 × 3 远距按需流式宽阔浮岛（间距 `>= 2,400m` / Roblox `>= 2,000 studs`）**，客户端显存与活跃实体恒定 **`O(1)`**，支撑 10–50+ 主题世界稳 **`60 FPS`**。

---

## 一、 分层模块架构（`src/` 全量 62 个 `.ts` 源文件零循环依赖）

```text
  src/main.ts
     │
     ▼
  src/core/GameEngine.ts  ──▶ 单向 50ms 节流只读快照 GameStateSnapshot ──▶ src/ui/* (Modern Toy-Box DOM/SVG)
     │        ▲                                                                   │
     │        └────────────────────── UIActionCallbacks 用户意图派发 ──────────────┘
     ├──▶ src/systems/*  (纯 TypeScript 逻辑/数值/体验券/存档状态机，100% 解耦可独立跑 Node 测试与 Roblox Server)
     ├──▶ src/art3d/*    (中心广场 + 云端 3 岛 LOD + 按需浮岛 disposeObject3DTree、InstancedMesh 与共享材质/食物池)
     ├──▶ src/vfx/*      (InstancedMesh 对象池粒子系统、Hitstop/FOV/震屏与程序化 Web Audio 合成器)
     └──▶ src/config/*   (纯数据配置表与纯计算公式，依赖 src/shared/types.ts)
```

### 各目录精确职责与 V4 关键符号
1. **`src/shared/types.ts`**：全仓唯一领域契约，含 `PlayerLocomotionMode`（`'walking' | 'rolling'`）、`TrialVoucherId`（`'portable_beam' | 'super_magnet'`）、`NorthGateConfig`、`FloatingIslandPadConfig`、`FragileWallConfig`、`TrialPetState`、`HitchhikeState`；扩展 `PassId`（含 `'pass_e'`）、`UpgradeId`（含 `'stamina_boots'`）、`BasePlotLayout`（含 `staminaStationOffset`、`portalCannonOffset`）、`PlayerSaveData`（含 `upgrades.staminaBootsLevel`、`activeTrialVouchers`、`trialPet`、`lastActiveIslandWorldId`）、`GameStateSnapshot`（含 `hasPortableBeamAccess`、`hasSuperMagnetAccess`、`trialVouchersRemainingSec`、`hitchhike`、`activeTrialPet`、`isOnFloatingIsland`、`canLaunchFrontline`）及 `UIActionCallbacks`（含 `onReturnToHub`、`onLaunchFrontline`、`onHitchhikeNeighbor`、`onHitchhikeWorld`、`onUnstuckToHub`）。
2. **`src/config/`**（10 份只读配置模块）：
   - `worlds.ts`：V5 一排 4 户联排 `HOME_BASE_PLOTS`（`Slot 0..3`，`28×28m`，`z=44`, `x=-17/+17/-51/+51`, `facingAngleY=0`）、北墙 5 门 `NORTH_WORLD_GATES`（`z = 2`）、`PLAZA_CONFIG`（`podiumPosition (-56,0,16)`、`shopWheelPosition (-34,0,16)`、`partyAltarPosition / topGifterStatuePosition (26,0,16)`、`campfirePosition (54,0,16), r=9.5`、`bossPosition (96,0,-34)`、`startLineZ = 2`、`hysteresisWalkZ = 4`、`hysteresisRollZ = -2`、`boulevardSpeedMultiplier = 1.35`、`boulevardHalfWidth = 64`）、`UNIFIED_WORLD_BOUNDS`（`{-92..118, -200..96}`）、`STANDARD_FLOATING_ISLAND_PADS`（回收圈 `(0,0.2,86) r=9.5m` / 返回门 `(-36,0.2,96) r=6.5m`）、`WORLDS_CONFIG`（`w1` 中心岛 + `w2(2400,0,0)` / `w3(0,0,-2400)` / `w4(-2400,0,0)` 浮岛）及 `getWorldIdForPosition()`、`getWorldBounds()`。
   - `shop.ts`：V4 **5 大正交黄金 Pass**（`pass_e` 149 R$、`pass_b` 199 R$、`pass_a` 149 R$、`pass_c` 299 R$、`pass_d` 249 R$，全 `< 400 R$`）、首充加赠 10 分钟 `portable_beam` 体验券与 3 个全服派对 Dev Product。
   - `upgrades.ts`：`SNOWBALL_ONLY_UPGRADE_IDS`（`initial_radius`, `roll_growth`）、`STAMINA_UPGRADE_IDS`（`move_speed`, `stamina_boots`）及 `getSprintCooldownSec(staminaBootsLevel)`（`Lv.1 = 3.2s → Lv.15 = 1.8s`）。
   - `liveops.ts` / `easterEggs.ts` / `pets.ts`（`CORE_CODEX_SPECIES === 40`）/ `quests.ts` / `calendar.ts` / `achievements.ts` / `index.ts`：`PLAYTIME_REWARDS_CONFIG` 在 `pt_2`（3min）赠 5min `portable_beam`、`pt_3`（5min）赠 5min `super_magnet`；8 大彩蛋坐标全部对齐 V4 零重叠平面。
3. **`src/systems/`**（10 大无头纯 TS 业务子系统 + `_saveCompat.ts`）：
   - `EconomyManager`：支持 `stamina_boots` 读写与 `getSprintCooldownSec()`；接入 `getTrialVoucherRemainingSec` 与 `getActiveTrialPet` 外部钩子；新增 `hasPortableBeamAccess()`、`hasSuperMagnetAccess()`、`getSuperMagnetRadiusBonus()`（`+0.65`）与 `getTrialPetCoinsPerSec()`。
   - `MonetizationManager`：支持 `'pass_e'` 幂等购买推进 Prestige；`buyStarterPack` 通过 `setTrialVoucherGranter` 自动赠送 `600s` `portable_beam` 体验券。
   - `LiveOpsManager`：实现 `grantTrialVoucher()`（有效期可叠加）、`getTrialVoucherRemainingSec()`、`getAllTrialVouchersRemainingSec()`、`grantTrialPet()` 及 `tick()` 自动清理过期药水/体验券/试用神龙。
   - `FarmManager`：`computeEffectiveWorldMultiplier()` 按球内宠物所属世界结算倍率；`collectPinataPop` 支持 `hitchhikeCapMult` 硬封顶。
   - `_saveCompat.ts`：`normalizeLoadedSave()` 清洗 `staminaBootsLevel`、`ownedPasses`（含 `pass_e`）、过期 `activeTrialVouchers`、`trialPet` 与 `lastActiveIslandWorldId`。
4. **`src/art3d/`**（零泄漏、合批化、按需加载/卸载的程序化 3D 渲染层）：
   - **`WorldBuilder.ts`**：
     - 中心岛构建 `x ∈ [-92,+118], z ∈ [-4,+136]` 开放中央大广场、`30m` 中轴黄金大道、限高 `<= 3.5m` 四角商业/社交设施、北墙 5 门 `NorthWorldGateHandle`（`z = 2`）、东侧 `(+96,-34)` 收束版 Boss 台与 W1 `InstancedMesh` 赛道；
     - 新增高空 **`SkyIslandLodHandle`**（`w2 (+145,+82,-235)`、`w3 (-165,+104,-265)`、`w4 (+18,+126,-330)`，全材质 **`fog: false`**，每岛 6 Mesh，3 岛合计 `<= 18 DrawCalls`，支持 `updateSkyIslands(dt, unlockedWorlds)` 与 `getSkyIslandWorldPosition(worldId)`）；
     - 远距浮岛按需调用 `ensureFloatingIsland(worldId)`（自动挂载南端免费回收圈 `(0,0.2,+86)` `island_recycle_pad` 与免费返回门 `(-36,0.2,+96)` `island_return_portal`、2 道 `FragileWallHandle` 与云环 `InstancedMesh`），离开调用 `unloadFloatingIslandsExcept(keepWorldId)` + **`disposeObject3DTree(root)`** 彻底释放非共享显存；`createFoodMesh` 复用模块级 `foodCache`。
   - **`BaseBuilder.ts`**：瘦身单基地为 `28×28m`（`half = 14m`），右前新建【人物体力/疾风靴训练台】(`stamina_station`)、右侧翼新建 `< 10` Mesh 进度拱门/空降炮（`player_launch_cannon` / `neighbor_portal`），提供 `triggerSkyBeamArrival()`（0-GC 1.6s 天降炫光柱）与 `getInteractiveStationWorldPositions()`。
   - **`SnowballMesh.ts`**：新增 `setLocomotionMode('walking' | 'rolling')`（`0.18s` 平滑缩放至 `0.45m` 迷你球）、P2 双圣诞精灵无人机 + 超导磁力环 `setSuperMagnetVisual(active)`（0-GC 预分配）与 P1 彩虹螺旋冲天光柱 `triggerBeamPopVisual()`。
   - **`PetFactory.ts`**：`petMatCache` 全局共享材质缓存，移除微部件 `castShadow/receiveShadow` 改为根节点单个共享地面软接触阴影。
5. **`src/core/`**（O(1) 活跃窗口与零互噬引擎层）：
   - **`SnowballController.ts`**：实现 `WALKING ↔ ROLLING` 6m 迟滞状态机（`z >= +4` 归城自动触发 `cashoutAtHomePadWithoutTeleport()` 再收球、`z <= -2` / Boss 圈 `<= 22m` / 浮岛切 `'rolling'`）、广场 `20 m/s` + 中轴 `1.35x` 加速、严格 `z <= -4` 刷怪边界（广场零刷怪）、浮岛南端免费回收圈/返回门检测、当前岛上限 `<= 28 食物 + <= 28 野生宠`、P2 `+0.65` 超导磁吸与浮岛 O-Ring 自动闭环、P1 `beamPopInPlace()`（30% 热启动 + 6 颗纯涨金糖）、`getSprintCooldownSec()` 冲刺冷却、`fragileWalls` 与 `onSmartReplacePet` / `onPetTooBigReject`。
   - **`WorldManager.ts`**：切入浮岛触发 `ensureFloatingIsland` + `unloadFloatingIslandsExcept` + 即时 `applyLightingImmediate(worldId)` 保证天空零串色。
   - **`AIAgents.ts`**：5 名 AI 跨图分布，进广场同步切 `walking` 态（禁巨球入广场），浮岛常驻 `< 2` 时启用纯视觉 `mirrorBuddy`，远程炸宠回调 `(slotIndex, worldId, accentColor)` 驱动云端岛屿光柱弧线；`getSnapshots()` 维持 `0.2s` (5Hz) 缓存。
   - **`GameEngine.ts` / `TutorialGuide.ts` / `SaveManager.ts` / `InputManager.ts`**：对接体验券与 `w2` 解锁赠 5min 券、`updateSkyIslands`、中央广场纯射线点击零碰瓷弹窗、零互噬 `R/H/T` 与 `onUnstuckToHub` 权限门禁、Boss 安全传送 `(78, 1.5, -22)` 立即切 `'rolling'`、`0.6s` 空降炮飞跃与 `0.25s` 节流 `syncSnowballModifiers()`。
6. **`src/ui/`**（Modern Toy-Box 零豆腐块 UI）：`ShopModal.ts`（5 大黄金 Pass `1 + 2×2` 无孤儿卡 + `.shop-voucher-badge`）、`UpgradeModal.ts`（雪球/体力/圣诞树 3 页签）、`HUD.ts`（`<= 2` 行顶栏 + `.hud-mode-badge` + `.hud-voucher-badge`）、`MobileControls.ts`（按 `hasPortableBeamAccess` 与 `locomotionMode` 动态呈现 `R/H/T` 与免费实体引导）、`SettingsModal.ts`（卡死脱困钮）、`svgIcons.ts`（纯内联 SVG `beam`/`drone`/`cannon`/`dragon`）。

---

## 二、 Web Three.js 性能与 UI 自动化门禁

| 维度 | 硬性指标 | 核心技术保障 |
| :--- | :--- | :--- |
| **渲染与帧率** | 活跃 DrawCall **`< 120`**（移动端 **`< 90`**）、高空 3 岛 LOD **`<= 18 DrawCalls`**、稳 **`60 FPS`** | 仅驻留 1 个活跃真实场景（中心岛 OR 当前浮岛）；`InstancedMesh` 合批；`PetFactory` 去微部件阴影改单圆影 |
| **显存与内存** | 连续切岛 / 挂机 30 分钟 `renderer.info.memory` **零泄漏** | `unloadFloatingIslandsExcept` + `disposeObject3DTree`；`petMatCache` / `foodCache` 共享池；实体硬锁 `<= 28 食物 + <= 28 野生宠` |
| **自动化验收** | `typecheck` / `build` / `npm.cmd test`（24/24 PASS）/ `audit:ui` / `index.html --strict` 全绿 | UI 全仓严格 `ERROR: 0 | WARN: 0 | INFO: 0`，零 Emoji、零 `backdrop-filter`、零暗石板底、热区 `>= 44×44px` |

---

## 三、 1:1 Roblox Studio / Luau / Rojo 客户端-服务端权威映射架构

严格遵循 `.agents/plugins/roblox-game-studio/skills/roblox-luau-porting/SKILL.md` 及 Roblox 移动端 **2GB RAM（客户端安全线：稳态 `< 500 MB`，峰值 `< 650 MB`）** 与 **60 FPS** 规范：

### 1. Rojo 目录与双端权威切分
| Web 原型 (`src/`) | Roblox Studio / Rojo 落点 | 权威职责边界 |
| :--- | :--- | :--- |
| `src/shared/types.ts` + `src/config/*.ts` | `ReplicatedStorage/Shared/Types.luau` + `Config/*.luau` | `--!strict` 共享类型与 `table.freeze` 只读配置（`HOME_BASE_PLOTS` 0-index 需边界归一化） |
| `src/systems/*` + `SaveManager.ts` | `ServerScriptService/Services/*.luau` + `ProfileStore` | 经济、体验券、试用神龙、5 Pass 权限、蹭车封顶、兑换码、图鉴 **100% 服务端权威** |
| `src/core/AIAgents.ts` | 原生多人服（`Players.MaxPlayers = 6`） | 真人占外环 6 座基地；冷门浮岛可选客户端纯视觉 AI 陪滚 |
| `src/core/SnowballController.ts` + `GameEngine.ts` | 拆分：`ServerScriptService`（权威状态）+ `StarterPlayerScripts`（`Heartbeat` 表现） | 客户端负责步行/滚球插值、25 宠 `WeldConstraint` 与本地对象池渲染野生宠/糖果；服务端维护按岛休眠的数据表 |
| `src/art3d/*` | `Workspace/CentralHub` + **`ServerStorage/Islands/*`** + `ReplicatedStorage/Assets` | 浮岛模板严禁放 `ReplicatedStorage`；高空 3 岛 LOD 放 `CentralHub/SkyVistaIslands`（`< 60 Parts`，禁碰撞/禁阴影） |
| `src/vfx/*` + `src/ui/*` | 客户端 `SoundService` / `ParticleEmitter` + `StarterGui` `StyleSheet` | 服务端走 `UnreliableRemoteEvent` 发紧凑 VFX 信号；`:root` 亮色 Token 映射为 `StyleSheet` |

### 2. 单 Place 远距流式浮岛精确参数（单服稳定承载 15–25 主题 / 换皮扩 50 关）
- **按需克隆与槽位隔离**：全部浮岛模板存放 **`ServerStorage/Islands/<WorldId>`**（未进入关卡对客户端 **0 预同步**）；玩家进岛时按 `worldId` 去重拼房同滚，否则按需 `Clone()` 到距中心岛 `(0,0,0)` 及彼此间距 **`>= 2,000 studs`** 的离散槽位；空槽连续 **`15s`** 无人自动 `Destroy()` 并经 `Janitor` 全量清理。
- **`Workspace.StreamingEnabled` 参数**：
  - `Workspace.StreamingEnabled = true`
  - `StreamingMinRadius = 128`，`StreamingTargetRadius = 480`（远小于 2,000 studs 槽间距，确保客户端永远只加载当前 1 座真实岛）
  - `StreamOutBehavior = Enum.StreamOutBehavior.Opportunistic`，`StreamingIntegrityMode = Enum.StreamingIntegrityMode.MinimumRadiusPause`
  - `ModelStreamingMode = Atomic`：仅挂于 6 座 `HOME_BASE_PLOTS`、北墙 5 门、50m Boss 台与高耸地标；其余零散装饰保持 `Default`。
- **0.6s 空降炮无缝掩盖流式加载 + 零串色**：客户端起飞播 `0.6s` 抛物线吃星币动效，服务端并行异步调用 **`player:RequestStreamAroundAsync(targetSlotPos, 2)`**，落地无缝触发 `18m / 27m` 震晕；客户端本地覆写 `Lighting` / `Sky` / `Atmosphere`，零跨岛串色。
- **客户端局部对象池渲染（0 服务端物理负载）**：野生宠与食物不作为服务端物理 `Model` 进 `Workspace`，由客户端从 `ReplicatedStorage/Assets` 用本地对象池实例化（`Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false`），单一 `RunService.Heartbeat` + `CollectionService` 批量驱动动画与地标旋转（0 分散 Part 脚本）。

### 3. 服务端权威变现安全、反外挂与 `PolicyService` 合规
- **`ProcessReceipt` 幂等防丢单 & GamePass 校验**：
  - `MarketplaceService.ProcessReceipt` 先查 `ProfileStore` 会话是否就绪（未就绪返 `NotProcessedYet`），再核对滚动保留 ~100 笔的 `processedReceiptIds`（命中直接返 `PurchaseGranted` 杜绝双发），发奖落库后返回 `PurchaseGranted`；
  - 5 大 Pass 权限仅信服务端 `UserOwnsGamePassAsync` 缓存 + `PromptGamePassPurchaseFinished` 刷新，严禁信任客户端上报的 `hasPass` 布尔值。
- **免费物理底线 vs 付费特权服务端严格守门（防白嫖与防全图吸怪）**：
  - **回城/光束 (`RecallIntent` / `BeamPopIntent`)**：免费玩家仅在服务端校验坐标进入浮岛南端物理回收圈（`dist <= 10 studs`）/ 物理返回门（`dist <= 8 studs`）或跨过 W1 起跑线 `z >= +4` 时放行结算；只有当服务端核验 `ownedPasses.pass_e == true` 或 `activeTrialVouchers.portable_beam > now` 时才允许任意位置 `0CD` 原地彩虹光束炸宠与 `0s` 回大厅（并校验 `12s` 溅糖 CD 与 `noCoins = true`）；
  - **自动捕获防“全图吸怪 (Bring-All Exploit)”**：客户端发 `StickPetIntent(petId)`，服务端严格校验当前岛归属 + 动态合法磁吸半径（基础 vs Pass A `+50%` vs P2/体验券 `+65%`）+ 每玩家令牌桶限流（免费 `<= 6 次/s`、P2/体验券 `<= 12 次/s`）+ 权威球径 `>= species.minBallDiameter`，绝不调用 `RemoteFunction:InvokeClient()`；
  - **蹭车防刷经济**：若 `activeIslandId` 未在 `profile.Data.unlockedWorlds` 中，服务端硬锁结算封顶 `maxUnlockedTierMult * 1.5`，10 分钟黄金神龙试用由服务端 `trialPet.expiresAt = now + 600` 管控（禁止合成/喂胖/转生/交易，不入 `save.pets` 与 40 核心图鉴，到期自动销毁）。
- **`PolicyService` 全球按玩家合规**：`PlayerAdded` 缓存 `PolicyService:GetPolicyInfoForPlayerAsync(player)`；仅当 `ArePaidRandomItemsRestricted == true` 时，服务端隐藏/拦截随机开箱的 Robux 消费按钮（保留免费冷却与滚球券抽取），全球其余不受限地区全量开放 `29 R$` 单抽与 `249 R$` 10 连保底开箱（并全量公示掉落概率），而 5 大确定性直购 Pass 全球 100% 合规。
- **超大规模资料片扩容边界（`> 25` 套完全独立重美术主题）**：按每 1 个大资料片（15–20 轻主题浮岛）= 1 个独立 Place 拆分 Universe；跨 Place 前服务端冻结写入 → 主动调用 **`profile:EndSession()` 并等待锁释放** → `TeleportService:TeleportAsync` + `TeleportInitFailed` 回滚重试 + `SetTeleportGui` 过场包装，结合 `MessagingService` / `MemoryStoreService` 跨服同步全服派对与好友跟随。
