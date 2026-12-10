# 🎄 《滚雪球粘万兽！》(`Roll A Snowball For Pets!`) — v3.0 Public Launch Edition

> **可玩正式版 Web 3D 原型 & Roblox 1:1 复刻工程仓库**（Vite 6 + TypeScript 5 + Three.js 0.170 + Procedural Low-Poly 3D + Web Audio API，零外部贴图/音频依赖，60 FPS 稳跑）。

---

## 一、 核心玩法与特色一览

- **「滚 · 粘 · 炸」爽感物理循环**：推雪球吃糖果极速膨胀 → 把满地踢腿的 Q 版小动物粘在雪球外表面旋转 → 按 `R` 或点右下【回家炸宠】回基地发光圆盘炸开，更强神兽自动上展示台持续秒产金币，装入雪橇手动摇铃发车享 `1.5x` 奖励！
- **940m 一体化无缝纵深大世界 + 6 人神兽炫耀大道**：
  - 🗺️ **V6「十字环岛」4 人地图已采纳（待开发，当前代码仍为 V5）**，规格见 [docs/V6_CROSSROAD_MAP_SPEC.md](./docs/V6_CROSSROAD_MAP_SPEC.md)。
  - 全服 6 名玩家**永远在同一张连续大地图游玩**：南端炫耀大道居中出生，右前方 `FrostyBloxer`（Tier 4 黄金水晶宫殿 + 8 只发光变异巨兽 + 冲天稀有光柱）与左前方 `SantaClaus_Pro`（Tier 3 极光宫殿 + 6 只神兽）第 0 帧即入画；支持点击排行榜或 3D 基地直接弹出 **【围观神兽展厅】**。
  - 一路向北贯通 4 大反差主题区：**W1 北极雪坡 (`1x`)** → **W2 热带圣诞海岛 (`6x`)** → **W3 赛博玩具宇宙 (`48x`)** → **W4 跨年烟花元宝城 (`300x`)**，东西翼同图集成 **3D Top-3 领奖台 / 篝火挂机圈 / 50m 巨型大嘴 Boss**；AI 玩家真实活跃在 W1–W4 全区赛道并定时 `R` 回家炸宠炫耀。
- **爆款级 Roblox 低模美术大升级（v3.0）**：
  - **三段渐变天空穹顶与生态天象（`SkyDomeBuilder.ts`）**：`820m` 3-Stop 渐变穹顶 + 20 朵 `InstancedMesh` 低模蓬松云 + W1 极光双飘带与冬日暖阳 / W2 热带黄金太阳 / W3 双环玩具土星与星群 / W4 巨型灯笼满月与天灯；
  - **4 大高耸动态地标 & 程序化纹理地面**：W1 52m 旋转糖果摩天轮 + 48m 糖果钟楼 + 高架北极特快小火车 + 红金织纹地毯与拐杖糖拱门；W2 48m 旋转灯塔 + 54m 提基糖果火山 + 柔波金沙海浪；W3 45m 悬浮机甲头像与三重旋转霓虹星环；W4 55m 旋转黄金盘龙宝塔 + 天灯阵；
  - **Modern Toy-Box 亮白大理石底座与糖果标牌**：淘汰暗黑底座与黑牌，全底座/门牌/名牌升级为暖白大理石 + 糖果金彩边 + 奶油白圆角描边卡片（含地面软接触阴影）。
- **8 大病毒式搞笑彩蛋 & 第 44 只绝版鸭皇**：
  - 全图分布 8 个可撞击/点击整活彩蛋（**“千万别按”核弹红钮触发 15 秒大头娃娃模式**、墨镜雪怪 DJ 蹦迪台、墨镜巨鸭皇、圣诞烟囱冲天大炮 2.2s 飞跃、巨型香蕉皮 720° 陀螺、外星飞碟 2.0s 牵引悬浮、暴富黄金大锣十连烟花、摸鱼策划长椅），配 7 套 Web Audio 喜剧音效与爆发粒子；
  - 首次互动巨鸭皇必得第 44 只绝版神兽 **【墨镜整活鸭皇】(`secret_sunglasses_duck`)**，集齐 8/8 自动解锁 **`ach_prank_master`（+15% 全局金币）** 与 **【整活大师】** 称号！
- **44 只全图鉴 + 三层防爆仓 + 无损圣诞树转生**：10 套程序化 Low-Poly 骨骼 × 4 大世界主题换肤（`40` 只核心图鉴不变）+ `4` 只特别神宠（首充金铃神鹿 / 12 日签到星云冰龙 / 60 分钟在线姜饼糖霜翼龙 / 彩蛋墨镜整活鸭皇）；支持自动换强、3 合 1 自动升星、按稀有度过滤自动熔炼；圣诞树 Lv.25+ 触发无损转生（保留全部宠物、图鉴、世界、成就、彩蛋与 LiveOps 进度）。
- **完整 LiveOps 与商业化闭环**：
  - 开局 6 套节日外观捏脸启动页 + 4 步实时互动新手引导 + 满球自动提示；
  - 8 档在线时长礼包、8 扇区 SVG 幸运大转盘 + 3 种 5 分钟乘法增益药水、6 枚节日兑换码、12 条递进任务、12 日圣诞签到、8 大成就称号；
  - **5 档圣诞荣耀阶梯（Prestige Tier 0–4）** + 正交 4 Pass + 3 种全服派对（召唤 **28m/35m/45m 天空黄金巨像** + 顶部【发 ty!! 领谢礼】）。
- **2025–2026 Modern Toy-Box UI**：亮冰白/奶油卡片、糖果斜纹页眉、全量纯内联 SVG（零豆腐块，`src/ui` 21 份文件 + `index.html` 均达到 `ERROR: 0 | WARN: 0 | INFO: 0`）、顶部 `<= 2` 行 HUD、桌面大陆进度雷达、任务弹窗内嵌「搞笑彩蛋 (X/8)」页签与移动端抽屉自适应。

---

## 二、 快速启动与开发命令

> **前置环境**：Node.js 18+（Windows PowerShell 5.1 下如遇脚本策略限制，可使用 `npm.cmd` 替代 `npm`）。

```bash
# 1. 安装依赖
npm install

# 2. 启动本地热更新开发服（默认 http://localhost:5173/）
npm run dev

# 3. 生产构建（含 tsc --noEmit 类型严格校验与 Vite 分包）
npm run build

# 4. 本地预览生产构建包（默认 http://localhost:4173/）
npm run preview

# 5. 运行全系统自动化闭环单测（18 / 18 测试用例全绿）
npm test

# 6. 运行 Roblox UI 现代化与静态卫生严格扫描（21 文件 0 / 0 / 0）
npm run audit:ui
```

---

## 三、 操作指引 & 节日兑换码

### 常用键位与交互
- **移动雪球**：`WASD` / 方向键（手机端使用左下角虚拟摇杆）
- **视角控制**：`Q` / `E` 或鼠标右键拖拽旋转偏航角，鼠标滚轮缩放
- **冲刺 / 自动 / 回家炸宠**：`Space` 冲刺 · `F` Auto 滚球 · `R`（或右下【回家炸宠】）0 秒瞬回圆盘炸开
- **3D 场景直点**：直接点击邻居基地看神兽展厅、点击基地左右 3D 升级台强化雪球/圣诞树、狂点偷货雪熊封箱

### 6 枚正式版节日兑换码（左侧【兑换码】输入，大小写不敏感）
| 兑换码 | 奖励内容 |
| :--- | :--- |
| `XMAS2026` | `+5,000 金币` + `+60 体验 R$` + `1 张转盘券` |
| `SNOWBALL` | `+10,000 金币` + `2x 巨球暴涨药水 ×1` |
| `FREEPET` | 赠送 `极光变异 · 雪地白狐 ×1` |
| `LUCKYSPIN` | `+3 张转盘券` + `2x 极光幸运药水 ×1` |
| `BOOST2X` | `2x 金币狂潮药水 ×1` + `2x 极光幸运药水 ×1` |
| `VIPGIFT` | `+120 体验 R$` + `+500 喂胖 EXP` + `+5,000 金币` |

---

## 四、 目录结构与项目文档

```text
├── .agents/
│   ├── plugins/roblox-game-studio/ # 13 人全年龄段 Roblox 爆款工作室插件 (v2.1.0 编制 + roblox-hit-review / roblox-luau-porting 双技能)
│   └── skills/                     # Roblox Modern Toy-Box UI 设计规范与静态审计脚本
├── docs/
│   ├── GDD.md             # 完整游戏策划总纲（世界、宠物、数值、商业化、LiveOps）
│   ├── ARCHITECTURE.md    # 工程架构、模块职责与 1:1 Roblox Studio Luau 映射指南
│   ├── V6_CROSSROAD_MAP_SPEC.md # V6 十字环岛地图规格（已采纳、待开发）
│   ├── images/v6/         # V6 中文蓝图、鸟瞰渲染与环岛视角图
│   └── QA_Report.md       # 终版 5 项门禁、18/18 单测与三视口 Chromium 实机验收报告
├── src/
│   ├── shared/            # 全局 TypeScript 领域契约与快照接口 (types.ts)
│   ├── config/            # 1:1 可移植纯数据配置表 (worlds/pets/upgrades/shop/quests/calendar/achievements/liveops/easterEggs/index)
│   ├── systems/           # 与渲染解耦的核心经济、养成、事件、LiveOps、彩蛋与商业化状态机
│   ├── art3d/             # 零外部资产程序化 Low-Poly 3D 动物、天空穹顶、地标彩蛋、基地与荣耀进化模型
│   ├── vfx/               # 零 GC 池化粒子系统、Web Audio 合成/喜剧音效与 Hitstop/震屏反馈
│   ├── core/              # 60 FPS 游戏主引擎、雪球伪物理、无缝大陆控制、5 名 AI 玩家与存档迁移
│   └── ui/                # 2025-2026 Modern Toy-Box HUD、全模态弹窗与零豆腐块内联 SVG 库
├── tests/
│   └── verify_systems.mjs # esbuild 打包全核心系统与配置的 18 项自动化验收测试套件
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

- 📘 **策划全案**：[docs/GDD.md](./docs/GDD.md)
- 🏗️ **技术架构 & Roblox 复刻指南**：[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- 🧪 **终版 QA 验收报告**：[docs/QA_Report.md](./docs/QA_Report.md)
- 🗺️ **V6 十字环岛地图规格（已采纳、待开发）**：[docs/V6_CROSSROAD_MAP_SPEC.md](./docs/V6_CROSSROAD_MAP_SPEC.md)


---

## 五、 内嵌 Roblox 爆款工作室插件（`.agents/plugins/roblox-game-studio/` v2.1.0）

仓库内置 **13 人全年龄段 Roblox 爆款与商业化研发工作室插件与双核心技能**，确保后续迭代与 Roblox Studio 移植保持统一生产规范：
- **13 人严格文件分工**：`studio-pm`、`game-designer`、`growth-monetization`（增长与商业化一票否决）、`playtest-critic`（全年龄段只读试玩挑刺）、`spender-critic`（付费玩家与商业化体验只读验货）、`roblox-luau-architect`（Rojo/ProfileStore/Luau 架构）、`art-director`、`artist-3d`、`vfx-audio`、`dev-core`、`dev-systems`、`ui-designer`、`qa-tester`。
- **双核心技能**：[`roblox-hit-review`](.agents/plugins/roblox-game-studio/skills/roblox-hit-review/SKILL.md)（5 维爆款发版预审评分）与 [`roblox-luau-porting`](.agents/plugins/roblox-game-studio/skills/roblox-luau-porting/SKILL.md)（TS → Luau / Rojo 服务端权威 1:1 映射）。
