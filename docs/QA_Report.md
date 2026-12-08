# 🧪 《滚雪球粘万兽！》3D 美术大翻新 + 8 大整活彩蛋 QA 验收报告 (`QA_Report.md`)

> **测试执行**：`@qa-tester`
> **验收对象**：3D 美术全面去灰盒升级（3-Stop 渐变天空穹顶 & 20 朵低模云 & 4 生态天象 · 程序化纹理地面 & Modern Toy-Box 亮白底座/牌匾 · 4 大动态巨型地标）+ 8 大病毒式整活彩蛋 + 第 44 只墨镜整活鸭皇 & `【整活大师】`
> **当前结论**：**✅ `[qa-art-easteregg-pass]` 全维度门禁（18/18 单测 + UI 审计三零 + Chrome 4 生态与 3 视口实机渲染）全绿放行！**

---

## 一、 Phase 4 全部 CLI 门禁实测结果（终版全绿）

| 验收维度 | 测试命令 | 结果 | 关键指标 / 实测输出 |
| :--- | :--- | :---: | :--- |
| **1. TS 严格类型校验** | `npm.cmd run typecheck` | ✅ 通过 | **0 报错 / 0 阻断** |
| **2. Vite 生产构建** | `npm.cmd run build` | ✅ 通过 | 64 模块转换，771ms 构建完成：`dist/index.html` (`0.82 kB`)、`CSS` (`index-Uvda5Zoq.css`, `39.50 kB` / gzip `7.37 kB`)、`Three` (`three-Da2QuSlM.js`, `490.31 kB` / gzip `123.93 kB`)、`主包` (`index-BnYsRi4L.js`, `605.69 kB` / gzip `164.31 kB`) |
| **3. 全系统闭环自动化测试** | `npm.cmd test` (`node tests/verify_systems.mjs`) | ✅ **18 / 18 全绿** | 覆盖全部既有 15 项（含 44 图鉴/`CORE_CODEX_SPECIES === 40`）+ 新增 Test 16–18（彩蛋首发现幂等性与冷却、8/8 全奖解锁 `ach_prank_master` +15% 与 `title_prank_master`、旧存档迁移与脏 ID 清洗） |
| **4. UI 静态卫生审计 (`src/ui`)** | `npm.cmd run audit:ui` | ✅ **三零通关** | 扫描 **21** 份 UI 文件：**`ERROR: 0 | WARN: 0 | INFO: 0`**（`Rules: none`） |
| **5. UI 静态卫生审计 (`index.html`)** | `node .agents/skills/roblox-ui-visual-audit/scripts/check_ui_hygiene.mjs index.html --strict` | ✅ **三零通关** | 扫描 `index.html`：**`ERROR: 0 | WARN: 0 | INFO: 0`** |

---

## 二、 新增彩蛋与图鉴自动化测试详情 (`tests/verify_systems.mjs` — 18 / 18)

1. **Test 1（44 只全图鉴与核心图鉴铁律）**：验证 `PET_SPECIES_LIST.length === 44`（第 44 只 **`secret_sunglasses_duck`**，`isSpecial: true`, `baseCoinsPerSec: 3600`, `accessory: 'surf_sunglasses'`），同时严格保持 `CORE_CODEX_SPECIES.length === 40`。
2. **Test 10（成就系统扩展校验）**：验证 `ACHIEVEMENT_LIST.length === 9`（含 `ach_prank_master`）。
3. **Test 16（彩蛋首发现幂等性、独立冷却、15s 大头模式与第 44 宠）**：
   - 验证 `egg_do_not_press` 首发现发放 `+800 金币`、`+1 转盘券` 与 `15s` 大头倒计时；冷却期（`18s`）内二次触发返回 `{ ok: false, reason: 'cooldown' }` 且 **0 重复发币**；冷却后再次触发发放 `repeatCoins = 200` 且 `discoveredEasterEggIds` 去重不变；
   - 验证 `egg_giant_duck` 首发现发放第 44 只 `secret_sunglasses_duck`，冷却后按世界倍率（`6x`）发放 `9,000` 复玩金币。
4. **Test 17（集齐 8/8 彩蛋全奖、`+15%` 全局金币成就与 `【整活大师】` 称号）**：
   - 依次触发全部 8 枚彩蛋后，`discoveredEasterEggIds.length === 8`、`completedAllEight === true`、`achievements.getMetricValue('easter_egg_count') === 8`；
   - 自动解锁 `ach_prank_master`（`achievementMultiplier >= 1.15`）与 `title_prank_master`（`label === '整活大师'`，0 Emoji）并可正常佩戴；`CORE_CODEX_SPECIES` 严格保持 `40` 只。
5. **Test 18（彩蛋旧版存档向后兼容与无效/重复 ID 清洗）**：
   - 缺失 `discoveredEasterEggIds` 的旧存档加载后自动初始化 `[]`；
   - 含重复项及伪造 ID（`'invalid_egg'`, `'fake_id_xyz'`）的脏存档经 `SaveManager.load` 与 `EasterEggManager` 清洗后准确保留有效去重 `EasterEggId[]`。

---

## 三、 Phase 5 Chrome 3 视口 + 4 大生态 + 彩蛋实机渲染审计

使用 Chrome Headless（SwiftShader WebGL）加载生产构建 `http://localhost:4173/`，实机检查 **`1280×720`（桌面）**、**`844×390`（手机横屏）**、**`390×844`（手机竖屏）**、`egg_do_not_press` 大头触发、**W2/W3/W4 瞬移巡检** 与 **`QuestsModal` 第 3 页签「搞笑彩蛋 (1/8)」**：

1. **三视口零报错与 DOM 边界全绿**：
   - `console.error = 0`、`uncaught exception = 0`、`overflowX = false`、`overflowY = false`、`clipped = []`、`smallButtons = []`（全交互按钮 `>= 44×44px`），核心 HUD 区块间 **0 碰撞重叠**。
2. **3D 美术大翻新实机视觉确认**：
   - **天空与天象**：W1 糖果渐变蓝天 + 低模浮云 + 极光；W2 暖阳海岛渐变天；W3 深紫霓虹渐变天 + 星环；W4 庆典红金天穹；
   - **去灰盒材质与亮白标牌**：南端红金菱格织纹地毯、3 座 `16m` 拐杖糖拱门、W1 旋转摩天轮与糖果钟楼、W2 扇贝金沙+绿松石海浪白沫、W3 赛博霓虹电路地砖+旋转机甲星环、W4 红金祥云元宝砖+黄金盘龙塔均实机清晰呈现；BaseBuilder 展台与牌匾全面替换为亮白大理石与奶油白 Toy-Box 卡片（零黑轮胎/黑牌残留）。
3. **8 彩蛋与大头整活实机确认**：
   - 实机触发 `egg_do_not_press` 后，聊天框即时刷出整活弹幕、`QuestsModal`「搞笑彩蛋 (1/8)」正确点亮 `#1 “千万别按”核弹红钮 [已触发]` 与墨镜鸭皇终极奖励预览，无报错无卡顿。

---

## 四、 Polish Pass 2 视觉修瑕与终版复拍核验

1. **修复 W4 出生镜头穿屏星环 (`src/art3d/WorldBuilder.ts`)**：将 W3 机甲头像与 3 层霓虹星环中心北移并抬高至 `{0, 42, -532}`、半径收敛为 `18 / 23 / 28`（严密留在 W3 `[-575, -375]` 内），复拍 W4 `1280×720` 已彻底消除星环斜切镜头现象。
2. **柔化 W2 金沙波纹纹理 (`createW2SandTexture`)**：将硬对比 `#fcd34d` 扇贝弧线调整为低对比浅暖沙浪纹 `rgba(245, 158, 11, 0.16)` + 细碎沙粒，复拍 W2 沙滩自然通透。
3. **修复 `390×844` 手机竖屏与 Toast 细节 (`src/ui/styles.css`)**：`.hud-boss-text` 增加单行省略不换行且窄屏收窄热区，`.toast-stack` 移至顶部居中安全区避开右上角 6 人榜表头；复拍 `390×844` 零溢出、零裁切、全部按钮 `>= 44×44px`。
4. **终版全绿实机证据**：
   - W1 南端炫耀大道 (`1280×720`)、W2 热带海岛 (`1280×720`)、W3 赛博宇宙 (`1280×720`)、W4 跨年烟花城 (`1280×720`) 及手机竖屏 (`390×844`) 均经真实 Chromium 浏览器截图核验，`consoleErrors = 0`、`pageErrors = 0`、`localhost HTTP 4xx/5xx = 0`。
