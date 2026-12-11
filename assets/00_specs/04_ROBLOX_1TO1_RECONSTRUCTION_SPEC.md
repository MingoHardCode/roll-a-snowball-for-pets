# 04 · Roblox Studio 1:1 场景重构与工程落地规范（`RBS-1TO1-RECON-SPEC · V6.7`）

> **文档编号**：`RBS-1TO1-RECON-SPEC`  
> **对标基准**：`docs/ROBLOX_REAL_MAP_DESIGN_BIBLE.md`（V6.6 `1m = 4 studs` · R15 `5.5 studs` 实测标尺 + V6.7 W1 专项定稿）  
> **执行工具**：`assets/04_scene_layout/SceneReconstructor.luau`（`--!strict`）· `assets/04_scene_layout/validate_layout.mjs`

---

## 1. 工程目标与 1:1 还原闭环

本规范定义从 **Tripo3D / Meshy 3D 生成资产（`.glb` / `.fbx`）** 与 **JSON 坐标清单（`lobby_placements.json` / `w1_xmas_placements.json`）** 到 **Roblox Studio 1:1 可运行场景** 的端到端确定性流水线：

1. **布局零偏差校验**：先通过 `node assets/04_scene_layout/validate_layout.mjs` 校验 `prop_catalog.json` 与两份 `*_placements.json` 的引用完整性、尺寸一致性及 V6.6 空间红线（退出码 `0` 方可导入）。
2. **即时白盒（Whitebox）先行**：即使 Tripo/Meshy `.glb/.fbx` 尚未全部导入，`SceneReconstructor.luau` 也会在缺失 `ServerStorage/AssetKit/<asset_id>` 时自动生成 **等比彩色 `PlaceholderBox` + 悬浮 `BillboardGui` 标签**，在 Studio 中 5 秒内完成全图空间比例与 R15 步行穿行验收。
3. **热替换真模型（AssetKit Drop-In）**：将导入规范化后的 `MeshPart` / `Model` 放入 `ServerStorage/AssetKit/<asset_id>` 后，再次运行重构器即可 1:1 无缝替换为最终美术资产，位置、朝向、碰撞与流式模式零改动。

---

## 2. Tripo / Meshy `.glb` / `.fbx` -> Roblox Studio Asset Manager 导入设置

### 2.1 导出前检查（Tripo3D / Meshy / Blender 预处理）
- **世界原点与轴向**：模型底部几何中心对齐 `(0, 0, 0)`，正面朝向 **`-Z`**（Roblox Front），上方为 **`+Y`**，右侧为 **`+X`**。
- **三角面与贴图**：遵循 `prop_catalog.json` 目标面数预算（小道具 `400–1,500 tris`，摆摊车/中等建筑 `1,500–4,500 tris`，大型地标 `5,000–15,000 tris`）；优先使用纯色顶点色 / Low-Poly 风格化漫反射贴图（`<= 1024x1024`，移动端友好），避免多张高分辨率 PBR 法线/粗糙度贴图叠加。
- **多部件/动画件拆分**：需要程序化旋转或运动的子件（如 `PROP_W1_01` 摩天轮转轮、`PROP_W1_06` 烟囱炮管、小火车车厢）在 `.glb/.fbx` 内独立命名子节点，导入为单个 `Model` 容器。

### 2.2 Roblox Studio 3D Importer（Asset Manager）锁定参数

打开 Roblox Studio -> **Home / View -> Asset Manager -> Import 3D**，对每个 `.glb` / `.fbx` 严格应用以下导入配置：

| 导入面板参数（Studio 3D Importer） | 锁定值 | 说明 |
| :--- | :--- | :--- |
| **Scale Unit（缩放单位）** | **`Studs`**（若源模型按 `1 unit = 1 stud` 导出）或任意固定单位后由 `SceneReconstructor` 统一 `ScaleTo` | 最终以 `prop_catalog.json` 的 `size_studs [sx, sy, sz]` 为唯一尺寸权威 |
| **Anchored（锚固）** | **`true`** | 所有静态建筑、摆摊车、地标与装饰道具必须默认锚固 |
| **Import As Model** | **`true`**（多部件道具） / 单 `MeshPart`（单网格道具） | 无论单 `MeshPart` 还是 `Model`，均统一打包进 `ServerStorage/AssetKit/<asset_id>` |
| **Rig Type** | **`None`（严禁勾选 R15/R6）** | **零宠物/道具 `Humanoid` 铁律**，杜绝多余骨架开销 |
| **Pivot / Origin Alignment** | **Bottom-Center（底部中心）** | 导入后由 `SceneReconstructor.NormalizeAssetKit()` 强制重算并校准 `WorldPivot` 至包围盒底面中心 `(cx, minY, cz)` |
| **Front Axis（正面朝向）** | **`-Z`** | 旋转 `[0, 0, 0]` 时模型正面严格朝向北/负 Z 方向 |
| **Use Imported Materials** | Low-Poly 贴图选 **`SurfaceAppearance`**（仅 ColorMap）或直接赋 `SmoothPlastic` + 纯色 | 大面积地面与纯色低模切勿叠加重噪点 PBR |
| **CollisionFidelity** | 按 `prop_catalog.json` 指定：建筑/摊车/墙体 **`Box`** 或 **`Hull`**；穿行门/装饰细节 **`Box` (`CanCollide = false`)**；精准斜坡/擂台桥 **`PreciseConvexDecomposition`** | 绝不对纯视觉装饰件启用 `PreciseConvexDecomposition`，以免浪费物理内存 |
| **RenderFidelity** | **`Automatic`**（常规道具） / **`Performance`**（高频复用的松树、栅栏、糖果） | 兼顾远景轮廓与移动端 2GB RAM 预算 |

---

## 3. `ServerStorage/AssetKit/<asset_id>` 资产仓库标准

导入完成后，所有 Tripo/Meshy 模板按 `asset_id` 精确命名存放于 `ServerStorage/AssetKit/`：

```text
ServerStorage/
├── AssetKit/
│   ├── PROP_HUB_01_candy_fountain            (Pilot 1: [18, 12, 18] studs，底面中心 WorldPivot)
│   ├── PROP_HUB_02_limited_chest_stall       ([10, 12.4, 9] studs)
│   ├── ...                                   (共 46 个 Tripo/Meshy `mesh_tripo_meshy` 资产；严禁含 Roblox 角色)
│   ├── PROP_YARD_16_universal_star_start_arch([108, 72, 12] studs，88st 净宽，CanCollide = false)
│   ├── PROP_BOSS_03_candy_ice_dragon         ([48, 80, 52] studs)
│   └── PROP_W1_06_chimney_cannon             (Pilot 2: [14, 18, 14] studs)
├── SceneManifests/
│   ├── prop_catalog                          (StringValue: assets/02_prop_catalog/prop_catalog.json，79 项)
│   ├── lobby_placements                      (StringValue: assets/04_scene_layout/lobby_placements.json，143 条)
│   └── w1_xmas_placements                    (StringValue: assets/04_scene_layout/w1_xmas_placements.json，83 条)
└── TrackThemes/
    └── W1_Xmas                               (由 SceneReconstructor 按北向 -Z 规范生成并复用)
```

### 自动尺寸与轴心归一化规则（`NormalizeAssetKit`）
`SceneReconstructor.luau` 启动时遍历 `ServerStorage/AssetKit` 下每个模板，执行幂等归一化：
1. **统一封装**：若模板是裸 `MeshPart`，保持或读取其 `MeshPart.Size` 与 `PivotOffset`；若是 `Model`，调用 `Model:GetBoundingBox()` 计算当前包围盒尺寸 `(curX, curY, curZ)`。
2. **等比 / 精确缩放**：
   - 单 `MeshPart`：直接设置 `meshPart.Size = Vector3.new(sx, sy, sz)`（或按期望高度比缩放后微调至精确 `size_studs`）。
   - `Model`：计算 `scaleFactor = targetY / curY`（当长宽高比例一致时执行 `model:ScaleTo(model:GetScale() * scaleFactor)`）；若三轴存在比例误差且为白盒/多Part组合，则发出 `warn()` 提示美术检查原始导出宽高比。
3. **底面中心 `WorldPivot` 校准**：计算 `bboxCFrame, bboxSize = model:GetBoundingBox()`，将 `model.WorldPivot = CFrame.new(bboxCFrame.Position - Vector3.new(0, bboxSize.Y * 0.5, 0))`（保留模板朝向旋转）；对单 `MeshPart` 设置 `PivotOffset = CFrame.new(0, -meshPart.Size.Y * 0.5, 0)`。
4. **模板属性安全锁**：将模板内所有 `BasePart.Anchored = true`，禁止保留残余 `Humanoid`、`Script` 或未知 Weld。

---

## 4. `native_part` 基础几何、`roblox_native_rig` 原生 R15 与 `256×256` Stud 材质规范

### 4.1 三大 `build_type` 分工与禁止角色建模铁律
`prop_catalog.json` 共计 `79` 项标准资产，按 `build_type` 严格划分为三类：
1. **`native_part`（`30` 项）**：地面、圆环、红毯、阶梯梯田、Divider、前庭砂石、Boss 桥与擂台、浮空岛盘、W1 下坡雪道底盘、霓虹 `STEP` 踩踏圈、`CloudSea` 及 15 段隐形 `NATIVE_W1_CLOUD_SEA_WALL` 空气墙——全部由 `SceneReconstructor.luau` 原生生成（`InvisibleBoundary`/`CloudSeaWall` 自动设 `Transparency = 1`、`CastShadow = false`）。
2. **`mesh_tripo_meshy`（`46` 项）**：全部建筑、摆摊车、拱门、地标、家具、树木、路灯、Boss 冰龙与整活道具。**严格禁止在任何 Tripo/Meshy 3D 模型（含 `PROP_HUB_08_top3_podium_stall`、`PROP_HUB_13_egg_dev_bench`、所有市集摊位与 Zone B 推车）中烘焙 Roblox 方块人形/角色！**
3. **`roblox_native_rig`（`3` 项）**：以下 3 类人形资产**绝不走 Tripo/Meshy**，由 Roblox 原生 R15 骨架系统在引擎内直接生成（跳过 `ServerStorage/AssetKit`）：
   - **`PROP_HUB_09_top_gifter_statue`**（`[6, 18, 6]` studs）：由 `SceneReconstructor` 创建 `2 studs`（`0.5m`）原生大理石金边底座 + 上方 `16 studs` 纯金 R15 雕像锚点（挂载 `TOP_GIFTER_STATUE_SCALE` 属性与 `Players:CreateHumanoidModelFromDescription` 运行时换装钩子，默认或离线 Edit 模式下以等比纯金 R15 骨架占位）。
   - **`PROP_HUB_10_vendor_npc`**（`[2.4, 5.5, 1.4]` studs，4 处市集摊主）与 **`PROP_YARD_15_neutral_vendor_npc`**（`[2.4, 5.5, 1.4]` studs，7 处 Zone B 中立百搭摊主）：由 `SceneReconstructor` 直接生成标准 `5.5 studs` R15 NPC 锚点（优先调用 `Players:CreateHumanoidModelFromDescription`，离线回退为精确 R15 积木骨架，`Anchored = true`、`WorldPivot` 底面中心、附加 `HumanoidDescription` 换装属性与 `VendorNPC` 标签）。

### 4.2 `native_part` 基础几何与 `256×256` Stud 材质规范

`native_part` 类型资产不经过 Tripo/Meshy，由 `SceneReconstructor.luau` 直接通过 Roblox 原生 `Part`（`Block` / `Cylinder` / `Wedge`）程序化构建，确保零三角形浪费与绝对几何精度：

1. **`256×256` Stud `MaterialVariant` 管线**：
   - 在 `MaterialService` 下创建名为 **`ToyBoxStud2D`** 的 `MaterialVariant`（`BaseMaterial = Enum.Material.SmoothPlastic`，`StudsPerTile = 4`）。
   - 当清单项 `material == "SmoothPlastic_Stud2D"` 或 `tags` 包含 `"Stud2D"` 时，`SceneReconstructor` 自动将底材设為 `Enum.Material.SmoothPlastic` 并绑定 `ToyBoxStud2D`（显存 `< 0.5 MB`），**严禁铺设数以千计的 3D 凸起 Stud `Part`**。
   - **Roblox `Cylinder` 轴向说明**：Roblox 原生 `Part.Shape = Enum.PartType.Cylinder` 默认以局部 `+X` 为圆柱高轴；`SceneReconstructor` 自动将其 `Size` 映射为 `(sy, sx, sz)` 并旋转 `CFrame.Angles(0, 0, math.rad(90))`，保证圆柱底面严格水平贴地。
2. **核心 `native_part` 清单**：
   - **Hub 区域**：中央圆形主广场地板（`r = 104 studs`）、`1.35x` 环形加速大道（`r = 64..104 studs`）、穿心十字红毯通道（宽 `40 studs`）、3 座外凸半圆彩蛋壁龛底座（`r = 121.6 studs`）。
   - **NE Boss 区域**：45° Boss 木桥甲板（宽 `24 studs`，跨度 `r = 100..202 studs`）与 NE Boss 圆形擂台地板（中心 `(208, 0, -208) studs`，半径 `96 studs`）。
   - **Arm 0 规范玩家院子**：Zone A 基础草地/大理石广场（`fwd = 104..176 studs`）、Stage 2 露天三阶梯田（Tier 1 `+1.6 studs` / Tier 2 `+7.2 studs` / Tier 3 `+14.4 studs`，中轴 `40 studs` 红毯 100% 露天无遮挡）、Divider Band（`176..184 studs` 双色门槛）、Zone B 暖砂石前庭（`184..232 studs`）、过渡平台 Apron（`232..272 studs`）、Stage 3 浮空神兽岛盘与短虹桥（`Island_L1/R1/L2/R2`, `Bridge_1/2`）。
   - **W1 雪道底盘（V6.7 下坡瘦身版）**：宽颈区（`248..336 studs`，总宽 `136 studs`，与 `136st` Apron 无缝齐平）、肩部 `-5.102°` 连续下坡（`336..560 studs`，宽 `180 -> 220 studs`，总落差 `-20 studs`）、极光冰谷腹地（`560..784 studs`，瘦身 `300 studs` 宽，`y = -20`）、地标观景台（`784..912 studs`，齐平 `300 studs` 宽）及 **15 段 `NATIVE_W1_CLOUD_SEA_WALL` 连续空气墙**（含 45° 导流斜墙与 `z = -826` 封口墙）。
   - **V6.7 运行时 Attribute 自动注入**：`SceneReconstructor.luau` 为 `FragileWall`（`ThresholdStuds` `12/24`、`BonusGoldCandies=6`、`HitstopMs=80`）、`FlyHomeExpress`（`TargetForwardStuds=236`、`FlightDurationSec=2.5`）、`ReturnExpressLane` / `DownhillBoost`、`JingleBoostArch`、`AnimatedToyTrain`、`ClockTowerCandyRain`、`AnimatedFerrisWheel`、`W1_EGG_CHIMNEY_CANNON`、`W1_EGG_GIANT_DUCK` 及 `W1_Xmas` 根节点（`RollSpeedStart=32` / `RollSpeedMax=52` / `RollSpeedCap=78` / `BallCapStuds=40` / `ZonePetQuotas="8,8,8"`）自动写入运行期属性，并强制 `placementCFrame` 做三元数值类型校验。

---

## 5. 4 臂 90° `PivotTo()` 复制与 W1 赛道动态挂载架构

### 5.1 规范坐标系与 4 臂旋转矩阵
全图以中央喷泉圆心 `(0, 0, 0)` 为原点，**Arm 0（正北 `-Z`）** 作为唯一规范建模基准：

| 臂索引 | 方位 | 对应世界（默认/视觉） | 绕 Y 轴旋转角度 | `PivotTo` 基准变换 |
| :---: | :---: | :---: | :---: | :--- |
| **`Arm_0`** | 正北 (`-Z`) | W1 极地雪国 | **`0°`** | `CFrame.new(0, 0, 0) * CFrame.Angles(0, 0, 0)` |
| **`Arm_1`** | 正东 (`+X`) | W2 热带海岛 | **`-90°`**（`+270°`） | `CFrame.new(0, 0, 0) * CFrame.Angles(0, math.rad(-90), 0)` |
| **`Arm_2`** | 正南 (`+Z`) | W4 新春烟花 | **`180°`** | `CFrame.new(0, 0, 0) * CFrame.Angles(0, math.rad(180), 0)` |
| **`Arm_3`** | 正西 (`-X`) | W3 粉彩赛博 | **`+90°`** | `CFrame.new(0, 0, 0) * CFrame.Angles(0, math.rad(90), 0)` |

> **方向检验**：Arm 0 前向向量为 `(0, 0, -1)`（`-Z`）。
> - `CFrame.Angles(0, math.rad(-90), 0):VectorToWorldSpace(Vector3.new(0, 0, -1))` = **`(+1, 0, 0)`（正东 `+X`）**。
> - `CFrame.Angles(0, math.rad(180), 0):VectorToWorldSpace(Vector3.new(0, 0, -1))` = **`(0, 0, +1)`（正南 `+Z`）**。
> - `CFrame.Angles(0, math.rad(90), 0):VectorToWorldSpace(Vector3.new(0, 0, -1))` = **`(-1, 0, 0)`（正西 `-X`）**。

### 5.2 4 臂复刻与 W1 挂载流程
1. **构建规范模板**：`SceneReconstructor` 首先仅依据 `Arm_0` 局部/世界坐标构建 `YardTemplate`（`Yard_0` 内容）以及 `ServerStorage/TrackThemes/W1_Xmas`（`WorldPivot = CFrame.new(0, 0, 0)`）。
2. **4 臂旋转克隆**：
   - 将 `YardTemplate` 克隆 4 份至 `Workspace/UnifiedContinent/Arms/Arm_0..Arm_3/Yard_<i >`，每份均设 `WorldPivot = CFrame.new(0, 0, 0)`，随后调用 **`yardClone:PivotTo(ARM_CFRAMES[i])`** 瞬间对齐四向。
   - **禁止二次手动微调坐标**：`Arm_1..Arm_3` 的院子位置、出生点朝向与 7 座 Zone B 摊车由单一矩阵严密衍生，保证与 `worldToArmLocal` 数学空间 `100%` 重合。
3. **动态挂载 W1 赛道**：调用 `SceneReconstructor.MountTrackTheme(armIndex, "W1_Xmas")` 将 `ServerStorage/TrackThemes/W1_Xmas` 克隆至 `Arm_<i>/TrackMount_<i>` 并执行 **`trackClone:PivotTo(ARM_CFRAMES[armIndex])`**（单次挂载耗时 `< 4ms`）。默认将 `W1_Xmas` 挂载至 `Arm_0`，其余臂可按需挂载或作为占位边界。

---

## 6. 1:1 场景重构工作流（Studio 操作步骤）

### Step 1：运行自动化预检脚本
在终端执行布局校验脚本，确认所有引用、包围盒尺寸与 V6.6 空间红线 100% 通过：
```powershell
node d:\RobloxGameDev\assets\04_scene_layout\validate_layout.mjs
```
必须输出 `PASS` 且退出码为 `0` 后再进入 Studio。

### Step 2：准备 Studio 工程树与 JSON 源
1. 将 `assets/04_scene_layout/lobby_placements.json` 与 `assets/04_scene_layout/w1_xmas_placements.json` 的文本内容存入 `ServerStorage/SceneManifests/` 下的两个 `StringValue`（分别命名为 `lobby_placements` 与 `w1_xmas_placements`），或以 `ModuleScript` 形式返回字符串；`SceneReconstructor.luau` 亦支持直接传入已解码的 table 或读取 `StringValue.Value` 并调用 `HttpService:JSONDecode()`。
2. 将 `assets/04_scene_layout/SceneReconstructor.luau` 放入 `ServerScriptService/Tools/SceneReconstructor`（`ModuleScript`）。
3. （可选）在 `MaterialService` 配置 `ToyBoxStud2D`（`256x256` Stud 贴图 `MaterialVariant`）；若未创建，`SceneReconstructor` 会自动回退为纯净 `SmoothPlastic` 并在控制台给出提示。

### Step 3：Command Bar 一键白盒 / 实景重构
在 Roblox Studio Command Bar 中执行：
```lua
local Reconstructor = require(game.ServerScriptService.Tools.SceneReconstructor)
Reconstructor.RebuildAll({
    replicateFourArms = true,
    mountW1OnArm0 = true,
    applyLightingV66 = true,
    createMissingAssetPlaceholders = true,
})
```
执行后，`Workspace/UnifiedContinent` 将生成完整层级：
- `Lighting` / `Sky` / `Atmosphere` / `BloomEffect` / `ColorCorrectionEffect` 同步为 V6.6 明亮午后日光（`ClockTime = 14.5`, `Brightness = 2.85`, `Technology = Future`）。
- `Workspace.StreamingEnabled = true`、`StreamingMinRadius = 160`、`StreamingTargetRadius = 768`。
- `PhysicsService` 自动注册 5 个碰撞组（`Players`, `Snowballs`, `PetsAndCandies`, `StartArchVisual`, `CloudSeaWall`）及互不碰撞规则。
- `Workspace/UnifiedContinent/Hub`、`Arms/Arm_0..Arm_3`（含 `Yard_0..3`、`TrackMount_0`）、`CloudSea` 全部按 `studs` 1:1 落位，所有缺失的 `AssetKit` 条目自动以彩色 `PlaceholderBox` + `BillboardGui` 标出 `asset_id` 与尺寸。

### Step 4：Tripo/Meshy 资产逐步替换与最终验收
1. 按 P0 -> P1 -> P2 批次将 Tripo/Meshy `.glb/.fbx` 导入 Studio，放入 `ServerStorage/AssetKit/<asset_id>`。
2. 每次新增资产后重新运行 `Reconstructor.RebuildAll(...)`：脚本自动对新模型执行底面中心 Pivot 与 `size_studs` 归一化，并将对应 `PlaceholderBox` 替换为真 `MeshPart`/`Model`。
3. 开启 Play Solo（R15 角色 `WalkSpeed = 16`），逐项核验：
   - Spawn `(0, 0, -186)` 站立时前方 `62m (248 studs)` 通用星耀起跑门与 `68–84m (272–336 studs)` 前 3 秒糖宠跑道视野通透；
   - `|lat| < 20 studs` 红毯中心通道无任何触发圈误触；
   - Start Arch `CanCollide = false` 可无阻穿过；
   - NE Boss Bridge（45°）与 Arm 0 / Arm 1 院角保持 `>= 16 studs` 安全净距；
   - `Stats` 客户端内存稳态 `< 500 MB`。
