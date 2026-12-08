# 《滚雪球粘万兽！》爆款级 Roblox 低模美术大升级 × 8 大病毒式彩蛋全案规格（Locked Spec v3.0）

> 策划组 × 美术组 × 动效音效组联席定案，作为 Phase 2 契约锁死与 Phase 3 平行开发的唯一权威标准。

---

## 一、视觉诊断与 Roblox 爆款对标策略
对标 *Pet Simulator 99*、*Adopt Me!*、*Grow a Garden* 畅销榜低模审美核心法则：
1. **高饱和亮丽糖果配色 + 三段式渐变天空穹顶**：
   - 彻底废弃单一暗色 `scene.background`；引入 camera-following **3-Stop SkyDome (`SkyDomeBuilder.ts`)**（顶空渐变 → 柔光地平线晕 → 下方云底衔接），配合 20 朵低模蓬松飘浮云朵与 4 大生态专属天象（W1 极光双飘带 + 冬日暖阳、W2 硕大金日 + 光晕、W3 土星双星环玩具星球 + 闪烁星辰、W4 巨型灯笼大满月 + 缓升天灯）。
2. **彻底淘汰“黑轮胎展台 + 暗黑灰盒地面 + 深色牌匾”**：
   - `BaseBuilder.ts` 全量清除 `#1e293b` / `#334155` / `#0f172a` 暗黑底座，统一换装为 **Modern Toy-Box 亮白大理石底座（`#f8fafc` / `#fffdf7`）+ 糖果红/晴空青/鎏金双色腰带**；
   - `drawBadgeCanvas` 与 `drawSignTexture` / `drawNameTagCanvas` 全面换装 **奶油白圆角描边卡片**，实现 3D 场景与 2D Toy-Box UI 零割裂；
   - 地面全部升级为 **程序化 CanvasTexture（雪砖/雪橇雪道、红金菱格织纹地毯、扇贝纹金沙+海浪白沫、霓虹电路、红金祥云砖）**，严控 `y` 错层 + `polygonOffset` 零 Z-fighting。
3. **第 0 帧即见的高耸动态地标（Scale Contrast）**：
   - **W1 极地村落**：52m 高旋转糖果摩天轮 `(-118, 0, -78)` + 48m 糖果大钟楼 `(114, 0, -98)` + 高架巡航北极特快玩具小火车 + 大道拐杖糖拱门与悬垂彩灯串 + 暖光姜饼木屋群；
   - **W2 热带海岛**：48m 红白条纹海岛灯塔（旋转探照灯束）`(-118, 0, -265)` + 54m 提基笑脸糖果火山 `(122, 0, -295)` + 动态绿松石海浪白沫带；
   - **W3 赛博玩具宇宙**：45m 巨型悬浮机甲玩具头像 + 三层倾斜旋转霓虹星环 `(0, 38, -568)`；
   - **W4 跨年烟花城**：55m 旋转黄金盘龙五重宝塔 + 漂浮红金天灯阵 `(0, 0, -768)`。
4. **物理与角色手感升级**：
   - `SnowballMesh.ts` 增加程序化雪晶/椰壳/霓虹蜂窝/红金祥云质感纹理；
   - `AvatarFactory.ts` 新增 **0-GC `setBigHeadMode(avatar, enabled)`**；
   - `PetFactory.ts` 新增第 44 只绝版神兽 **`secret_sunglasses_duck`（墨镜整活鸭皇）** 专属建模与六亲不认摇摆步。

---

## 二、8 大病毒式整活彩蛋（已逐一核验无碰撞、15–25s 冷却、零负惩罚）

| # | `EasterEggId` | 世界 | 坐标 `{x, y, z}` | 半径 | 名称与触发视觉梗 | 搞笑弹幕（Punchline） | 首次奖励 / 重复奖励 |
| :-: | :--- | :-: | :-: | :-: | :--- | :--- | :--- |
| 1 | `egg_do_not_press` | `w1` | `{20, 0, 102}` | 4.8 | **"千万别按"核弹红钮**（猛砸弹起+彩纸爆炸+全员大头 15s） | `警报! 谁手欠按了红按钮?! 全员大头整活 15 秒!` | 首:`+800 Coins + 1转盘券` / 复:`15s大头+200 Coins` |
| 2 | `egg_dj_yeti` | `w1` | `{-64, 0, 54}` | 5.2 | **墨镜雪怪 DJ 蹦迪台**（DJ搓盘+霓虹舞池光环+电音Drop） | `DJ 雪怪 Drop the Beat! 全场萌宠一起摇摆蹦迪!` | 首:`+1,000 Coins + 1转盘券` / 复:`+250 Coins` |
| 3 | `egg_giant_duck` | `w1` | `{64, 0, -26}` | 5.5 | **墨镜巨鸭皇本尊**（狂晃弹跳+橡皮鸭三连嘎叫+水花金光） | `嘎嘎嘎!! 别挤我墨镜! 送你一只墨镜小鸭皇去滚吧!` | 首:**必得第44宠 `secret_sunglasses_duck`** / 复:`+1,500×世界倍率` |
| 4 | `egg_chimney_cannon` | `w1` | `{-64, 0, -135}` | 5.2 | **圣诞烟囱冲天大炮**（2.2s 抛物线高空飞跃雪坡+彩纸拖尾） | `咻砰!! 圣诞快递发射了一枚巨型雪球炸弹!` | 首:`雪球+2.0m + 2,000 Coins` / 复:`飞天特技 + 雪球+1.2m` |
| 5 | `egg_banana_slip` | `w2` | `{62, 0, -280}` | 5.2 | **巨型香蕉皮滑倒牌**（3.5m 玩具香蕉皮720°狂转+海滩水花） | `滑溜警告! 这根热带香蕉皮连巨型椰子都敢绊倒!` | 首:`+25,000 Coins + growth_2x药水×1` / 复:`+8,000 Coins` |
| 6 | `egg_ufo_abduct` | `w3` | `{-62, 0, -480}` | 5.5 | **外星飞碟吸雪球光束**（悬浮牵引转圈 2.0s + 小牛倒挂退货） | `外星人急电: 这颗雪球太重超载了, 紧急原路退货!!` | 首:`+25 体验R$ + 180,000 Coins` / 复:`悬浮兜风 + 30,000 Coins` |
| 7 | `egg_fortune_gong` | `w4` | `{62, 0, -675}` | 5.5 | **暴富黄金大锣**（金锣震波+十连发高空烟花秀+满屏金雨） | `一鸣惊人!! 恭喜发财十连烟花已为你包场点亮!` | 首:`+1,800,000 Coins + 2转盘券` / 复:`十连烟花 + 250,000 Coins` |
| 8 | `egg_developer_bench` | `w1` | `{-68, 0, 108}` | 4.8 | **摸鱼策划长椅**（程序猿捧咖啡抱笔记本惊跳逃窜） | `被抓包了! 策划正在偷偷调高爆率! 塞你封口费别举报!` | 首:`+2,500 Coins + luck_2x药水×1 + 2转盘券` / 复:`+500 Coins` |

**集齐 8/8 终极奖励**：
- 自动解锁成就 **`ach_prank_master`**（永久 **`+15%` 全局金币**）；
- 解锁并可佩戴炫耀称号 **`title_prank_master`**（`整活大师`，严格 0 Emoji）；
- 若背包尚无 `secret_sunglasses_duck` 则自动补发 1 只。

---

## 三、严格文件所有权与接口契约
- **`game-designer`**：`src/shared/types.ts`, `src/config/easterEggs.ts` (new), `src/config/pets.ts`, `src/config/achievements.ts`, `src/config/worlds.ts`, `src/config/index.ts`
- **`art-director`**：`src/art3d/SkyDomeBuilder.ts` (new), `src/art3d/WorldBuilder.ts`, `src/art3d/index.ts`
- **`artist-3d`**：`src/art3d/BaseBuilder.ts`, `src/art3d/SnowballMesh.ts`, `src/art3d/PetFactory.ts`, `src/art3d/AvatarFactory.ts`
- **`vfx-audio`**：`src/vfx/SoundEngine.ts`, `src/vfx/ParticleSystem.ts`, `src/vfx/JuiceEffects.ts`
- **`dev-systems`**：`src/systems/EasterEggManager.ts` (new), `src/systems/index.ts`
- **`dev-core`**：`src/core/SaveManager.ts`, `src/core/WorldManager.ts`, `src/core/GameEngine.ts`
- **`ui-designer`**：`src/ui/svgIcons.ts`, `src/ui/UIManager.ts`, `src/ui/QuestModal.ts`, `src/ui/ToastFeed.ts`, `src/ui/styles.css`
- **`qa-tester`**：`tests/verify_systems.mjs`

> 严守：`CORE_CODEX_SPECIES === 40`；`npm.cmd run audit:ui` 与 `index.html` 保持 `ERROR: 0 | WARN: 0 | INFO: 0`；0 外部 URL；稳定 60 FPS。
