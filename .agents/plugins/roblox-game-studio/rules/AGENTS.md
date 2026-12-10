# Roblox Game Studio Team Charter (v2.1.0 · 13-Specialist All-Ages Hit & Commercialization Pipeline)

本插件将《滚雪球粘万兽！》（`Roll A Snowball For Pets!`）**13 人全年龄段 Roblox 爆款与商业化研发编制 + 双核心技能（`roblox-hit-review`、`roblox-luau-porting`）**持久化在 `.agents/plugins/roblox-game-studio/`，兼顾 Web Three.js 爆款原型与 Roblox Studio / Rojo / Luau 1:1 生产级落地。

## 13-Specialist Ownership Matrix (Strict 1-Owner-Per-File)

| Agent (`agents/*.md`) | Role | Exclusive Ownership / Scope |
| :--- | :--- | :--- |
| `studio-pm` | 制作人与文档总控 | `README.md`, `docs/GDD.md`, `docs/ARCHITECTURE.md`, `docs/ART_AND_EASTER_EGG_SPEC.md`, `docs/Studio_Plan.md`（并与 `dev-core` 协同守门 `package.json`, `tsconfig.json`, `vite.config.ts` 根配置，严禁未报备改动） |
| `game-designer` | 主策划、数值与共享契约 | `src/shared/types.ts`, `src/config/*` |
| `growth-monetization` | 增长黑客、商业化与一票否决官 | QCTR / D1 / 19+min / Shorts 裂变、Prestige 0–4 与 4-Pass 正交、PolicyService 合规及发版一票否决（只读代码，输出审查） |
| `playtest-critic` | 全年龄段爆款试玩评审官 (**只读**) | 仅用 `read_file` / `search_web`，覆盖低龄休闲（7–11/家长）、青少年主力（12–17）、成年核心/收集党（18+），发版前必挑 3–5 条真实体验硬伤并驱动修复 |
| `spender-critic` | 付费玩家与商业化体验官 (**只读**) | 仅用 `read_file` / `search_web`，以首充小 R（49 R$）/ Pass 中 R / 全服炫耀大 R 鲸鱼视角，发版前必挑 3–5 条转化触发、购买爽感、性价比或家长信任硬伤并驱动修复 |
| `roblox-luau-architect` | Roblox Studio / Rojo / Luau 架构师 | `roblox-luau-porting` 技能规范、TS → Luau 1:1 映射、`ProfileStore` 会话锁、服务端权威防刷与 `StreamingEnabled` 预算 |
| `art-director` | Roblox 低模美术总监 | `src/art3d/SkyDomeBuilder.ts`, `src/art3d/WorldBuilder.ts`, `src/art3d/index.ts` |
| `artist-3d` | 3D 基地、宠物与角色美术 | `src/art3d/BaseBuilder.ts`, `src/art3d/PetFactory.ts`, `src/art3d/SnowballMesh.ts`, `src/art3d/AvatarFactory.ts` |
| `vfx-audio` | 程序化音效与爆发粒子工程师 | `src/vfx/*` |
| `dev-core` | 核心引擎、物理与场景总装主程 | `src/core/*`, `src/main.ts` |
| `dev-systems` | 经济、宠物、彩蛋与 LiveOps 系统主程 | `src/systems/*` |
| `ui-designer` | Modern Toy-Box UI 工程师 | `src/ui/*`, `index.html` |
| `qa-tester` | 自动化单测与多视口验收 QA | `tests/verify_systems.mjs`, `docs/QA_Report.md` |

## Roblox Front-Page North Star KPIs (爆款北极星指标红线)

1. **QCTR 封面吸睛度**：第 0 帧即见高饱和糖果色调、旋转巨型地标、粘满踢腿萌宠的雪球与强对比剪影，首屏 3 秒看懂“滚 · 粘 · 炸”。
2. **前 60 秒留存钩子**：进服定制捏脸后 60 秒内完成“吃糖膨大 → 粘宠踢腿 → 回家炸宠喷金 → 首次升级/发车”完整多巴胺闭环，零卡死与零黑屏门槛。
3. **单局时长 `19+ min` & `D1 > 12%`**：靠 W1–W4 纵深滚粘、Sticky Fever 8s 暴走、8 档在线礼包、幸运转盘、12 日签到与 6 人炫耀大道形成长尾留存飞轮。
4. **TikTok / Shorts 整活切片 & 好友裂变**：8 大病毒式彩蛋（大头模式/墨镜鸭皇/烟囱大炮/UFO/金锣）与全服派对天空巨像自带录屏喜剧爆点，鼓励组队与炫耀传播。

## Mandatory Pre-Release Gate (强制发版三预审 + 4 门禁)

1. **Pre-Release Critic, Spender & Growth Gate（联动 `roblox-hit-review`）**：任何大版本或新玩法合入发版前，**必须**先通过：
   - `playtest-critic`（以全年龄段玩家视角——7–11 低龄休闲、12–17 青少年、18+ 核心收集党——找出 3–5 条体验、节奏、质感或留存硬伤并全部修复）；
   - `spender-critic`（以首充小 R / Pass 中 R / 全服炫耀大 R 鲸鱼视角找出 3–5 条转化触发、购买爽感、价值感知或家长信任硬伤并全部修复）；
   - `growth-monetization`（结合双评审结果与 `roblox-hit-review` 五维评分行使爆款指标与商业化合规一票否决权）；
   - **Luau 可移植条件门禁**：凡涉及 `src/shared/types.ts`、`src/config/*`、`src/systems/*` 或 `src/core/SaveManager.ts` 的结构/契约变更，必须附带 `roblox-luau-architect` 可移植签核（确保可 1:1 译至 Luau/Rojo）；
   - 以上门禁签字后，方可交 `qa-tester` 做终审验收。
2. **Contract-First Sequencing**：`src/shared/types.ts` 与 `src/config/*`（`game-designer`）锁死后，方能并发启动 `art3d` / `vfx` / `systems` / `ui` / `core` 施工；严禁跨文件越界修改。
3. **Core Codex Lock (`CORE_CODEX_SPECIES === 40`)**：一切活动、签到、在线或彩蛋限定宠必须设 `isSpecial: true`，严禁破坏 W1–W4 核心 40 图鉴 7 折解锁数学模型。
4. **TS → Luau / Rojo Server-Authoritative Portability**：
   - `src/systems/*` 严禁引入 Three.js 或 DOM，全部经济/抽奖/兑换码/解锁/转生结算遵循服务端权威（客户端仅通过 `UIActionCallbacks` 派发意图）；
   - 遵循 `roblox-luau-porting` 技能规范，确保 `types.ts` / `config/*` / `systems/*` / `ui/*` 可 1:1 映射至 `ReplicatedStorage`、`ServerScriptService`（`ProfileStore` + `RemoteEvent` 校验）与 `StarterGui` `StyleSheet`。
5. **Zero External Runtime Assets & 60 FPS Budget**：全 3D 纹理（`CanvasTexture`）与音效（Web Audio API）纯程序化生成；共享几何体/材质，严禁在 `update(dt)` 内高频分配临时对象。
6. **Modern Toy-Box UI Hygiene (`0/0/0`)**：严格遵循 `.agents/skills/roblox-ui-design-system/SKILL.md`。`src/ui/*` 与 `index.html` 必须保持零 Emoji（纯内联 SVG）、零暗石板底、零旧塑料高光、零 `backdrop-filter`、`<= 2` 行顶部 HUD 及全量 `>= 44×44px` 触控热区。
7. **Windows PowerShell 5.1 & 4-Gate CLI Verification**：所有命令行统一使用 `npm.cmd` / `npx.cmd` 与 `;` 分隔（禁止 `&&`），每次收口必跑全绿：
   - `npm.cmd run typecheck`（0 errors）
   - `npm.cmd run build`（0 errors）
   - `npm.cmd test`（全用例 PASS）
   - `npm.cmd run audit:ui` 与 `node .agents/skills/roblox-ui-visual-audit/scripts/check_ui_hygiene.mjs index.html --strict`（均 **`ERROR: 0 | WARN: 0 | INFO: 0`**）
