--!strict
-- Modern Toy-Box Native Modals (V6.7)
-- Pure native Roblox UI + ToyBoxStyleSheet + Janitor (zero external UI frameworks).
-- Hard invariants:
--   1. Light #FFFDF7 / #FFFFFF surfaces + colored ink strokes + vivid headers
--   2. >= 44x44px touch targets on all interactive controls
--   3. STRICTLY ZERO Emoji / tofu glyphs in any Luau UI string
--   4. PolicyVisualGate strict gating on Paid Random Wheel & odds

local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local PolicyVisualGate = require("./PolicyVisualGate")
local ToyBoxFormatters = require("./ToyBoxFormatters")
local ToyBoxStyleSheet = require("./ToyBoxStyleSheet")
local TOKENS = ToyBoxFormatters.TOKENS

local dynamicRequire: (any) -> any = require
local Packages = ReplicatedStorage:WaitForChild("Packages")
local ConfigFolder = ReplicatedStorage:WaitForChild("Config")
local SharedFolder = ReplicatedStorage:WaitForChild("Shared")

local Janitor = dynamicRequire(Packages:WaitForChild("Janitor"))
local NetContract = dynamicRequire(SharedFolder:WaitForChild("NetContract"))
local LiveOpsConfig = dynamicRequire(ConfigFolder:WaitForChild("LiveOpsConfig"))
local PetConfig = dynamicRequire(ConfigFolder:WaitForChild("PetConfig"))
local ShopConfig = dynamicRequire(ConfigFolder:WaitForChild("ShopConfig"))
local UpgradeConfig = dynamicRequire(ConfigFolder:WaitForChild("UpgradeConfig"))
local WorldConfig = dynamicRequire(ConfigFolder:WaitForChild("WorldConfig"))

type JanitorLike = {
	Add: <T>(self: JanitorLike, object: T, methodName: (boolean | string)?, index: any?) -> T,
	Cleanup: (self: JanitorLike) -> (),
	Destroy: (self: JanitorLike) -> (),
}

export type ModalId =
	"none"
	| "upgrades"
	| "pets"
	| "yard"
	| "worlds"
	| "wheel"
	| "shop"
	| "playtime"
	| "codes"
	| "quests"
	| "calendar"
	| "party"
	| "settings"

export type ModalHostCallbacks = {
	fireRemote: (channelName: string, payload: any) -> (),
	getSnapshot: () -> { [string]: any },
	showToast: (message: string, durationSec: number?) -> (),
	isMuted: () -> boolean,
	toggleMuted: () -> boolean,
}

type ModalTheme = {
	title: string,
	subtitle: string,
	headerColor: Color3,
	strokeColor: Color3,
}

local MODAL_THEMES: { [string]: ModalTheme } = {
	upgrades = {
		title = "雪球与体能升级",
		subtitle = "提升初始球径、膨胀倍率、移速与疾风冲刺",
		headerColor = TOKENS.GRAD_BLUE_BOT,
		strokeColor = TOKENS.INK_SKY,
	},
	pets = {
		title = "宠物背包与图鉴",
		subtitle = "一键出战最强、喂胖进化与 3 合 1 升星",
		headerColor = TOKENS.GRAD_ROSE_BOT,
		strokeColor = TOKENS.INK_ROSE,
	},
	yard = {
		title = "豪华庭院与许愿神树",
		subtitle = "Lv.1-10 庭院扩建、主题皮肤与神树 Lv.50",
		headerColor = TOKENS.GRAD_GREEN_BOT,
		strokeColor = TOKENS.INK_GREEN,
	},
	worlds = {
		title = "世界传送与无损转生",
		subtitle = "解锁 W1-W4 主题雪道 · 神树 Lv.25 开启转生",
		headerColor = TOKENS.GRAD_BLUE_BOT,
		strokeColor = TOKENS.INK_SKY,
	},
	wheel = {
		title = "幸运大转盘与增益药水",
		subtitle = "5 分钟免费抽奖 · 药水双倍增益叠加",
		headerColor = TOKENS.GRAD_PURPLE_BOT,
		strokeColor = TOKENS.INK_PURPLE,
	},
	shop = {
		title = "Toy-Box 商店与全服派对",
		subtitle = "49 R$ 启航包 · 5 大正交 Pass · 派对奇观",
		headerColor = TOKENS.GRAD_GOLD_BOT,
		strokeColor = TOKENS.INK_AMBER,
	},
	playtime = {
		title = "在线时长里程碑礼包",
		subtitle = "累计在线领金币、转盘券、药水与绝版神兽",
		headerColor = TOKENS.GRAD_ROSE_BOT,
		strokeColor = TOKENS.INK_ROSE,
	},
	codes = {
		title = "官方节日兑换码",
		subtitle = "输入或在公告中查看正式版福利礼包码",
		headerColor = TOKENS.GRAD_PURPLE_BOT,
		strokeColor = TOKENS.INK_PURPLE,
	},
	quests = {
		title = "成长里程碑与图鉴进度",
		subtitle = "收集 40 种图鉴萌宠 · 解锁高阶世界与浮空岛",
		headerColor = TOKENS.GRAD_GOLD_BOT,
		strokeColor = TOKENS.INK_AMBER,
	},
	calendar = {
		title = "12 日狂欢签到预览",
		subtitle = "每日登录累积体验券、药水与稀有宠物加成",
		headerColor = TOKENS.GRAD_ROSE_BOT,
		strokeColor = TOKENS.INK_ROSE,
	},
	party = {
		title = "全服派对与荣耀阶梯",
		subtitle = "全服暴雪黄金雨 · 极光派对 · 祈愿星奇观",
		headerColor = TOKENS.GRAD_GOLD_BOT,
		strokeColor = TOKENS.INK_AMBER,
	},
	settings = {
		title = "游戏设置与操作指南",
		subtitle = "音效开关 · 自动滚球 · 自动熔炼",
		headerColor = TOKENS.INK_SLATE,
		strokeColor = TOKENS.INK_SLATE,
	},
}

local ToyBoxModals = {}

local _janitor: JanitorLike = Janitor.new()
local _bodyJanitor: JanitorLike = Janitor.new()
local _callbacks: ModalHostCallbacks? = nil
local _parentGui: ScreenGui? = nil

local _backdrop: TextButton? = nil
local _dialog: Frame? = nil
local _headerBar: Frame? = nil
local _dialogStroke: UIStroke? = nil
local _titleLabel: TextLabel? = nil
local _subtitleLabel: TextLabel? = nil
local _coinsChipLabel: TextLabel? = nil
local _bodyScroll: ScrollingFrame? = nil
local _wheelCountdownLabel: TextLabel? = nil

local _activeModal: ModalId = "none"
local _focusId: string? = nil
local _renderPending = false

local function getSnap(): { [string]: any }
	if _callbacks ~= nil then
		return _callbacks.getSnapshot()
	end
	return {}
end

local function fireC2S(channelName: string, payload: any): ()
	if _callbacks ~= nil then
		_callbacks.fireRemote(channelName, payload)
	end
end

local function toast(msg: string, dur: number?): ()
	if _callbacks ~= nil then
		_callbacks.showToast(msg, dur)
	end
end

local function promptProduct(productKey: string, label: string): ()
	local def = ShopConfig.DEV_PRODUCTS[productKey]
	if def == nil then
		toast("未找到商品: " .. productKey, 2.0)
		return
	end
	if def.isPaidRandom and PolicyVisualGate.IsPaidRandomRestricted() then
		toast("当前地区策略已限制付费随机道具", 2.4)
		return
	end
	local lp = Players.LocalPlayer
	if lp == nil then
		return
	end
	local ok, err = pcall(function()
		MarketplaceService:PromptProductPurchase(lp, def.productId)
	end)
	if not ok then
		toast("商店提示: " .. label .. " (" .. tostring(err) .. ")", 2.5)
	end
end

local function promptGamePass(passId: string): ()
	local def = ShopConfig.PASSES[passId]
	if def == nil then
		return
	end
	local lp = Players.LocalPlayer
	if lp == nil then
		return
	end
	local ok, err = pcall(function()
		MarketplaceService:PromptGamePassPurchase(lp, def.gamePassId)
	end)
	if not ok then
		toast("Pass 购买提示: " .. def.name .. " (" .. tostring(err) .. ")", 2.5)
	end
end

local function listContains(list: any, target: string): boolean
	if typeof(list) ~= "table" then
		return false
	end
	for _, v in ipairs(list :: { any }) do
		if v == target then
			return true
		end
	end
	return false
end

local function addPadding(
	inst: Instance,
	top: number,
	right: number,
	bottom: number,
	left: number
): ()
	local pad = Instance.new("UIPadding")
	pad.PaddingTop = UDim.new(0, top)
	pad.PaddingRight = UDim.new(0, right)
	pad.PaddingBottom = UDim.new(0, bottom)
	pad.PaddingLeft = UDim.new(0, left)
	pad.Parent = inst
end

local function addCornerAndStroke(
	inst: Instance,
	radius: UDim,
	strokeColor: Color3,
	thickness: number
): UIStroke
	local corner = Instance.new("UICorner")
	corner.CornerRadius = radius
	corner.Parent = inst

	local stroke = Instance.new("UIStroke")
	stroke.Color = strokeColor
	stroke.Thickness = thickness
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = inst
	return stroke
end

local function makeLabel(
	parent: Instance,
	text: string,
	textSize: number,
	color: Color3,
	isDisplay: boolean?,
	order: number?
): TextLabel
	local lbl = Instance.new("TextLabel")
	lbl.BackgroundTransparency = 1
	lbl.FontFace = if isDisplay then TOKENS.FONT_DISPLAY else TOKENS.FONT_BODY
	lbl.TextSize = textSize
	lbl.TextColor3 = color
	lbl.Text = text
	lbl.TextXAlignment = Enum.TextXAlignment.Left
	lbl.TextWrapped = true
	lbl.AutomaticSize = Enum.AutomaticSize.Y
	lbl.Size = UDim2.fromScale(1, 0)
	if order ~= nil then
		lbl.LayoutOrder = order
	end
	lbl.Parent = parent
	return lbl
end

local function makeCard(
	parent: Instance,
	bgColor: Color3,
	strokeColor: Color3,
	order: number?
): Frame
	local card = Instance.new("Frame")
	card.BackgroundColor3 = bgColor
	card.BorderSizePixel = 0
	card.AutomaticSize = Enum.AutomaticSize.Y
	card.Size = UDim2.fromScale(1, 0)
	if order ~= nil then
		card.LayoutOrder = order
	end
	card.Parent = parent
	card:AddTag("ToyBoxCard")
	addCornerAndStroke(card, UDim.new(0, 14), strokeColor, 2)
	addPadding(card, 10, 12, 10, 12)

	local layout = Instance.new("UIListLayout")
	layout.FillDirection = Enum.FillDirection.Vertical
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Padding = UDim.new(0, 6)
	layout.Parent = card
	return card
end

local function makeTouchButton(
	parent: Instance,
	text: string,
	styleTag: "ToyBoxBtnGreen" | "ToyBoxBtnBlue" | "ToyBoxBtnGold" | "ToyBoxBtnRose",
	lipColor: Color3,
	widthScaleOrOffset: UDim,
	onClick: () -> (),
	order: number?
): (Frame, TextButton)
	local wrapper, btn =
		ToyBoxStyleSheet.CreateExtrudedButton("ActionBtn", styleTag, lipColor, text)
	wrapper.Size = UDim2.new(widthScaleOrOffset.Scale, widthScaleOrOffset.Offset, 0, 44)
	if order ~= nil then
		wrapper.LayoutOrder = order
	end
	btn.TextWrapped = true
	wrapper.Parent = parent
	_bodyJanitor:Add(btn.Activated:Connect(onClick), "Disconnect")
	return wrapper, btn
end

local function makeMutedButton(
	parent: Instance,
	text: string,
	widthScaleOrOffset: UDim,
	onClick: (() -> ())?,
	order: number?
): TextButton
	local btn = Instance.new("TextButton")
	btn.Size = UDim2.new(widthScaleOrOffset.Scale, widthScaleOrOffset.Offset, 0, 44)
	btn.BackgroundColor3 = Color3.fromHex("#E2E8F0")
	btn.BorderSizePixel = 0
	btn.FontFace = TOKENS.FONT_BODY
	btn.TextSize = 13
	btn.TextColor3 = TOKENS.INK_SLATE
	btn.Text = text
	btn.AutoButtonColor = false
	if order ~= nil then
		btn.LayoutOrder = order
	end
	btn.Parent = parent
	addCornerAndStroke(btn, TOKENS.RADIUS_BTN, TOKENS.LIP_NEUTRAL, 2)

	local constraint = Instance.new("UISizeConstraint")
	constraint.MinSize = Vector2.new(44, 44)
	constraint.Parent = btn

	if onClick ~= nil then
		_bodyJanitor:Add(btn.Activated:Connect(onClick), "Disconnect")
	end
	return btn
end

local function makeRowContainer(parent: Instance, order: number?, spacing: number?): Frame
	local row = Instance.new("Frame")
	row.BackgroundTransparency = 1
	row.AutomaticSize = Enum.AutomaticSize.Y
	row.Size = UDim2.fromScale(1, 0)
	if order ~= nil then
		row.LayoutOrder = order
	end
	row.Parent = parent

	local layout = Instance.new("UIListLayout")
	layout.FillDirection = Enum.FillDirection.Horizontal
	layout.VerticalAlignment = Enum.VerticalAlignment.Center
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Wraps = true
	layout.Padding = UDim.new(0, spacing or 8)
	layout.Parent = row
	return row
end

local function makeSectionGrid(
	parent: Instance,
	cellHeight: number,
	colsDesktop: number,
	order: number?
): Frame
	local gridFrame = Instance.new("Frame")
	gridFrame.BackgroundTransparency = 1
	gridFrame.AutomaticSize = Enum.AutomaticSize.Y
	gridFrame.Size = UDim2.fromScale(1, 0)
	if order ~= nil then
		gridFrame.LayoutOrder = order
	end
	gridFrame.Parent = parent

	local mode = ToyBoxStyleSheet.GetBreakpointMode()
	local cols = if mode == "narrow" then 1 else colsDesktop
	local widthScale = 1 / cols

	local grid = Instance.new("UIGridLayout")
	grid.SortOrder = Enum.SortOrder.LayoutOrder
	grid.CellPadding = UDim2.fromOffset(10, 10)
	grid.CellSize = UDim2.new(widthScale, if cols > 1 then -6 else 0, 0, cellHeight)
	grid.Parent = gridFrame
	return gridFrame
end

local function makeTagChip(
	parent: Instance,
	text: string,
	bgColor: Color3,
	inkColor: Color3,
	order: number?
): TextLabel
	local chip = Instance.new("TextLabel")
	chip.AutomaticSize = Enum.AutomaticSize.X
	chip.Size = UDim2.fromOffset(0, 22)
	chip.BackgroundColor3 = bgColor
	chip.BorderSizePixel = 0
	chip.FontFace = TOKENS.FONT_DISPLAY
	chip.TextSize = 11
	chip.TextColor3 = inkColor
	chip.Text = " " .. text .. " "
	if order ~= nil then
		chip.LayoutOrder = order
	end
	chip.Parent = parent
	addCornerAndStroke(chip, TOKENS.RADIUS_TAG, inkColor, 1.5)
	return chip
end

local function getUpgradeLevelFromSnapshot(snap: { [string]: any }, upgradeId: string): number
	local upgrades = snap.upgrades
	if typeof(upgrades) ~= "table" then
		return 1
	end
	if upgradeId == "initial_radius" then
		return math.max(1, math.floor(upgrades.initialRadiusLevel or 1))
	elseif upgradeId == "roll_growth" then
		return math.max(1, math.floor(upgrades.rollGrowthLevel or 1))
	elseif upgradeId == "move_speed" then
		return math.max(1, math.floor(upgrades.moveSpeedLevel or 1))
	elseif upgradeId == "stamina_boots" then
		return math.max(1, math.floor(upgrades.staminaBootsLevel or 1))
	end
	return 1
end

local function countDiscoveredInWorld(snap: { [string]: any }, worldId: string): number
	local discovered = snap.discoveredSpeciesIds
	if typeof(discovered) ~= "table" then
		return 0
	end
	local count = 0
	for _, spId in ipairs(discovered :: { any }) do
		if typeof(spId) == "string" then
			local sp = PetConfig.tryGetPetSpecies(spId)
			if sp ~= nil and sp.worldId == worldId and not sp.isSpecial then
				count += 1
			end
		end
	end
	return count
end

local function renderUpgradesModal(body: ScrollingFrame, snap: { [string]: any }): ()
	local coins = if typeof(snap.coins) == "number" then snap.coins else 0
	local grid = makeSectionGrid(body, 176, 2, 1)

	for idx, cfg in ipairs(UpgradeConfig.SNOWBALL_UPGRADE_LIST) do
		local curLvl = getUpgradeLevelFromSnapshot(snap, cfg.id)
		local isMax = curLvl >= cfg.maxLevel
		local curVal = UpgradeConfig.getUpgradeValue(cfg.id, curLvl)
		local nextVal = UpgradeConfig.getUpgradeValue(cfg.id, math.min(cfg.maxLevel, curLvl + 1))
		local cost = UpgradeConfig.getUpgradeCost(cfg.id, curLvl)
		local affordable = not isMax and coins >= cost

		local card = Instance.new("Frame")
		card.Name = "Upgrade_" .. cfg.id
		card.LayoutOrder = idx
		card.BackgroundColor3 = if affordable then TOKENS.SURFACE_ICE else TOKENS.SURFACE_CREAM
		card.BorderSizePixel = 0
		card.Parent = grid
		card:AddTag("ToyBoxCard")
		addCornerAndStroke(
			card,
			UDim.new(0, 14),
			if affordable then TOKENS.INK_GREEN else TOKENS.INK_SKY,
			2
		)
		addPadding(card, 10, 12, 10, 12)

		local cardLayout = Instance.new("UIListLayout")
		cardLayout.FillDirection = Enum.FillDirection.Vertical
		cardLayout.SortOrder = Enum.SortOrder.LayoutOrder
		cardLayout.Padding = UDim.new(0, 4)
		cardLayout.Parent = card

		local headRow = makeRowContainer(card, 1, 6)
		local titleLbl = makeLabel(headRow, cfg.name, 15, TOKENS.INK_SKY, true, 1)
		titleLbl.Size = UDim2.fromScale(0.65, 0)
		makeTagChip(
			headRow,
			string.format("Lv.%d/%d", curLvl, cfg.maxLevel),
			TOKENS.SURFACE_CARD,
			TOKENS.INK_AMBER,
			2
		)

		local descLbl = makeLabel(card, cfg.description, 12, TOKENS.INK_SLATE, false, 2)
		descLbl.Size = UDim2.new(1, 0, 0, 34)

		local effectStr = if isMax
			then string.format("当前效果: %.2f%s (已满级)", curVal, cfg.unitLabel)
			else string.format(
				"效果: %.2f%s -> %.2f%s",
				curVal,
				cfg.unitLabel,
				nextVal,
				cfg.unitLabel
			)
		makeLabel(card, effectStr, 13, TOKENS.INK_GREEN, false, 3)

		local btnRow = makeRowContainer(card, 4, 8)
		if isMax then
			makeMutedButton(btnRow, "已满级 MAX", UDim.new(1, 0), nil, 1)
		else
			local costText = ToyBoxFormatters.formatCompactNumber(cost)
			local btnText = if affordable
				then string.format("升级 ($%s)", costText)
				else string.format("金币不足 ($%s)", costText)
			local hasBulk = (cfg.maxLevel - curLvl) >= 2
			local singleWidth = if hasBulk then UDim.new(0.68, -4) else UDim.new(1, 0)
			if affordable then
				makeTouchButton(
					btnRow,
					btnText,
					"ToyBoxBtnGreen",
					TOKENS.LIP_GREEN,
					singleWidth,
					function()
						fireC2S(NetContract.C2S.RequestUpgrade, { upgradeId = cfg.id, count = 1 })
					end,
					1
				)
			else
				makeMutedButton(btnRow, btnText, singleWidth, function()
					fireC2S(NetContract.C2S.RequestUpgrade, { upgradeId = cfg.id, count = 1 })
				end, 1)
			end
			if hasBulk then
				makeTouchButton(
					btnRow,
					"+5",
					"ToyBoxBtnBlue",
					TOKENS.LIP_SKY,
					UDim.new(0.32, -4),
					function()
						fireC2S(NetContract.C2S.RequestUpgrade, { upgradeId = cfg.id, count = 5 })
					end,
					2
				)
			end
		end
	end
end

local function renderPetsModal(body: ScrollingFrame, snap: { [string]: any }): ()
	local pets: { any } = if typeof(snap.pets) == "table" then snap.pets else {}
	local ownedPasses = snap.ownedPasses
	local hasPassC = listContains(ownedPasses, "pass_c")
	local rebirthCount = if typeof(snap.rebirthCount) == "number" then snap.rebirthCount else 0
	local maxEquipSlots = UpgradeConfig.getMaxEquipSlots(rebirthCount, hasPassC)
	local autoMeltEnabled = snap.autoMeltEnabled == true
	local discoveredCount = if typeof(snap.discoveredSpeciesIds) == "table"
		then #(snap.discoveredSpeciesIds :: { any })
		else 0
	local coins = if typeof(snap.coins) == "number" then snap.coins else 0

	local equippedCount = 0
	local bucketUids: { [string]: { string } } = {}
	for _, pet in ipairs(pets) do
		if pet.isEquipped then
			equippedCount += 1
		end
		if (pet.star or 0) < 3 then
			local key = string.format(
				"%s__%s__%d",
				tostring(pet.speciesId),
				tostring(pet.mutation or "normal"),
				math.floor(pet.star or 0)
			)
			local arr = bucketUids[key]
			if arr == nil then
				arr = {}
				bucketUids[key] = arr
			end
			table.insert(arr, pet.uid)
		end
	end

	-- Top summary & bulk action bar
	local topCard = makeCard(body, TOKENS.SURFACE_ICE, TOKENS.INK_SKY, 1)
	local statsRow = makeRowContainer(topCard, 1, 8)
	makeTagChip(
		statsRow,
		string.format("出战: %d/%d", equippedCount, maxEquipSlots),
		TOKENS.SURFACE_GREEN,
		TOKENS.INK_GREEN,
		1
	)
	makeTagChip(
		statsRow,
		string.format("背包: %d/%d", #pets, UpgradeConfig.FEED_PET.maxInventoryCapacity),
		TOKENS.SURFACE_CARD,
		TOKENS.INK_SKY,
		2
	)
	makeTagChip(
		statsRow,
		string.format("图鉴: %d/%d", discoveredCount, PetConfig.CORE_CODEX_SPECIES_COUNT),
		TOKENS.SURFACE_AMBER,
		TOKENS.INK_AMBER,
		3
	)

	local ctrlRow = makeRowContainer(topCard, 2, 8)
	makeTouchButton(
		ctrlRow,
		"一键最强出战",
		"ToyBoxBtnGreen",
		TOKENS.LIP_GREEN,
		UDim.new(0.48, -4),
		function()
			fireC2S(NetContract.C2S.RequestEquipBestPets, {})
		end,
		1
	)
	makeTouchButton(
		ctrlRow,
		if autoMeltEnabled then "自动熔炼: 开启" else "自动熔炼: 关闭",
		if autoMeltEnabled then "ToyBoxBtnGold" else "ToyBoxBtnBlue",
		if autoMeltEnabled then TOKENS.LIP_AMBER else TOKENS.LIP_SKY,
		UDim.new(0.52, -4),
		function()
			fireC2S(NetContract.C2S.RequestToggleAutoMelt, { enabled = not autoMeltEnabled })
		end,
		2
	)

	if #pets == 0 then
		local emptyCard = makeCard(body, TOKENS.SURFACE_CREAM, TOKENS.INK_AMBER, 2)
		makeLabel(
			emptyCard,
			"背包暂无宠物，快滚进前方雪道粘住萌宠并炸球回收吧!",
			14,
			TOKENS.INK_AMBER,
			false,
			1
		)
		return
	end

	local sorted = table.clone(pets)
	table.sort(sorted, function(a: any, b: any)
		if (a.isEquipped == true) ~= (b.isEquipped == true) then
			return a.isEquipped == true
		end
		local pa = PetConfig.computePetCoinsPerSec(
			a.speciesId,
			a.mutation or "normal",
			a.star or 0,
			a.sizeTier or "S"
		)
		local pb = PetConfig.computePetCoinsPerSec(
			b.speciesId,
			b.mutation or "normal",
			b.star or 0,
			b.sizeTier or "S"
		)
		return pa > pb
	end)

	local listGrid = makeSectionGrid(body, 166, 2, 2)
	local renderLimit = math.min(#sorted, 60)

	for idx = 1, renderLimit do
		local pet = sorted[idx]
		local sp = PetConfig.getPetSpecies(pet.speciesId)
		local mutCfg = PetConfig.MUTATIONS[pet.mutation or "normal"] or PetConfig.MUTATIONS.normal
		local rarityStyle = ToyBoxFormatters.RARITY_STYLES[sp.rarity]
			or ToyBoxFormatters.RARITY_STYLES.common
		local starNum = math.floor(pet.star or 0)
		local sizeTier = tostring(pet.sizeTier or "S")
		local cps = PetConfig.computePetCoinsPerSec(
			pet.speciesId,
			pet.mutation or "normal",
			starNum,
			sizeTier :: any
		)
		local feedCost = UpgradeConfig.getFeedCostCoins({
			speciesId = pet.speciesId,
			sizeTier = sizeTier :: any,
		})
		local canFeedAfford = coins >= feedCost
		local key = string.format(
			"%s__%s__%d",
			tostring(pet.speciesId),
			tostring(pet.mutation or "normal"),
			starNum
		)
		local groupUids = bucketUids[key]
		local canMerge = starNum < 3 and groupUids ~= nil and #groupUids >= 3

		local card = Instance.new("Frame")
		card.Name = "Pet_" .. tostring(pet.uid)
		card.LayoutOrder = idx
		card.BackgroundColor3 = if pet.isEquipped
			then TOKENS.SURFACE_GREEN
			else TOKENS.SURFACE_CREAM
		card.BorderSizePixel = 0
		card.Parent = listGrid
		card:AddTag("ToyBoxCard")
		addCornerAndStroke(
			card,
			UDim.new(0, 14),
			if pet.isEquipped then TOKENS.INK_GREEN else rarityStyle.inkColor,
			if pet.isEquipped then 2.5 else 2
		)
		addPadding(card, 8, 10, 8, 10)

		local cLayout = Instance.new("UIListLayout")
		cLayout.FillDirection = Enum.FillDirection.Vertical
		cLayout.SortOrder = Enum.SortOrder.LayoutOrder
		cLayout.Padding = UDim.new(0, 4)
		cLayout.Parent = card

		local headRow = makeRowContainer(card, 1, 6)
		local nameLbl = makeLabel(headRow, sp.displayName, 14, TOKENS.INK_SLATE, true, 1)
		nameLbl.Size = UDim2.fromScale(0.62, 0)
		if pet.isEquipped then
			makeTagChip(headRow, "出战", TOKENS.GRAD_GREEN_TOP, TOKENS.INK_GREEN, 2)
		else
			makeTagChip(headRow, rarityStyle.label, rarityStyle.bgColor, rarityStyle.inkColor, 2)
		end

		local tagRow = makeRowContainer(card, 2, 5)
		makeTagChip(tagRow, mutCfg.label, TOKENS.SURFACE_ICE, TOKENS.INK_SKY, 1)
		makeTagChip(
			tagRow,
			string.format("%d* | %s", starNum, sizeTier),
			TOKENS.SURFACE_AMBER,
			TOKENS.INK_AMBER,
			2
		)
		makeTagChip(
			tagRow,
			"+" .. ToyBoxFormatters.formatCompactNumber(cps) .. "/s",
			TOKENS.SURFACE_GREEN,
			TOKENS.INK_GREEN,
			3
		)

		makeLabel(
			card,
			string.format("喂胖 EXP: %d", math.floor(pet.feedExp or 0)),
			11,
			TOKENS.INK_MUTED,
			false,
			3
		)

		local actRow = makeRowContainer(card, 4, 6)
		local wEquip = if canMerge then UDim.new(0.32, -4) else UDim.new(0.48, -4)
		local wFeed = if canMerge then UDim.new(0.38, -4) else UDim.new(0.52, -4)

		if pet.isEquipped then
			makeTouchButton(actRow, "卸下", "ToyBoxBtnRose", TOKENS.LIP_ROSE, wEquip, function()
				fireC2S(NetContract.C2S.RequestUnequipPet, { petUid = pet.uid })
			end, 1)
		else
			makeTouchButton(actRow, "出战", "ToyBoxBtnBlue", TOKENS.LIP_SKY, wEquip, function()
				fireC2S(NetContract.C2S.RequestEquipPet, { petUid = pet.uid })
			end, 1)
		end

		local feedTxt = "喂 $" .. ToyBoxFormatters.formatCompactNumber(feedCost)
		if canFeedAfford then
			makeTouchButton(actRow, feedTxt, "ToyBoxBtnGreen", TOKENS.LIP_GREEN, wFeed, function()
				fireC2S(NetContract.C2S.RequestFeedPet, { petUid = pet.uid, amount = 1 })
			end, 2)
		else
			makeMutedButton(actRow, feedTxt, wFeed, function()
				fireC2S(NetContract.C2S.RequestFeedPet, { petUid = pet.uid, amount = 1 })
			end, 2)
		end

		if canMerge and groupUids ~= nil then
			local mergeList = { groupUids[1], groupUids[2], groupUids[3] }
			makeTouchButton(
				actRow,
				"3合1",
				"ToyBoxBtnGold",
				TOKENS.LIP_AMBER,
				UDim.new(0.30, -4),
				function()
					fireC2S(NetContract.C2S.RequestMergePets, { petUids = mergeList })
				end,
				3
			)
		end
	end
end

local function renderYardModal(body: ScrollingFrame, snap: { [string]: any }): ()
	local yardLevel = math.clamp(math.floor(snap.yardShowcaseLevel or 1), 1, 10)
	local rebirthCount = math.floor(snap.rebirthCount or 0)
	local coins = if typeof(snap.coins) == "number" then snap.coins else 0
	local treeLevel =
		math.clamp(math.floor(snap.treeLevel or 1), 1, UpgradeConfig.TREE_UPGRADE.maxLevel)
	local activeSkin = tostring(snap.activeYardSkin or "default")
	local ownedSkins = snap.ownedYardSkins
	local unlockedSky = snap.unlockedSkyIslands

	local curDef = ShopConfig.YARD_LEVELS[yardLevel]
	local nextDef = ShopConfig.YARD_LEVELS[yardLevel + 1]

	-- Section 1: Yard Showcase Lv.1-10
	local yardCard = makeCard(body, TOKENS.SURFACE_ICE, TOKENS.INK_GREEN, 1)
	local yHead = makeRowContainer(yardCard, 1, 8)
	makeLabel(
		yHead,
		string.format("庭院展台 Lv.%d / 10 (%s)", yardLevel, curDef.name),
		15,
		TOKENS.INK_GREEN,
		true,
		1
	)
	local yTags = makeRowContainer(yardCard, 2, 6)
	makeTagChip(
		yTags,
		string.format("Stage %d", curDef.stage),
		TOKENS.SURFACE_CARD,
		TOKENS.INK_SKY,
		1
	)
	makeTagChip(
		yTags,
		string.format("常规展示位: %d", curDef.normalSlots),
		TOKENS.SURFACE_CARD,
		TOKENS.INK_GREEN,
		2
	)
	makeTagChip(
		yTags,
		string.format("泰坦祭坛: %d", curDef.titanSlots),
		TOKENS.SURFACE_AMBER,
		TOKENS.INK_AMBER,
		3
	)
	makeTagChip(
		yTags,
		string.format("被动加成: +%d%%", curDef.passiveBonusPct),
		TOKENS.SURFACE_GREEN,
		TOKENS.INK_GREEN,
		4
	)

	if nextDef ~= nil then
		local skyNote = if nextDef.unlocksSkyIsland ~= nil
			then (" | 解锁浮空岛 " .. tostring(nextDef.unlocksSkyIsland))
			else ""
		makeLabel(
			yardCard,
			string.format(
				"下一级 Lv.%d (%s · Stage %d): %d 常规位 + %d 泰坦位 (+%d%%)%s",
				nextDef.level,
				nextDef.name,
				nextDef.stage,
				nextDef.normalSlots,
				nextDef.titanSlots,
				nextDef.passiveBonusPct,
				skyNote
			),
			12,
			TOKENS.INK_SLATE,
			false,
			3
		)
		local reqOk = rebirthCount >= nextDef.requiredRebirths
		local costOk = coins >= nextDef.coinsCost
		local reqText = if nextDef.requiredRebirths > 0
			then string.format(
				"需转生 >= %d (当前 %d) | ",
				nextDef.requiredRebirths,
				rebirthCount
			)
			else ""
		local upBtnTxt = string.format(
			"%s升级 Lv.%d ($%s)",
			reqText,
			nextDef.level,
			ToyBoxFormatters.formatCompactNumber(nextDef.coinsCost)
		)
		if reqOk and costOk then
			makeTouchButton(
				yardCard,
				upBtnTxt,
				"ToyBoxBtnGreen",
				TOKENS.LIP_GREEN,
				UDim.new(1, 0),
				function()
					fireC2S(NetContract.C2S.RequestUpgradeYard, { targetLevel = nextDef.level })
				end,
				4
			)
		else
			makeMutedButton(yardCard, upBtnTxt, UDim.new(1, 0), function()
				fireC2S(NetContract.C2S.RequestUpgradeYard, { targetLevel = nextDef.level })
			end, 4)
		end
	else
		makeMutedButton(yardCard, "庭院已达最高等级 Lv.10!", UDim.new(1, 0), nil, 3)
	end

	-- Compact 1..10 Stage strip
	local stripRow = makeRowContainer(yardCard, 5, 4)
	for lvl = 1, 10 do
		local def = ShopConfig.YARD_LEVELS[lvl]
		local unlocked = lvl <= yardLevel
		makeTagChip(
			stripRow,
			string.format("L%d(S%d:%d槽)", lvl, def.stage, def.normalSlots),
			if unlocked then TOKENS.SURFACE_GREEN else TOKENS.SURFACE_CARD,
			if unlocked then TOKENS.INK_GREEN else TOKENS.INK_MUTED,
			lvl
		)
	end

	-- Sky Islands summary
	local skyCount = if typeof(unlockedSky) == "table" then #(unlockedSky :: { any }) else 0
	makeLabel(
		yardCard,
		string.format("云端浮空岛 (Stage 3): 已解锁 %d / 4 座 (L1, R1, L2, R2)", skyCount),
		12,
		TOKENS.INK_SKY,
		false,
		6
	)

	-- Section 2: Wish Tree Lv.1-50
	local treeCard = makeCard(body, TOKENS.SURFACE_CREAM, TOKENS.INK_AMBER, 2)
	local treeMult = UpgradeConfig.getTreeCoinsMultiplier(treeLevel)
	local treeHeight = UpgradeConfig.getTreeHeightMeters(treeLevel)
	local treeMax = treeLevel >= UpgradeConfig.TREE_UPGRADE.maxLevel
	local treeCost = UpgradeConfig.getTreeUpgradeCost(treeLevel)
	makeLabel(
		treeCard,
		string.format(
			"基地许愿神树 Lv.%d/%d | 倍率 %.1fx | 高度 %.1fm",
			treeLevel,
			UpgradeConfig.TREE_UPGRADE.maxLevel,
			treeMult,
			treeHeight
		),
		14,
		TOKENS.INK_AMBER,
		true,
		1
	)
	if treeMax then
		makeMutedButton(treeCard, "神树已满级 Lv.50", UDim.new(1, 0), nil, 2)
	else
		local treeTxt = "升级神树 ($" .. ToyBoxFormatters.formatCompactNumber(treeCost) .. ")"
		if coins >= treeCost then
			makeTouchButton(
				treeCard,
				treeTxt,
				"ToyBoxBtnGold",
				TOKENS.LIP_AMBER,
				UDim.new(1, 0),
				function()
					fireC2S(NetContract.C2S.RequestUpgradeTree, { count = 1 })
				end,
				2
			)
		else
			makeMutedButton(treeCard, treeTxt, UDim.new(1, 0), function()
				fireC2S(NetContract.C2S.RequestUpgradeTree, { count = 1 })
			end, 2)
		end
	end

	-- Section 3: Yard Biome Skins
	local skinHeaderCard = makeCard(body, TOKENS.SURFACE_CARD, TOKENS.INK_PURPLE, 3)
	makeLabel(
		skinHeaderCard,
		"庭院主题皮肤 (Stage 2+ 自动呈现)",
		14,
		TOKENS.INK_PURPLE,
		true,
		1
	)
	local skinGrid = makeSectionGrid(skinHeaderCard, 96, 2, 2)
	local skinOrder =
		{ "default", "arctic_xmas", "tropical_resort", "pastel_cyber", "festive_newyear" }

	for idx, skinId in ipairs(skinOrder) do
		local meta = ToyBoxFormatters.getYardSkinMeta(skinId)
		local isOwned = skinId == "default" or listContains(ownedSkins, skinId)
		local isActive = activeSkin == skinId

		local sCard = Instance.new("Frame")
		sCard.LayoutOrder = idx
		sCard.BackgroundColor3 = if isActive then TOKENS.SURFACE_GREEN else TOKENS.SURFACE_CREAM
		sCard.BorderSizePixel = 0
		sCard.Parent = skinGrid
		addCornerAndStroke(sCard, UDim.new(0, 12), meta.accentColor, 2)
		addPadding(sCard, 8, 10, 8, 10)

		local sLayout = Instance.new("UIListLayout")
		sLayout.FillDirection = Enum.FillDirection.Vertical
		sLayout.SortOrder = Enum.SortOrder.LayoutOrder
		sLayout.Padding = UDim.new(0, 6)
		sLayout.Parent = sCard

		makeLabel(sCard, meta.name, 13, meta.accentColor, true, 1)
		if isActive then
			makeMutedButton(sCard, "使用中", UDim.new(1, 0), nil, 2)
		elseif isOwned then
			makeTouchButton(
				sCard,
				"装备皮肤",
				"ToyBoxBtnBlue",
				TOKENS.LIP_SKY,
				UDim.new(1, 0),
				function()
					fireC2S(NetContract.C2S.RequestEquipYardSkin, { skinId = skinId })
				end,
				2
			)
		elseif meta.productKey ~= nil then
			local prod = ShopConfig.DEV_PRODUCTS[meta.productKey]
			local price = if prod ~= nil then prod.priceRobux else 99
			local keyCopy = meta.productKey
			makeTouchButton(
				sCard,
				string.format("解锁 (%d R$)", price),
				"ToyBoxBtnGold",
				TOKENS.LIP_AMBER,
				UDim.new(1, 0),
				function()
					promptProduct(keyCopy, meta.name)
				end,
				2
			)
		end
	end
end

local function renderWorldsModal(body: ScrollingFrame, snap: { [string]: any }): ()
	local currentWorld = tostring(snap.currentWorld or "w1")
	local unlockedWorlds = snap.unlockedWorlds
	local coins = if typeof(snap.coins) == "number" then snap.coins else 0
	local treeLevel = math.floor(snap.treeLevel or 1)
	local rebirthCount = math.floor(snap.rebirthCount or 0)

	local grid = makeSectionGrid(body, 168, 2, 1)
	for idx, worldId in ipairs(WorldConfig.PLAYABLE_WORLD_IDS) do
		local def = WorldConfig.WORLDS[worldId]
		local badgeMeta = ToyBoxFormatters.getWorldBadgeMeta(worldId)
		local isCurrent = currentWorld == worldId
		local isUnlocked = worldId == "w1" or listContains(unlockedWorlds, worldId)

		local card = Instance.new("Frame")
		card.Name = "World_" .. worldId
		card.LayoutOrder = idx
		card.BackgroundColor3 = if isCurrent then badgeMeta.bgColor else TOKENS.SURFACE_CREAM
		card.BorderSizePixel = 0
		card.Parent = grid
		card:AddTag("ToyBoxCard")
		addCornerAndStroke(card, UDim.new(0, 14), badgeMeta.borderColor, if isCurrent then 3 else 2)
		addPadding(card, 10, 12, 10, 12)

		local cLayout = Instance.new("UIListLayout")
		cLayout.FillDirection = Enum.FillDirection.Vertical
		cLayout.SortOrder = Enum.SortOrder.LayoutOrder
		cLayout.Padding = UDim.new(0, 4)
		cLayout.Parent = card

		local headRow = makeRowContainer(card, 1, 6)
		local titleLbl = makeLabel(headRow, def.name, 14, badgeMeta.inkColor, true, 1)
		titleLbl.Size = UDim2.fromScale(0.68, 0)
		makeTagChip(
			headRow,
			string.format("%dx 金币", def.economyTierMultiplier),
			TOKENS.SURFACE_CARD,
			badgeMeta.inkColor,
			2
		)

		makeLabel(
			card,
			string.format("%s | 入场球径 %.1fm", def.englishName, def.entryFloorDiameter),
			12,
			TOKENS.INK_SLATE,
			false,
			2
		)

		if isCurrent then
			makeLabel(card, "状态: 当前所在雪道", 12, TOKENS.INK_GREEN, false, 3)
			makeMutedButton(card, "已进入当前世界", UDim.new(1, 0), nil, 4)
		elseif isUnlocked then
			makeLabel(card, "状态: 已解锁 (瞬时切换赛道)", 12, TOKENS.INK_SKY, false, 3)
			makeTouchButton(
				card,
				"传送至此世界",
				"ToyBoxBtnBlue",
				TOKENS.LIP_SKY,
				UDim.new(1, 0),
				function()
					fireC2S(NetContract.C2S.RequestSwitchWorld, { worldId = worldId })
				end,
				4
			)
		else
			local prevId = def.unlockRequirement.previousWorldId
			local prevCount = if prevId ~= nil then countDiscoveredInWorld(snap, prevId) else 0
			local _baseCost, effectiveCost, discountActive =
				WorldConfig.getEffectiveUnlockCost(worldId, prevCount)
			local prevUnlocked = prevId == nil or listContains(unlockedWorlds, prevId)
			local discountNote = if discountActive then " (-30% 图鉴折扣!)" else ""
			makeLabel(
				card,
				string.format(
					"解锁条件: %s%s",
					if prevUnlocked
						then ("需 $" .. ToyBoxFormatters.formatCompactNumber(effectiveCost))
						else ("需先解锁 " .. string.upper(tostring(prevId))),
					discountNote
				),
				12,
				TOKENS.INK_AMBER,
				false,
				3
			)

			local btnTxt = "解锁 ($" .. ToyBoxFormatters.formatCompactNumber(effectiveCost) .. ")"
			if prevUnlocked and coins >= effectiveCost then
				makeTouchButton(
					card,
					btnTxt,
					"ToyBoxBtnGold",
					TOKENS.LIP_AMBER,
					UDim.new(1, 0),
					function()
						fireC2S(NetContract.C2S.RequestUnlockWorld, { worldId = worldId })
					end,
					4
				)
			else
				makeMutedButton(card, btnTxt, UDim.new(1, 0), function()
					fireC2S(NetContract.C2S.RequestUnlockWorld, { worldId = worldId })
				end, 4)
			end
		end
	end

	-- Lossless Rebirth Section
	local reqTree = UpgradeConfig.TREE_UPGRADE.rebirthRequiredTreeLevel
	local canRebirth = treeLevel >= reqTree
	local curMult = UpgradeConfig.getRebirthMultiplier(rebirthCount)
	local nextMult = UpgradeConfig.getRebirthMultiplier(rebirthCount + 1)
	local rebirthCard = makeCard(
		body,
		if canRebirth then TOKENS.SURFACE_GREEN else TOKENS.SURFACE_AMBER,
		if canRebirth then TOKENS.INK_GREEN else TOKENS.INK_AMBER,
		2
	)
	makeLabel(
		rebirthCard,
		string.format(
			"无损转生 (当前 %d 转 · %.1fx 全局金币倍率)",
			rebirthCount,
			curMult
		),
		15,
		if canRebirth then TOKENS.INK_GREEN else TOKENS.INK_AMBER,
		true,
		1
	)
	makeLabel(
		rebirthCard,
		string.format(
			"条件: 神树等级 >= %d (当前 Lv.%d)。转生保留所有金币、宠物、世界与庭院等级，永久 +100%% 金币倍率 (下次 %.1fx) 与 +1 宠物出战位!",
			reqTree,
			treeLevel,
			nextMult
		),
		12,
		TOKENS.INK_SLATE,
		false,
		2
	)
	if canRebirth then
		makeTouchButton(
			rebirthCard,
			"立即无损转生 (+1 出战位 & +100% 倍率)",
			"ToyBoxBtnGreen",
			TOKENS.LIP_GREEN,
			UDim.new(1, 0),
			function()
				fireC2S(NetContract.C2S.RequestRebirth, {})
			end,
			3
		)
	else
		makeMutedButton(
			rebirthCard,
			string.format(
				"神树达 Lv.%d 解锁转生 (还差 %d 级)",
				reqTree,
				math.max(0, reqTree - treeLevel)
			),
			UDim.new(1, 0),
			function()
				fireC2S(NetContract.C2S.RequestRebirth, {})
			end,
			3
		)
	end
end

local function updateWheelCountdownText(snap: { [string]: any }): ()
	if _wheelCountdownLabel == nil or _wheelCountdownLabel.Parent == nil then
		return
	end
	local freeNextAt = if typeof(snap.freeSpinNextAt) == "number" then snap.freeSpinNextAt else 0
	local rem = math.max(0, math.ceil(freeNextAt - os.time()))
	_wheelCountdownLabel.Text = if rem <= 0
		then "免费抽奖已就绪! (0 R$)"
		else ("免费抽奖冷却中: " .. ToyBoxFormatters.formatCountdown(rem))
end

local function renderWheelModal(body: ScrollingFrame, snap: { [string]: any }): ()
	local spinTickets = math.floor(snap.spinTickets or 0)
	local freeNextAt = if typeof(snap.freeSpinNextAt) == "number" then snap.freeSpinNextAt else 0
	local freeReady = os.time() >= freeNextAt
	local isRestricted = PolicyVisualGate.IsPaidRandomRestricted()

	-- Card 1: Free Spin (always compliant)
	local freeCard = makeCard(body, TOKENS.SURFACE_GREEN, TOKENS.INK_GREEN, 1)
	local cdLbl = makeLabel(freeCard, "", 14, TOKENS.INK_GREEN, true, 1)
	_wheelCountdownLabel = cdLbl
	updateWheelCountdownText(snap)
	makeLabel(
		freeCard,
		"每 5 分钟免费旋转一次幸运大转盘，必得金币、药水、券或极光小恐龙!",
		12,
		TOKENS.INK_SLATE,
		false,
		2
	)
	if freeReady then
		makeTouchButton(
			freeCard,
			"免费抽奖 x1 (0 R$)",
			"ToyBoxBtnGreen",
			TOKENS.LIP_GREEN,
			UDim.new(1, 0),
			function()
				fireC2S(NetContract.C2S.RequestFreeSpin, {})
			end,
			3
		)
	else
		makeMutedButton(freeCard, "免费抽奖冷却中...", UDim.new(1, 0), function()
			fireC2S(NetContract.C2S.RequestFreeSpin, {})
		end, 3)
	end

	-- Card 2A: Policy-Gated Paid / Ticket Wheel (Hidden when restricted)
	local paidCard = makeCard(body, TOKENS.SURFACE_PURPLE, TOKENS.INK_PURPLE, 2)
	makeLabel(
		paidCard,
		string.format("幸运转盘券抽奖 (当前持有: %d 张)", spinTickets),
		14,
		TOKENS.INK_PURPLE,
		true,
		1
	)
	local ticketRow = makeRowContainer(paidCard, 2, 8)
	makeTouchButton(
		ticketRow,
		"消耗 1 券抽奖",
		"ToyBoxBtnBlue",
		TOKENS.LIP_SKY,
		UDim.new(0.5, -4),
		function()
			fireC2S(NetContract.C2S.RequestPaidSpin, { rolls = 1 })
		end,
		1
	)
	makeTouchButton(
		ticketRow,
		"10 连抽保底",
		"ToyBoxBtnGold",
		TOKENS.LIP_AMBER,
		UDim.new(0.5, -4),
		function()
			fireC2S(NetContract.C2S.RequestPaidSpin, { rolls = 10 })
		end,
		2
	)
	local robuxRow = makeRowContainer(paidCard, 3, 8)
	makeTouchButton(
		robuxRow,
		"29 R$ 单抽",
		"ToyBoxBtnRose",
		TOKENS.LIP_ROSE,
		UDim.new(0.5, -4),
		function()
			promptProduct("dev_wheel_spin_1", "29 R$ 幸运大转盘单抽")
		end,
		1
	)
	makeTouchButton(
		robuxRow,
		"249 R$ 十连抽",
		"ToyBoxBtnGold",
		TOKENS.LIP_AMBER,
		UDim.new(0.5, -4),
		function()
			promptProduct("dev_wheel_spin_10", "249 R$ 幸运大转盘十连抽")
		end,
		2
	)
	PolicyVisualGate.RegisterPaidRandomGui(paidCard, false)

	-- Card 2B: Restricted Fallback Banner (Shown ONLY when restricted)
	local freeTicketsCard = makeCard(body, TOKENS.SURFACE_ICE, TOKENS.INK_SKY, 3)
	makeLabel(freeTicketsCard, "FREE TICKETS MODE", 14, TOKENS.INK_SKY, true, 1)
	makeLabel(
		freeTicketsCard,
		"当前地区策略下已切换为纯免费体验模式：可通过上方 5 分钟免费转盘、在线时长礼包及世界 Boss 掉落获取全部奖励!",
		12,
		TOKENS.INK_SLATE,
		false,
		2
	)
	PolicyVisualGate.RegisterPaidRandomGui(freeTicketsCard, true)

	-- Card 3: 8 Wheel Sectors Preview (odds hidden when restricted)
	local sectorsCard = makeCard(body, TOKENS.SURFACE_CREAM, TOKENS.INK_AMBER, 4)
	makeLabel(sectorsCard, "8 大转盘奖池内容", 14, TOKENS.INK_AMBER, true, 1)
	local sGrid = makeSectionGrid(sectorsCard, 66, 2, 2)
	for idx, sector in ipairs(LiveOpsConfig.WHEEL_SECTORS) do
		local sc = Instance.new("Frame")
		sc.LayoutOrder = idx
		sc.BackgroundColor3 = TOKENS.SURFACE_CARD
		sc.BorderSizePixel = 0
		sc.Parent = sGrid
		addCornerAndStroke(sc, UDim.new(0, 10), Color3.fromHex(sector.accentColor), 2)
		addPadding(sc, 6, 8, 6, 8)
		local l = Instance.new("UIListLayout")
		l.FillDirection = Enum.FillDirection.Vertical
		l.SortOrder = Enum.SortOrder.LayoutOrder
		l.Padding = UDim.new(0, 2)
		l.Parent = sc
		local headTxt = if isRestricted
			then sector.shortLabel
			else string.format("%s (%.0f%%)", sector.shortLabel, sector.weight * 100)
		makeLabel(sc, headTxt, 13, Color3.fromHex(sector.accentColor), true, 1)
		makeLabel(sc, sector.label, 11, TOKENS.INK_SLATE, false, 2)
	end

	-- Card 4: Potions Inventory & Active Timers
	local potionCard = makeCard(body, TOKENS.SURFACE_ICE, TOKENS.INK_SKY, 5)
	makeLabel(potionCard, "双倍增益药水库存", 14, TOKENS.INK_SKY, true, 1)
	local inv = if typeof(snap.potionInventory) == "table" then snap.potionInventory else {}
	local activeEnds = if typeof(snap.activePotionEndsAt) == "table"
		then snap.activePotionEndsAt
		else {}
	local now = os.time()
	for i, pCfg in ipairs(LiveOpsConfig.POTION_LIST) do
		local owned = math.floor(inv[pCfg.id] or 0)
		local rem = math.max(0, math.ceil((activeEnds[pCfg.id] or 0) - now))
		local statusTxt = if rem > 0
			then ("激活中 " .. ToyBoxFormatters.formatCountdown(rem))
			else ("库存: " .. tostring(owned))
		makeLabel(
			potionCard,
			string.format("%s | %s", pCfg.name, statusTxt),
			12,
			TOKENS.INK_SLATE,
			false,
			i + 1
		)
	end
end

local function renderShopModal(body: ScrollingFrame, snap: { [string]: any }): ()
	local starterBought = snap.starterPackPurchased == true
	local ownedPasses = snap.ownedPasses
	local starterDef = ShopConfig.DEV_PRODUCTS.starter_pack

	-- 1. 49 R$ Starter Pack
	local starterCard = makeCard(
		body,
		if starterBought then TOKENS.SURFACE_GREEN else TOKENS.SURFACE_AMBER,
		if starterBought then TOKENS.INK_GREEN else TOKENS.INK_ROSE,
		1
	)
	makeLabel(starterCard, starterDef.name, 15, TOKENS.INK_ROSE, true, 1)
	makeLabel(
		starterCard,
		"包含: 限定【黄金驯鹿】+ 2,500 金币 + 初始球径 +50% + 10 分钟随身光束券!",
		12,
		TOKENS.INK_SLATE,
		false,
		2
	)
	if starterBought then
		makeMutedButton(starterCard, "已解锁启航特惠包", UDim.new(1, 0), nil, 3)
	else
		makeTouchButton(
			starterCard,
			string.format("%d R$ 立即购买启航包", starterDef.priceRobux),
			"ToyBoxBtnRose",
			TOKENS.LIP_ROSE,
			UDim.new(1, 0),
			function()
				promptProduct("starter_pack", starterDef.name)
			end,
			3
		)
	end

	-- 2. 5 Orthogonal GamePasses
	local passContainer = makeCard(body, TOKENS.SURFACE_CREAM, TOKENS.INK_SKY, 2)
	makeLabel(
		passContainer,
		"5 大正交 VIP 通行证 (永久生效 · 零互噬)",
		14,
		TOKENS.INK_SKY,
		true,
		1
	)
	local passGrid = makeSectionGrid(passContainer, 146, 2, 2)
	local passIds = { "pass_a", "pass_b", "pass_c", "pass_d", "pass_e" }

	for idx, passId in ipairs(passIds) do
		local pDef = ShopConfig.PASSES[passId]
		local owned = listContains(ownedPasses, passId)
		local isFocused = _focusId == passId

		local pCard = Instance.new("Frame")
		pCard.LayoutOrder = idx
		pCard.BackgroundColor3 = if owned
			then TOKENS.SURFACE_GREEN
			elseif isFocused then TOKENS.SURFACE_AMBER
			else TOKENS.SURFACE_CARD
		pCard.BorderSizePixel = 0
		pCard.Parent = passGrid
		addCornerAndStroke(
			pCard,
			UDim.new(0, 12),
			Color3.fromHex(pDef.accentColor),
			if isFocused then 3 else 2
		)
		addPadding(pCard, 8, 10, 8, 10)

		local l = Instance.new("UIListLayout")
		l.FillDirection = Enum.FillDirection.Vertical
		l.SortOrder = Enum.SortOrder.LayoutOrder
		l.Padding = UDim.new(0, 4)
		l.Parent = pCard

		makeLabel(pCard, pDef.name, 13, Color3.fromHex(pDef.accentColor), true, 1)
		local desc = makeLabel(pCard, pDef.tagline, 11, TOKENS.INK_SLATE, false, 2)
		desc.Size = UDim2.new(1, 0, 0, 34)

		if owned then
			makeMutedButton(pCard, "已拥有 Pass " .. pDef.code, UDim.new(1, 0), nil, 3)
		else
			makeTouchButton(
				pCard,
				string.format("解锁 (%d R$)", pDef.priceRobux),
				"ToyBoxBtnGold",
				TOKENS.LIP_AMBER,
				UDim.new(1, 0),
				function()
					promptGamePass(passId)
				end,
				3
			)
		end
	end

	-- 3. Deterministic Server Party & Potions
	local partyCard = makeCard(body, TOKENS.SURFACE_PURPLE, TOKENS.INK_PURPLE, 3)
	makeLabel(
		partyCard,
		"全服共享派对与 2x 药水 (100% 确定性直购)",
		14,
		TOKENS.INK_PURPLE,
		true,
		1
	)
	local partyGrid = makeSectionGrid(partyCard, 96, 2, 2)
	local deterministicKeys = {
		"dev_gold_rain",
		"dev_aurora_party",
		"dev_wish_star",
		"dev_feast_meal",
		"dev_potion_coins_2x",
		"dev_potion_luck_2x",
		"dev_potion_growth_2x",
	}
	for idx, prodKey in ipairs(deterministicKeys) do
		local def = ShopConfig.DEV_PRODUCTS[prodKey]
		local dCard = Instance.new("Frame")
		dCard.LayoutOrder = idx
		dCard.BackgroundColor3 = TOKENS.SURFACE_CARD
		dCard.BorderSizePixel = 0
		dCard.Parent = partyGrid
		addCornerAndStroke(dCard, UDim.new(0, 12), TOKENS.INK_PURPLE, 2)
		addPadding(dCard, 8, 10, 8, 10)
		local dl = Instance.new("UIListLayout")
		dl.FillDirection = Enum.FillDirection.Vertical
		dl.SortOrder = Enum.SortOrder.LayoutOrder
		dl.Padding = UDim.new(0, 4)
		dl.Parent = dCard
		makeLabel(dCard, def.name, 12, TOKENS.INK_PURPLE, true, 1)
		makeTouchButton(
			dCard,
			string.format("%d R$", def.priceRobux),
			"ToyBoxBtnBlue",
			TOKENS.LIP_SKY,
			UDim.new(1, 0),
			function()
				promptProduct(prodKey, def.name)
			end,
			2
		)
	end
end

local function renderPlaytimeModal(body: ScrollingFrame): ()
	local grid = makeSectionGrid(body, 98, 2, 1)
	for idx, item in ipairs(LiveOpsConfig.PLAYTIME_REWARDS) do
		local card = Instance.new("Frame")
		card.LayoutOrder = idx
		card.BackgroundColor3 = TOKENS.SURFACE_CREAM
		card.BorderSizePixel = 0
		card.Parent = grid
		addCornerAndStroke(card, UDim.new(0, 12), TOKENS.INK_ROSE, 2)
		addPadding(card, 8, 10, 8, 10)
		local l = Instance.new("UIListLayout")
		l.FillDirection = Enum.FillDirection.Vertical
		l.SortOrder = Enum.SortOrder.LayoutOrder
		l.Padding = UDim.new(0, 4)
		l.Parent = card
		makeLabel(
			card,
			string.format("#%d · %s", item.order, item.label),
			13,
			TOKENS.INK_ROSE,
			true,
			1
		)
		makeLabel(card, item.rewardSummary, 11, TOKENS.INK_SLATE, false, 2)
	end
end

local function renderCodesModal(body: ScrollingFrame): ()
	local grid = makeSectionGrid(body, 96, 2, 1)
	for idx, item in ipairs(LiveOpsConfig.REDEEM_CODES) do
		local card = Instance.new("Frame")
		card.LayoutOrder = idx
		card.BackgroundColor3 = TOKENS.SURFACE_PURPLE
		card.BorderSizePixel = 0
		card.Parent = grid
		addCornerAndStroke(card, UDim.new(0, 12), TOKENS.INK_PURPLE, 2)
		addPadding(card, 8, 10, 8, 10)
		local l = Instance.new("UIListLayout")
		l.FillDirection = Enum.FillDirection.Vertical
		l.SortOrder = Enum.SortOrder.LayoutOrder
		l.Padding = UDim.new(0, 4)
		l.Parent = card
		makeLabel(card, item.code .. " - " .. item.label, 13, TOKENS.INK_PURPLE, true, 1)
		makeLabel(card, item.rewardSummary, 11, TOKENS.INK_SLATE, false, 2)
	end
end

local function renderMilestonesModal(body: ScrollingFrame, snap: { [string]: any }): ()
	local discovered = if typeof(snap.discoveredSpeciesIds) == "table"
		then #(snap.discoveredSpeciesIds :: { any })
		else 0
	local maxStar = if typeof(snap.maxStarSpeciesIds) == "table"
		then #(snap.maxStarSpeciesIds :: { any })
		else 0
	local unlocked = if typeof(snap.unlockedWorlds) == "table"
		then #(snap.unlockedWorlds :: { any })
		else 1
	local treeLevel = math.floor(snap.treeLevel or 1)
	local yardLevel = math.floor(snap.yardShowcaseLevel or 1)
	local rebirthCount = math.floor(snap.rebirthCount or 0)

	local c1 = makeCard(body, TOKENS.SURFACE_ICE, TOKENS.INK_SKY, 1)
	makeLabel(
		c1,
		string.format("图鉴收集: %d / 40 种 (3星满星品种: %d)", discovered, maxStar),
		14,
		TOKENS.INK_SKY,
		true,
		1
	)
	makeLabel(
		c1,
		"每满星 1 个品种永久 +5% 全局金币倍率!",
		12,
		TOKENS.INK_SLATE,
		false,
		2
	)

	local c2 = makeCard(body, TOKENS.SURFACE_GREEN, TOKENS.INK_GREEN, 2)
	makeLabel(
		c2,
		string.format(
			"世界探索: 已解锁 %d / 4 世界 | 庭院 Lv.%d / 10",
			unlocked,
			yardLevel
		),
		14,
		TOKENS.INK_GREEN,
		true,
		1
	)
	makeLabel(
		c2,
		string.format("许愿神树: Lv.%d / 50 | 转生次数: %d", treeLevel, rebirthCount),
		12,
		TOKENS.INK_SLATE,
		false,
		2
	)
end

local function renderSettingsModal(body: ScrollingFrame, snap: { [string]: any }): ()
	local muted = if _callbacks ~= nil then _callbacks.isMuted() else false
	local autoRoll = snap.autoRollEnabled == true
	local autoMelt = snap.autoMeltEnabled == true

	local card = makeCard(body, TOKENS.SURFACE_CREAM, TOKENS.INK_SLATE, 1)
	makeLabel(card, "快捷偏好开关", 14, TOKENS.INK_SLATE, true, 1)

	local row = makeRowContainer(card, 2, 8)
	makeTouchButton(
		row,
		if muted then "音效: 已静音 (点击恢复)" else "音效: 开启中 (点击静音)",
		if muted then "ToyBoxBtnRose" else "ToyBoxBtnBlue",
		if muted then TOKENS.LIP_ROSE else TOKENS.LIP_SKY,
		UDim.new(1, 0),
		function()
			if _callbacks ~= nil then
				_callbacks.toggleMuted()
				ToyBoxModals.Refresh(getSnap())
			end
		end,
		1
	)
	makeTouchButton(
		row,
		if autoRoll then "自动滚球: 开启" else "自动滚球: 关闭",
		if autoRoll then "ToyBoxBtnGreen" else "ToyBoxBtnBlue",
		if autoRoll then TOKENS.LIP_GREEN else TOKENS.LIP_SKY,
		UDim.new(0.5, -4),
		function()
			fireC2S(NetContract.C2S.RequestToggleAutoRoll, { enabled = not autoRoll })
		end,
		2
	)
	makeTouchButton(
		row,
		if autoMelt then "自动熔炼: 开启" else "自动熔炼: 关闭",
		if autoMelt then "ToyBoxBtnGold" else "ToyBoxBtnBlue",
		if autoMelt then TOKENS.LIP_AMBER else TOKENS.LIP_SKY,
		UDim.new(0.5, -4),
		function()
			fireC2S(NetContract.C2S.RequestToggleAutoMelt, { enabled = not autoMelt })
		end,
		3
	)

	local helpCard = makeCard(body, TOKENS.SURFACE_ICE, TOKENS.INK_SKY, 2)
	makeLabel(helpCard, "键位与玩法提示", 14, TOKENS.INK_SKY, true, 1)
	makeLabel(
		helpCard,
		"[Space] 疾风冲刺  |  [F] 切换自动滚球  |  [R] 回家炸球结算  |  [Esc] 关闭弹窗",
		12,
		TOKENS.INK_SLATE,
		false,
		2
	)
end

local function rebuildBody(): ()
	local body = _bodyScroll
	local dialog = _dialog
	if body == nil or dialog == nil then
		return
	end
	if _activeModal == "none" then
		return
	end

	_wheelCountdownLabel = nil
	_bodyJanitor:Cleanup()
	for _, child in ipairs(body:GetChildren()) do
		if not child:IsA("UIListLayout") and not child:IsA("UIPadding") then
			child:Destroy()
		end
	end

	local snap = getSnap()
	local theme = MODAL_THEMES[_activeModal] or MODAL_THEMES.upgrades
	if _headerBar ~= nil then
		_headerBar.BackgroundColor3 = theme.headerColor
	end
	if _dialogStroke ~= nil then
		_dialogStroke.Color = theme.strokeColor
	end
	if _titleLabel ~= nil then
		_titleLabel.Text = theme.title
	end
	if _subtitleLabel ~= nil then
		_subtitleLabel.Text = theme.subtitle
	end
	if _coinsChipLabel ~= nil then
		local coins = if typeof(snap.coins) == "number" then snap.coins else 0
		_coinsChipLabel.Text = "$ " .. ToyBoxFormatters.formatCompactNumber(coins)
	end

	if _activeModal == "upgrades" then
		renderUpgradesModal(body, snap)
	elseif _activeModal == "pets" then
		renderPetsModal(body, snap)
	elseif _activeModal == "yard" then
		renderYardModal(body, snap)
	elseif _activeModal == "worlds" then
		renderWorldsModal(body, snap)
	elseif _activeModal == "wheel" then
		renderWheelModal(body, snap)
	elseif _activeModal == "shop" or _activeModal == "party" then
		renderShopModal(body, snap)
	elseif _activeModal == "playtime" then
		renderPlaytimeModal(body)
	elseif _activeModal == "codes" then
		renderCodesModal(body)
	elseif _activeModal == "quests" or _activeModal == "calendar" then
		renderMilestonesModal(body, snap)
	elseif _activeModal == "settings" then
		renderSettingsModal(body, snap)
	end
end

local function updateDialogSize(): ()
	local dialog = _dialog
	if dialog == nil then
		return
	end
	local mode = ToyBoxStyleSheet.GetBreakpointMode()
	if mode == "narrow" then
		dialog.Size = UDim2.fromScale(0.96, 0.86)
	elseif mode == "compact" then
		dialog.Size = UDim2.fromScale(0.88, 0.86)
	else
		dialog.Size = UDim2.fromScale(0.72, 0.80)
	end
end

function ToyBoxModals.Mount(screenGui: ScreenGui, callbacks: ModalHostCallbacks): ()
	if _backdrop ~= nil then
		_callbacks = callbacks
		return
	end

	_callbacks = callbacks
	_parentGui = screenGui

	local backdrop = Instance.new("TextButton")
	backdrop.Name = "ToyBoxModalBackdrop"
	backdrop.Visible = false
	backdrop.Size = UDim2.fromScale(1, 1)
	backdrop.Position = UDim2.fromOffset(0, 0)
	backdrop.BackgroundColor3 = Color3.fromHex("#0F172A")
	backdrop.BackgroundTransparency = 0.45
	backdrop.BorderSizePixel = 0
	backdrop.Text = ""
	backdrop.AutoButtonColor = false
	backdrop.ZIndex = 40
	backdrop.Parent = screenGui
	_backdrop = backdrop
	_janitor:Add(backdrop, "Destroy")

	local dialog = Instance.new("Frame")
	dialog.Name = "ToyBoxModalDialog"
	dialog.AnchorPoint = Vector2.new(0.5, 0.5)
	dialog.Position = UDim2.fromScale(0.5, 0.5)
	dialog.Size = UDim2.fromScale(0.72, 0.80)
	dialog.BackgroundColor3 = TOKENS.SURFACE_CREAM
	dialog.BorderSizePixel = 0
	dialog.ClipsDescendants = true
	dialog.ZIndex = 41
	dialog.Parent = backdrop
	dialog:AddTag("ToyBoxCard")
	_dialog = dialog

	local maxConstraint = Instance.new("UISizeConstraint")
	maxConstraint.MaxSize = Vector2.new(760, 620)
	maxConstraint.MinSize = Vector2.new(300, 320)
	maxConstraint.Parent = dialog

	_dialogStroke = addCornerAndStroke(dialog, TOKENS.RADIUS_CARD, TOKENS.INK_SKY, 3)

	local header = Instance.new("Frame")
	header.Name = "ModalHeader"
	header.Size = UDim2.new(1, 0, 0, 66)
	header.Position = UDim2.fromOffset(0, 0)
	header.BackgroundColor3 = TOKENS.GRAD_BLUE_BOT
	header.BorderSizePixel = 0
	header.ZIndex = 42
	header.Parent = dialog
	_headerBar = header

	local topRim = Instance.new("Frame")
	topRim.Name = "TopRim"
	topRim.Size = UDim2.new(1, -16, 0, 2)
	topRim.Position = UDim2.fromOffset(8, 3)
	topRim.BackgroundColor3 = TOKENS.INK_WHITE
	topRim.BackgroundTransparency = 0.5
	topRim.BorderSizePixel = 0
	topRim.ZIndex = 43
	topRim.Parent = header

	local titleLbl = Instance.new("TextLabel")
	titleLbl.Name = "Title"
	titleLbl.Size = UDim2.new(1, -180, 0, 28)
	titleLbl.Position = UDim2.fromOffset(16, 8)
	titleLbl.BackgroundTransparency = 1
	titleLbl.FontFace = TOKENS.FONT_DISPLAY
	titleLbl.TextSize = 20
	titleLbl.TextColor3 = TOKENS.INK_WHITE
	titleLbl.TextXAlignment = Enum.TextXAlignment.Left
	titleLbl.TextTruncate = Enum.TextTruncate.AtEnd
	titleLbl.Text = ""
	titleLbl.ZIndex = 43
	titleLbl.Parent = header
	_titleLabel = titleLbl

	local subLbl = Instance.new("TextLabel")
	subLbl.Name = "Subtitle"
	subLbl.Size = UDim2.new(1, -180, 0, 20)
	subLbl.Position = UDim2.fromOffset(16, 38)
	subLbl.BackgroundTransparency = 1
	subLbl.FontFace = TOKENS.FONT_BODY
	subLbl.TextSize = 12
	subLbl.TextColor3 = TOKENS.SURFACE_CREAM
	subLbl.TextXAlignment = Enum.TextXAlignment.Left
	subLbl.TextTruncate = Enum.TextTruncate.AtEnd
	subLbl.Text = ""
	subLbl.ZIndex = 43
	subLbl.Parent = header
	_subtitleLabel = subLbl

	local coinsChip = Instance.new("TextLabel")
	coinsChip.Name = "ModalCoinsChip"
	coinsChip.AnchorPoint = Vector2.new(1, 0.5)
	coinsChip.Position = UDim2.new(1, -64, 0.5, 0)
	coinsChip.AutomaticSize = Enum.AutomaticSize.X
	coinsChip.Size = UDim2.fromOffset(0, 32)
	coinsChip.BackgroundColor3 = TOKENS.SURFACE_CREAM
	coinsChip.BorderSizePixel = 0
	coinsChip.FontFace = TOKENS.FONT_DISPLAY
	coinsChip.TextSize = 13
	coinsChip.TextColor3 = TOKENS.INK_AMBER
	coinsChip.Text = "$ 0"
	coinsChip.ZIndex = 43
	coinsChip.Parent = header
	addCornerAndStroke(coinsChip, TOKENS.RADIUS_PILL, TOKENS.INK_AMBER, 2)
	addPadding(coinsChip, 0, 10, 0, 10)
	_coinsChipLabel = coinsChip

	local closeBtn = Instance.new("TextButton")
	closeBtn.Name = "CloseBtn"
	closeBtn.AnchorPoint = Vector2.new(1, 0.5)
	closeBtn.Position = UDim2.new(1, -10, 0.5, 0)
	closeBtn.Size = UDim2.fromOffset(44, 44)
	closeBtn.BackgroundColor3 = TOKENS.GRAD_ROSE_BOT
	closeBtn.BorderSizePixel = 0
	closeBtn.FontFace = TOKENS.FONT_DISPLAY
	closeBtn.TextSize = 18
	closeBtn.TextColor3 = TOKENS.INK_WHITE
	closeBtn.Text = "X"
	closeBtn.AutoButtonColor = false
	closeBtn.ZIndex = 43
	closeBtn.Parent = header
	addCornerAndStroke(closeBtn, UDim.new(0, 12), TOKENS.INK_ROSE, 2)
	local closeSize = Instance.new("UISizeConstraint")
	closeSize.MinSize = Vector2.new(44, 44)
	closeSize.Parent = closeBtn

	local body = Instance.new("ScrollingFrame")
	body.Name = "ModalBody"
	body.Position = UDim2.fromOffset(0, 68)
	body.Size = UDim2.new(1, 0, 1, -70)
	body.BackgroundTransparency = 1
	body.BorderSizePixel = 0
	body.CanvasSize = UDim2.fromOffset(0, 0)
	body.AutomaticCanvasSize = Enum.AutomaticSize.Y
	body.ScrollBarThickness = 6
	body.ScrollBarImageColor3 = TOKENS.INK_SKY
	body.ScrollingDirection = Enum.ScrollingDirection.Y
	body.ZIndex = 42
	body.Parent = dialog
	addPadding(body, 12, 14, 16, 14)

	local bodyLayout = Instance.new("UIListLayout")
	bodyLayout.FillDirection = Enum.FillDirection.Vertical
	bodyLayout.SortOrder = Enum.SortOrder.LayoutOrder
	bodyLayout.Padding = UDim.new(0, 10)
	bodyLayout.Parent = body
	_bodyScroll = body

	-- Block clicks inside dialog from closing via backdrop
	local dialogBlocker = Instance.new("TextButton")
	dialogBlocker.Name = "DialogClickShield"
	dialogBlocker.Size = UDim2.fromScale(1, 1)
	dialogBlocker.BackgroundTransparency = 1
	dialogBlocker.Text = ""
	dialogBlocker.AutoButtonColor = false
	dialogBlocker.ZIndex = 41
	dialogBlocker.Parent = dialog

	_janitor:Add(
		backdrop.Activated:Connect(function()
			ToyBoxModals.Close()
		end),
		"Disconnect"
	)
	_janitor:Add(
		closeBtn.Activated:Connect(function()
			ToyBoxModals.Close()
		end),
		"Disconnect"
	)
	_janitor:Add(
		UserInputService.InputBegan:Connect(function(input: InputObject, processed: boolean)
			if
				not processed
				and input.KeyCode == Enum.KeyCode.Escape
				and _activeModal ~= "none"
			then
				ToyBoxModals.Close()
			end
		end),
		"Disconnect"
	)
	_janitor:Add(
		ToyBoxStyleSheet.OnBreakpointChanged(function(_mode)
			updateDialogSize()
			if _activeModal ~= "none" then
				rebuildBody()
			end
		end),
		true,
		"ModalBreakpointConn"
	)
	_janitor:Add(
		PolicyVisualGate.OnPolicyChanged(function(_restricted)
			if _activeModal == "wheel" or _activeModal == "shop" then
				rebuildBody()
			end
		end),
		true,
		"ModalPolicyConn"
	)

	updateDialogSize()
end

function ToyBoxModals.Open(modalId: ModalId, focusId: string?): ()
	if modalId == "none" then
		ToyBoxModals.Close()
		return
	end
	if _backdrop == nil then
		return
	end
	_activeModal = modalId
	_focusId = focusId
	_backdrop.Visible = true
	if _bodyScroll ~= nil then
		_bodyScroll.CanvasPosition = Vector2.zero
	end
	rebuildBody()
end

function ToyBoxModals.Close(): ()
	_activeModal = "none"
	_focusId = nil
	_wheelCountdownLabel = nil
	_bodyJanitor:Cleanup()
	if _backdrop ~= nil then
		_backdrop.Visible = false
	end
end

function ToyBoxModals.GetActiveModal(): ModalId
	return _activeModal
end

function ToyBoxModals.Refresh(_snap: { [string]: any }?): ()
	if _activeModal == "none" then
		return
	end
	if _renderPending then
		return
	end
	_renderPending = true
	task.defer(function()
		_renderPending = false
		if (_activeModal :: ModalId) ~= "none" then
			rebuildBody()
		end
	end)
end

function ToyBoxModals.TickCountdown(snap: { [string]: any }): ()
	if _activeModal == "wheel" then
		updateWheelCountdownText(snap)
	end
end

function ToyBoxModals.Destroy(): ()
	_bodyJanitor:Cleanup()
	_janitor:Cleanup()
	_backdrop = nil
	_dialog = nil
	_headerBar = nil
	_dialogStroke = nil
	_titleLabel = nil
	_subtitleLabel = nil
	_coinsChipLabel = nil
	_bodyScroll = nil
	_wheelCountdownLabel = nil
	_parentGui = nil
	_callbacks = nil
	_activeModal = "none"
	_focusId = nil
	_renderPending = false
end

return ToyBoxModals
