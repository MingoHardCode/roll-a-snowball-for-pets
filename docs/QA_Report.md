# 🧪 《滚雪球粘万兽！》对外正式版（Public Launch Edition）终极 QA 验收报告 (`QA_Report.md`)

> **测试执行**：`@qa-tester`
> **验收对象**：对外正式版（Public Launch Edition：Modern Toy-Box UI 零违规重塑 · 欢迎捏脸页 `StartOverlay` · 8 档在线时长礼包 + 第 43 只绝版神宠 · 8 扇区幸运大转盘 & 3 种 5 分钟药水 · 6 枚兑换码 · 4 主题远景环境 & 软接触阴影 & 3D 射线交互）
> **当前结论**：**✅ `[qa-launch-pass]` & `[done-tutorial-ai-fix]` 对外正式版 + 新手 4 步引导 & 全图 AI 分布全绿封版放行！** — 全部 5 项门禁、UI 审计 **「三零」**（21 份 UI 文件 `0 ERROR | 0 WARN | 0 INFO`）、15/15 自动化闭环测试及 Chrome 3 视口实机渲染审计均全绿通过。

---

## 一、 对外正式版 Phase 4 全量门禁结果（终版全绿）

| 验收维度 | 测试命令 / 方法 | 结果 | 关键指标 / 实测输出 |
| :--- | :--- | :---: | :--- |
| **1. TS 严格类型校验** | `npx.cmd tsc --noEmit` | ✅ 通过 | **0 报错 / 0 阻断** |
| **2. Vite 生产构建** | `npm.cmd run build` | ✅ 通过 | 61 模块转换，879ms 构建完成：`dist/index.html` (`0.82 kB`)、`CSS` (`index-CZGSYKhs.css`, `38.83 kB` / gzip `7.28 kB`)、`Three` (`three-AgiFyF6_.js`, `487.22 kB` / gzip `123.10 kB`)、`主包` (`index-e_7NACwn.js`, `533.91 kB` / gzip `144.63 kB`) |
| **3. 正式版全系统闭环单测** | `node tests/verify_systems.mjs` | ✅ **15 / 15 全绿** | 覆盖方案 1 一体大陆不变量 + 43 图鉴 + V1/V2 全 12 项核心回归 + 新增 Test 13–15（`LiveOpsManager` 8 档在线礼包、捏脸清洗、第 43 宠、8 扇区权重随机转盘、3 种 5 分钟药水与 `Pass C × Prestige` 严格乘法正交、6 枚兑换码防重刷与全服 `playerName` 同步） |
| **4. UI 静态卫生扫描 (`src/ui`)** | `node .agents/skills/roblox-ui-visual-audit/scripts/check_ui_hygiene.mjs src/ui --strict` | ✅ **三零通关** | 扫描 **21** 份 UI 文件（含新建 `TutorialBanner.ts`）：**`ERROR: 0 | WARN: 0 | INFO: 0`**（`Rules: none`）；0 暗石板背景、0 旧塑料高光、0 `backdrop-filter`、0 Emoji、0 `<44px` 小触控按钮 |
| **5. UI 静态卫生扫描 (`index.html`)** | `node .agents/skills/roblox-ui-visual-audit/scripts/check_ui_hygiene.mjs index.html --strict` | ✅ **三零通关** | 扫描 `index.html`：**`ERROR: 0 | WARN: 0 | INFO: 0`** |

---

## 二、 自动化全系统闭环校验详情 (`tests/verify_systems.mjs` — 15 / 15)

1. **Test 1–12（核心 + 方案 1 一体大陆 + V2 全系统回归）**：
   - 验证 `PET_SPECIES_LIST.length === 43`、`CORE_CODEX_SPECIES.length === 40`，第 43 只绝版神兽 `playtime_ginger_dragon`（`isSpecial: true`, `baseCoinsPerSec: 2400`）；
   - 验证统一大陆 `center={0,0,0}`、`HOME_BASE_PLOTS` 6 块南端炫耀基地、连续 `zRange`、`3` 座 `unlockGate`（`z=-175/-375/-575`）、`iceWalls=[]`/`worldPortals=[]`、`getWorldIdForPosition`、`1:6:48:300` 产速阶梯、7 折金币解锁、1000 次防爆仓、0 Coins 永不死锁、4 Pass 正交、无损转生、离线皮纳塔、雪橇/5x 雪熊/Boss/全服感谢、12 任务、12 日签到、成就与旧档迁移。
2. **Test 13（`LiveOpsManager` 8 档在线礼包 + 捏脸清洗 + 旧档兼容）**：
   - 校验未入局时 `tick(dt, false)` 不累计 `playtimeSeconds`，入局后正常累计；
   - 校验 `updateProfile()` 清洗控制符并裁剪 16 字符（空串安全回退 `'Snowballer'`）；
   - 校验 `PLAYTIME_REWARDS_CONFIG` 8 档（`1/3/5/10/15/25/40/60m`）门槛拦截与防重领，`pt_8`（`3600s`）发放第 43 只绝版 `playtime_ginger_dragon`（`aurora`）+ `200 R$` 并触发高光发现事件；旧档迁移自动补齐 LiveOps 默认字段（含 3 种体验药水各 1 瓶）。
3. **Test 14（8 扇区大转盘 + 3 种 5 分钟双倍药水正交乘区与到期提示）**：
   - 校验 8 扇区概率权重之和严格等于 `1.00`；
   - 校验 `coins_2x` 与 `Pass C × Prestige` 严格乘法叠加（`2.0x`），重复喝同瓶药水叠加不超过 `POTION_MAX_DURATION_SEC = 1800s`，`growth_2x` 与 `luck_2x` 精确翻倍；药水到期自动清理并产出 `upsellPassId` 转化提示；
   - 校验大转盘 `300s` 免费冷却、头奖 `w1_dino (aurora)`、转盘券与 `29 R$` 兜底扣费。
4. **Test 15（6 枚兑换码去重防刷 + 全服昵称同步）**：
   - 校验 `XMAS2026 / SNOWBALL / FREEPET / LUCKYSPIN / BOOST2X / VIPGIFT` 大小写不敏感兑换、持久化防重领与非法码拦截；验证 `MonetizationManager.getTopGifterName()` 实时读取 `save.playerName`（消除硬编码 `'You'`）。

---

## 三、 Phase 5 Chrome 3 视口 + 正式版 UI/3D 实机审计与 P1 闭环

使用 Chrome Headless（SwiftShader WebGL）实机加载 `http://localhost:4173/`，依次截图并审计 **`StartOverlay` 启动页**、**`WheelModal` 幸运转盘** 以及 **`1280×720`（桌面）**、**`844×390`（手机横屏）**、**`390×844`（手机竖屏）**：

### 1. 初审发现并驱动修复的 4 项 P1 问题（已全部闭环 ✅）
| 序号 | 级别 | 问题描述 | 责任文件 | 复验结果 |
| :---: | :---: | :--- | :--- | :---: |
| **1** | **P1** | `1280×720` 桌面端 10 颗 Dock 按钮与左下 `.joystick-zone` 叠压碰撞（`114×44px` 重叠，`12日签到` 被挡） | [styles.css](file:///d:/RobloxGameDev/src/ui/styles.css) | ✅ 已修复：改 3 列紧凑网格+缩聊天框高，Dock `bottom=513` 距摇杆 `y=596` 留足 `83px` 净空，0 重叠 |
| **2** | **P1** | `844×390` 横屏 `6人榜` 未随视口缩放折叠，压盖右下动作钮（`196×72px` 重叠） | [Leaderboard.ts](file:///d:/RobloxGameDev/src/ui/Leaderboard.ts), [styles.css](file:///d:/RobloxGameDev/src/ui/styles.css) | ✅ 已修复：补全 `resize` 自动折叠监听，横屏收拢为 `h=56px` 紧凑条，0 重叠 |
| **3** | **P1** | `390×844` 竖屏 `Leaderboard` 未默认折叠且顶部突破 2 行（达 `246px`） | [Leaderboard.ts](file:///d:/RobloxGameDev/src/ui/Leaderboard.ts), [HUD.ts](file:///d:/RobloxGameDev/src/ui/HUD.ts), [styles.css](file:///d:/RobloxGameDev/src/ui/styles.css) | ✅ 已修复：竖屏顶部压缩至 **`h=102px`（严格 2 行）**，`6人榜`与`聊天框`双折叠留足 `>75%` 3D 中央视野 |
| **4** | **P1** | 浅冰白雪球进度条上白字白边低对比度难以辨认 | [styles.css](file:///d:/RobloxGameDev/src/ui/styles.css) | ✅ 已修复：改用深海蓝墨色 `#0c4a6e`（Fever 态 `#451a03`），三视口锐利可读 |

### 2. 终版实机审计核验结果（全绿）
- **控制台与热区检查**：`console.error = 0`、`uncaught exception = 0`；三视口下所有可见交互按钮 **`smallButtons = []`**（全部 `>= 44×44px`）、**`clipped = []`**、**`overflowX = false`**、**`overflowY = false`**、核心 HUD 区块间 **0 碰撞重叠**。
- **3D 视觉与交互实机确认**：
  - `StartOverlay` 填写 `'LaunchTester'` 并选择 `极光冰雪精灵` 后点击 `开始滚雪球!`，3D 角色衣帽/头顶门牌/`6人榜` 瞬间同步为 `LaunchTester`；
  - `desktop / landscape / portrait` 左下角已完全消除旧 `cabin` 穿帮露角，树/雪橇/底座均带柔和地面接触阴影，大陆外翼雪山与松林远景完整呈现。

### 3. Phase 5 · Pass 2 像素级视觉精修复验（5 / 5 全部实机确认 ✅）
- **竖屏/横屏底部防挤压 & 摇杆锁定 1:1**：`.joystick-zone` 实测 `82×82px` 正圆不扁形，`.context-prompts` 上浮至 `bottom: 88px` 单行胶囊悬浮，0 挤压拇指区。
- **移动端动作键内边距与隐去桌面键帽**：`844×390` 与 `390×844` 均已隐藏 `[Space]/[F]/[R]` 桌面键帽，`"就绪!"` / `"关闭"` / `"0只"` 完整居中落于按钮内，`1,000 R$` 单行不折行。
- **桌面端 `.joystick-hint` 上移 0px 裁切**：实测坐标 `y=577..595` 位于摇杆 `y=596` 正上方，100% 落入 `720px` 视口，`clipped=[]`。
- **浅底进度条高对比度 & 商店 Tier 4 跨两列**：`ShopModal` 荣耀进度条文字 `#0f172a` 清晰锐利，`Tier 4 · 圣诞神皇` 占满 `span 2` 彻底消除 `3+2` 孤儿空位。
- **`BaseBuilder.ts` 彻底移出左下摇杆背后小屋露角**：`cabin` 移至 `(-14.2, 0.4, 2.0)` `scale=0.56`，第 0 帧左下角摇杆背后 100% 纯净雪地。

### 4. 新手 4 步引导 + 满球回家炸宠 + W1–W4 全图 AI 分布复验（#199 ✅）
- **`TutorialBanner.ts` 3 视口实机定位全绿**：`1280×720`（`y=548..648`）、`844×390`（`x=227..617, y=296..380`）、`390×844`（`y=592..706`）三视口均 `clipped=[]`、与周边 HUD/摇杆/动作键 **0 重叠**、不遮挡中心 3D 主角雪球；`跳过` 与操作按钮均 `>=44×44px`（`smallButtons=[]`），动作大钮已更新为 **`回家炸宠`**。
- **满球地面流光 & AI 邻居全图同游**：`TutorialGuide.ts` 支持 `isFullSnowball` 每次满球常亮绿箭回盘、`SnowballController` 新增 `onFullStickBump`（2.5s 节流飘字）；`AIAgents.ts` 5 位玩家常驻分布于 W1–W4 各自 `zRange` 并循环回盘炫耀，顶部大陆进度雷达 5 个彩点在实机截图中已真实分布于 W1–W4 全段。

### 5. P2 体验加分备忘（不阻断上线）
- **P2-1**：`390×844` 下折叠态 `全服聊天室` 标题与 `展开` 按钮间距略紧，后续可微调字体 `1px`。
- **P2-2**：`NeighborInspectModal` 顶部估算秒产与卡片理论单宠秒产口径可后续对齐。
