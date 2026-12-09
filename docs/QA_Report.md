# 🧪 《滚雪球粘万兽！》V4 终极版（外环 6 家 U 型 × 中央商业大广场 × 5 Pass × 云端 3 岛）QA 验收报告 (`QA_Report.md`)

> **测试执行**：`@qa-tester`  
> **验收范围**：V4 终极版全量架构与商业化升级（外环 6 家 `28×28m` 基地 U 型环抱 × 限高 `<=3.5m` 开放中央商业大广场 × `30m` 中轴 `+35%` 黄金大道 × 北墙 5 门 `z=2` × 东侧 `(+96, -34)` 50m Boss 擂台 × `fog:false` 云端 3 岛 LOD 天际线 × 浮岛免费回收盘/传送门 × `5` 大黄金 Pass + `stamina_boots` 疾风靴 + 先体验后买体验券生命周期）  
> **当前结论**：**✅ 全部 4+1 CLI 门禁、24 / 24 项全系统自动化测试、双终审签字（`growth-lead` 96/100 + `playtest-critic` Approved）及 3 视口 Chromium 实机验收全绿通过！**

---

## 一、 4+1 CLI 门禁实测结果（终版全绿）

| 门禁序号 | 测试命令 | 结果 | 实测输出摘要 |
| :---: | :--- | :---: | :--- |
| **1** | `npm.cmd run typecheck` (`tsc --noEmit`) | ✅ **PASS** | `0 errors`（严格 TypeScript 类型检查全绿） |
| **2** | `npm.cmd run build` (`tsc --noEmit && vite build`) | ✅ **PASS** | `0 errors`；`64 modules transformed`，`built in 896ms`；产物：`dist/index.html` (`0.82 kB`, gzip `0.53 kB`)、`dist/assets/index-CQv95b_Z.css` (`45.95 kB`, gzip `8.32 kB`)、`dist/assets/three-DaTdxFhi.js` (`493.06 kB`, gzip `124.44 kB`)、`dist/assets/index-4eq2V7FO.js` (`705.30 kB`, gzip `189.23 kB`) |
| **3** | `npm.cmd test` (`node tests/verify_systems.mjs`) | ✅ **24 / 24 PASS** | 原有 1–21 项同步 V4 契约全部保留并通过 + 新增 V4 专项 Test 22–24 全绿通过 |
| **4A** | `npm.cmd run audit:ui` (`check_ui_hygiene.mjs src/ui --strict`) | ✅ **三零通关** | `Files scanned: 21` -> `ERROR: 0 \| WARN: 0 \| INFO: 0` (`Rules: none`) |
| **4B** | `node .agents/skills/roblox-ui-visual-audit/scripts/check_ui_hygiene.mjs index.html --strict` | ✅ **三零通关** | `Files scanned: 1` -> `ERROR: 0 \| WARN: 0 \| INFO: 0` (`Rules: none`) |

---

## 二、 自动化测试全量清单 (`tests/verify_systems.mjs` — 24 / 24 PASS)

### A. 既有 1–21 项核心系统测试（同步 V4 契约且未放松核心数学校验）

| 用例编号 | 测试名称 | 状态 | 关键核验点 |
| :---: | :--- | :---: | :--- |
| **Test 1** | W1 -> W2 -> W3 -> W4 产值阶梯 (1x/6x/48x/300x)、44 图鉴与解锁门槛校验 | ✅ PASS | 严格校验 `PET_SPECIES_LIST.length === 44`、`CORE_CODEX_SPECIES.length === 40`、1:6:48:300 产值倍率、7 折图鉴折扣；同步校验 V4 `UNIFIED_WORLD_BOUNDS` (`{ minX: -92, maxX: 118, minZ: -200, maxZ: 136 }`)、`HOME_BASE_PLOTS` 外环 6 槽 (`Slot0(0,78)`, `Slot1/2(±64,26)`, `Slot3/4(±64,72)`, `Slot5(0,118)`)、`w1.zRange = {-198, -4}`、`w1.spawnOffset = (0, 1.5, 62)`、`PLAZA_CONFIG.bossPosition = (96, 0, -34)` 与 `getWorldIdForPosition` 判区 |
| **Test 2** | 三层防爆仓漏斗连续挂机 1000 次不爆仓、尊重稀有度过滤、无崩溃 | ✅ PASS | 1000 次捕获严格受限于 `100` 上限，保留 `epic` 宠不误熔 |
| **Test 3** | 0 Coins 且空背包状态永不死锁 | ✅ PASS | 零金币粘宠后立刻产生正秒产与雪橇结算 |
| **Test 4** | Pass A × B × C × D 乘区严格正交无互噬 | ✅ PASS | Pass A/B/C/D 与 Prestige Tier 0–4 严格乘法正交（`save.ownedPasses.length === 4` 兼容） |
| **Test 5** | 无损圣诞树转生保留全部宠物、图鉴、世界、任务/签到/成就/设置 | ✅ PASS | 转生不清空宠物、图鉴、世界与成就称号 |
| **Test 6** | 离线巨型皮纳塔时间上限与公式校验 | ✅ PASS | 免费 3h 上限 vs Pass B 12h 上限 × Pass C 2x 容量 |
| **Test 7** | 雪橇发车、偷货雪熊 5x、50m Boss 与全服共生事件联动校验 | ✅ PASS | 手动发车 1.5x、45s 免费自动发车 60%、雪熊/Boss/全服事件联动 |
| **Test 8** | 递进任务系统追踪、领奖防重与批量全领校验 | ✅ PASS | `QUEST_CONFIG_LIST.length === 12`，一键全领防重 |
| **Test 9** | 12 日圣诞签到日历、29 R$ 补签、D3 彩虹拖尾与 D12 绝版星云冰龙 | ✅ PASS | `CALENDAR_DAYS_CONFIG.length === 12`，D3 拖尾与 D12 星云冰龙 |
| **Test 10** | 成就全局金币乘区、称号穿戴与系统设置校验 | ✅ PASS | `ACHIEVEMENT_LIST.length === 9`，`+8%` 乘区与一键预览世界幂等 |
| **Test 11** | 旧版本存档（缺失 quests/calendar/achievements/settings）无缝迁移 | ✅ PASS | 旧版 localStorage 存档无损迁移 |
| **Test 12** | V2 大佬 Prestige Tier 0..4、Sticky Fever +25%、NextGoal 状态机与全服感谢验证 | ✅ PASS | Tier 0..4 阈值、Sticky Fever +25%、`computeNextGoal` 优先引导大门 |
| **Test 13** | 正式版 LiveOps：8 档在线时长礼包、捏脸清洗、第 43 宠与旧档迁移 | ✅ PASS | `AVATAR_PRESETS.length === 6`、`PLAYTIME_REWARDS_CONFIG.length === 8` |
| **Test 14** | 8 扇区幸运大转盘、3 种 5 分钟双倍药水乘法正交与到期转化提示 | ✅ PASS | 权重和 `1.00`，1800s 药水叠加封顶，过期提示 `pass_c` |
| **Test 15** | 6 枚节日兑换码防重刷、LiveOpsSnapshot 摘要与全服玩家名同步 | ✅ PASS | `REDEEM_CODES_CONFIG.length === 6`，大小写去重防刷 |
| **Test 16** | 彩蛋首发现幂等性、冷却防刷、15s 大头倒计时与巨鸭皇第 44 宠 | ✅ PASS | `EASTER_EGG_CONFIGS.length === 8`，15s 大头与第 44 宠 |
| **Test 17** | 集齐 8/8 彩蛋自动解锁 ach_prank_master (+15%) 与【整活大师】称号 | ✅ PASS | 8/8 全奖解锁 `+15%` 与 `title_prank_master`，`CORE_CODEX_SPECIES === 40` |
| **Test 18** | 彩蛋旧版存档兼容迁移与无效/重复 discoveredEasterEggIds 清洗 | ✅ PASS | 缺失与脏 ID 存档自动过滤去重 |
| **Test 19** | 按宠所属世界结算倍率 (W4 回 W1 保 300x)、浮岛 >=2000m 隔离与正北无阻通道 | ✅ PASS | 验证 `computeEffectiveWorldMultiplier` W4 回 W1 保 `300x`、W1..W4 两两中心距 `>= 2,000`、V4 `COMMON_PLOT_OFFSETS.staminaStationOffset (8.5, 0.2, -6)`、`WORLDS_CONFIG.plaza.spawnOffset === { x: 0, y: 1.5, z: 62 }`（全员统一出生居民区 Slot 0 门口）、中央 `30m` 黄金大道 (`boulevardHalfWidth=15`) 零侵入、W2/W3/W4 `islandPads` (`recyclePadOffset(0,0.2,86)` `r=9.5`, `returnPortalOffset(-36,0.2,96)` `r=6.5`) 与 `getWorldBounds` |
| **Test 20** | 蹭车 1.5x 红包封顶、10 分钟试用神龙生命周期与 40 核心图鉴零污染 | ✅ PASS | 验证 `hitchhikeCapMult = maxUnlockedTierMult * 1.5` 封顶、`grantTrialPet`/`getActiveTrialPet`/`getTrialPetRemainingSec`、`getTrialPetCoinsPerSec` 按最高已解锁世界封顶（W1 封顶 `180/s`）、过期自动清理、`_saveCompat.normalizeLoadedSave` 清洗与 `CORE_CODEX_SPECIES === 40` 零污染 |
| **Test 21** | 脆障墙半宽可绕行配置与 W1..W4 入口保底球径单调性校验 | ✅ PASS | 验证 `entryFloorDiameter` 单调递增 (`1.2 < 2.0 < 2.8 < 3.6`)、Tier 0 入口宠可达性与各世界 `>= 2` 道半宽可绕行 `fragileWalls` |

### B. 新增 V4 终极版专项测试（Test 22–24）

| 用例编号 | 测试名称 | 状态 | 关键核验详情 |
| :---: | :--- | :---: | :--- |
| **Test 22** | V4 零重叠空间净距 (>=12m)、中央设施退让、5 北门与 8 彩蛋安全校验 | ✅ PASS | 1. 验证 6 座 `28×28m` 基地彼此零重叠且边缘净距均 `>= 12m`；<br>2. 验证 4 大中央商业/社交设施（`shopWheel(-26,21)`, `partyAltar(26,21)`, `podium(-27,46)`, `campfire(27,46)`）均位于外环内侧且互不侵入 30m 中轴 `[-15, +15]`；<br>3. 验证 `NORTH_WORLD_GATES` 5 座北门（`w3, w5_future, w1, w2, w4`）全位于 `z=2` 且相邻间距 `>= 26m`；<br>4. 验证 `w1.zRange.maxZ <= -4` 杜绝广场刷野宠糖果，且 8 大彩蛋互不碰撞底座、北门、加速带、脆障墙与浮岛回收盘 |
| **Test 23** | V4 5 大黄金 Pass 正交定价 (<400 R$) 与 stamina_boots 疾风靴冷却曲线 (3.2s->1.8s) | ✅ PASS | 1. 验证 `PASS_LIST.length === 5`，`pass_e` (149 R$)、`pass_b` (199 R$)、`pass_a` (149 R$)、`pass_c` (299 R$)、`pass_d` (249 R$) 全部 `< 400 R$`；<br>2. 验证 `buySku('pass_e')` 幂等防重与 Prestige Tier 推进，且 `pass_e` / `pass_b` 与 `pass_a`/`c`/`d` 严格正交无互噬、`CORE_CODEX_SPECIES === 40`；<br>3. 验证 `stamina_boots`（`maxLevel = 15`）升级与 `getSprintCooldownSec` 冷却曲线从 `Lv.1 = 3.2s` 线性缩减至 `Lv.15 = 1.8s`（超上限封底 `1.8s`） |
| **Test 24** | 体验券生命周期 (pt_2/pt_3/首充)、过期清理、_saveCompat 清洗与权限门禁 | ✅ PASS | 1. 验证无 Pass/体验券时 `hasPortableBeamAccess` / `hasSuperMagnetAccess` 均返回 `false`；<br>2. 验证 `pt_2` (3min) 自动发放 `300s` `portable_beam` 体验券、`pt_3` (5min) 自动发放 `300s` `super_magnet` 体验券（`getSuperMagnetRadiusBonus === 0.65`）、`49 R$` 首充包通过 `setTrialVoucherGranter` 叠加赠送 `600s` `portable_beam` 体验券；<br>3. 验证 `liveOps.tick` 到期自动清理过期体验券并触发 `expiredVouchers` 回调列表、权限自动回落 `false`；<br>4. 验证 `_saveCompat.normalizeLoadedSave` 清洗非法 `ownedPasses`（允许 `pass_e` 并过滤假 ID）、负数 `staminaBootsLevel`（回退 `1`）及过期/未知体验券 |

---

## 三、 强制发版双预审签字记录

| 审查角色 | 审查标准 | 首轮拦截项与修复闭环 | 终审结论 |
| :--- | :--- | :--- | :---: |
| **`growth-lead`** | `roblox-hit-review` 五维标准（QCTR / 前 60s / 19+min 留存 / Shorts 裂变 / 商业化正交与 PolicyService 合规） | 首轮 **85/100** 拦截 `1 P0`（W1 免费玩家 `R` 键误导提示报错）+ `2 P1`（`pass_e` 空降砸晕 +50% 未接线与 Pass A/C 重叠文案、`WorldModal` 免费绕开 P1 `0秒瞬移`）+ `1 P2`（`plaza_pass_showcase` 独立可点）。团队于 `#116–#119` 全部修复闭环。 | ✅ **96 / 100 正式签核 PASS**（QCTR 96 / 前60s 95 / 19+min 95 / Shorts 94 / 合规 97） |
| **`playtest-critic` (`critic`)** | 12 岁 Roblox 爆款玩家实机视角 | 首轮指出 `3 P1`（广场转盘亭/派对坛/浮岛回城门射线遗漏、W1/浮岛 `R`/`T` 假按钮、P1 卖点未生效与 Pass A/C 写串）+ `2 P2`（浮岛回收圈牌子旧文案、北墙 W2–W4 门防满球回家误吸）。团队于 `#116–#119` 逐行清零。 | ✅ **Approved for Release 正式放行签字** |

---

## 四、 Live 3-Viewport Chromium 实机验收与视觉打磨复验

在真实 Chromium 浏览器加载 `http://localhost:5173/`（经 `#127–#129` 第 0 帧相机仰角 `pitch=0.31`/`lookUpOffset=5.0`、云端 3 岛天际线高度下调、离线雪球半径收敛与移动端窄屏样式微调后 2 轮复测均 **`0` 控制台错误、`0/50` 失败网络请求**）：

1. **Desktop `1280×720`**：
   - 第 0 帧全景同时入画「30m 中轴红金大道 + 开放低矮中央广场 + 外环 #1/#2 宫殿 + 北墙 5 门阵列 + 云端 3 岛天际线 (W2/W3/W4)」；
   - 实测 `步行广场` 跨北墙起跑门自动切 `滚球开粘`，返回 `z >= +4` 自动结算切回 `步行广场`；
   - 商店 `5大黄金 Pass`（`PASS E/B/A/C/D`）与升级 3 页签（含 `人物体力` `疾风冲刺靴 3.2s→1.8s`）排版清晰零重叠。
2. **Mobile Portrait `390×844`**：
   - 顶部严格 `<= 2` 行、`6.2M` / `大厅 · 狂欢广场` / `1,000 R$` / 声音 / 菜单全量可读无单字截断；
   - `.context-prompts` 居中于 `[10px, 380px]` 零右偏裁剪，整页零横向溢出（390px）。
3. **Mobile Landscape `844×390`**：
   - 双行 HUD 与 `64×64px` 底部按键（`冲刺` / `Auto滚球`）内距充裕无贴边，全视口零重叠（844px）。

---

## 五、 优化收口专项验收（W4 老玩家统一回居民区出生 + 鎏金专属空降炮 0.3s 直飞）

针对 `#141–#145` 新增“全员统一出生居民区 Slot 0 `(0, +62)` + 右转 3 步 `0.3s` 专属空降炮直飞最高浮岛 + 去新手金箭导引 + 全服上线播报”改动，已完成代码核验与全套 4+1 CLI 门禁复验：

1. **单测新增校验 (`tests/verify_systems.mjs` Test 19)**：严格断言 `WORLDS_CONFIG.plaza.spawnOffset` 等于 `{ x: 0, y: 1.5, z: 62 }`，确保包括 W2–W4 老玩家在内的全部玩家登录与回大厅均精确落于居民区 Slot 0 门口步行态。
2. **联动逻辑落地核验（`#143–#144`）**：
   - `BaseBuilder.ts`：Slot 0 预分配 `cannonBeaconRing` 炮口光环并随最高解锁世界 (`w1..w4`) 动态换肤/换文案（W4 切鎏金盘龙高光与强脉冲光环）；
   - `GameEngine.ts` + `SnowballController.ts` + `TutorialGuide.ts`：进服与回城统一切 `'plaza'` `(0, +62)` `walking` 态（保留 `lastActiveIslandWorldId`），Slot 0 空降炮踩踏触发半径 `3.4m` / 滞留 `0.3s`，W2+ 大佬上线推送全服快讯播报并点亮 6s 鎏金地面光箭直指自家空降炮（彻底屏蔽 W1 新手引导）。
3. **最终 4+1 CLI 门禁实测输出**：
   - `npm.cmd run typecheck` -> `exit 0` (`0 errors`)
   - `npm.cmd run build` -> `exit 0` (`64 modules transformed`, `built in 896ms`, `index-4eq2V7FO.js 705.30 kB / gzip 189.23 kB`)
   - `npm.cmd test` -> `exit 0` (`24 / 24 PASS`)
   - `npm.cmd run audit:ui` -> `Files scanned: 21`, `ERROR: 0 | WARN: 0 | INFO: 0`
   - `node .agents/skills/roblox-ui-visual-audit/scripts/check_ui_hygiene.mjs index.html --strict` -> `Files scanned: 1`, `ERROR: 0 | WARN: 0 | INFO: 0`
