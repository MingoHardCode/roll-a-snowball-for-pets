--!strict
-- Lean Modern Toy-Box HUD Controller (V6.6)
-- Hard invariants:
--   1. <= 2 persistent top HUD rows keeping 65%+ center viewport unobstructed
--   2. SafeAreaCompatibility + CoreUISafeInsets to clear Roblox Topbar & mobile notches
--   3. >= 44x44px touch targets + 50ms throttled diff-only text/bar updates (Zero-GC hot loop)
--   4. Pure native Roblox UI + ToyBoxStyleSheet + Janitor (no external UI framework)

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local MobileDrawerController = require("./MobileDrawerController")
local PolicyVisualGate = require("./PolicyVisualGate")
local ToyBoxFormatters = require("./ToyBoxFormatters")
local ToyBoxModals = require("./ToyBoxModals")
local ToyBoxStyleSheet = require("./ToyBoxStyleSheet")
local TOKENS = ToyBoxFormatters.TOKENS

local dynamicRequire: (any) -> any = require
local Packages = ReplicatedStorage:WaitForChild("Packages")
local ConfigFolder = ReplicatedStorage:WaitForChild("Config")
local Janitor = dynamicRequire(Packages:WaitForChild("Janitor"))
local NetContract =
	dynamicRequire(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("NetContract"))
local PetConfig = dynamicRequire(ConfigFolder:WaitForChild("PetConfig"))
local ShopConfig = dynamicRequire(ConfigFolder:WaitForChild("ShopConfig"))
local UpgradeConfig = dynamicRequire(ConfigFolder:WaitForChild("UpgradeConfig"))

type JanitorLike = {
	Add: <T>(self: JanitorLike, object: T, methodName: (boolean | string)?, index: any?) -> T,
	Cleanup: (self: JanitorLike) -> (),
	Destroy: (self: JanitorLike) -> (),
}

export type HudSnapshot = {
	coins: number?,
	coinsPerSec: number?,
	globalMultiplier: number?,
	totalRobuxSpent: number?,
	robuxBalance: number?,
	currentWorld: string?,
	codexPercent: number?,
	snowballDiameterMeters: number?,
	stuckPetCount: number?,
	maxStickCapacity: number?,
	feverActive: boolean?,
	feverRemainingSec: number?,
	feverDurationSec: number?,
	locomotionMode: string?,
	bossActive: boolean?,
	bossHp: number?,
	bossMaxHp: number?,
	bossRemainingSec: number?,
	serverEventText: string?,
	nextGoalText: string?,
	notificationCount: number?,
}

local HudController = {}

HudController.Name = "HudController"

local UPDATE_INTERVAL_SEC = 0.05

local _initialized = false
local _started = false
local _janitor: JanitorLike = Janitor.new()

local _screenGui: ScreenGui? = nil
local _coinsValueLabel: TextLabel? = nil
local _coinsRateLabel: TextLabel? = nil
local _multChipLabel: TextLabel? = nil
local _worldDot: Frame? = nil
local _worldNameLabel: TextLabel? = nil
local _worldPctLabel: TextLabel? = nil
local _robuxValLabel: TextLabel? = nil
local _muteBtn: TextButton? = nil
local _settingsBtn: TextButton? = nil
local _drawerToggleBtn: TextButton? = nil
local _drawerToggleText: TextLabel? = nil
local _drawerBadge: TextLabel? = nil

local _ballBarFill: Frame? = nil
local _ballBarLabel: TextLabel? = nil
local _modeBadgeLabel: TextLabel? = nil
local _priorityBanner: Frame? = nil
local _priorityLabel: TextLabel? = nil
local _toastLabel: TextLabel? = nil
local _paidWheelBanner: GuiButton? = nil

local _isMuted = false
local _lastFlushClock = 0
local _lastCountdownClock = 0
local _dirty = true
local _toastExpireAt = 0

local _cachedTexts: { [TextLabel]: string } = {}
local _cachedFillRatio = -1

local function createDefaultFullSnapshot(): { [string]: any }
	return {
		coins = 0,
		totalCoinsEarned = 0,
		totalRobuxSpent = 0,
		currentWorld = "w1",
		unlockedWorlds = { "w1" },
		yardShowcaseLevel = 1,
		activeYardSkin = "default",
		ownedYardSkins = { "default" },
		unlockedSkyIslands = {},
		ownedPasses = {},
		starterPackPurchased = false,
		treeLevel = 1,
		rebirthCount = 0,
		upgrades = {
			initialRadiusLevel = 1,
			rollGrowthLevel = 1,
			moveSpeedLevel = 1,
			staminaBootsLevel = 1,
		},
		pets = {},
		discoveredSpeciesIds = {},
		maxStarSpeciesIds = {},
		autoRollEnabled = false,
		autoMeltEnabled = false,
		spinTickets = 0,
		freeSpinNextAt = 0,
		potionInventory = {},
		activePotionEndsAt = {},
	}
end

local _fullSnapshot: { [string]: any } = createDefaultFullSnapshot()

local _state: HudSnapshot = {
	coins = 0,
	coinsPerSec = 0,
	globalMultiplier = 1.0,
	totalRobuxSpent = 0,
	robuxBalance = 0,
	currentWorld = "w1",
	codexPercent = 0,
	snowballDiameterMeters = 1.2,
	stuckPetCount = 0,
	maxStickCapacity = 12,
	feverActive = false,
	feverRemainingSec = 0,
	feverDurationSec = 8,
	locomotionMode = "walking",
	bossActive = false,
	bossHp = 0,
	bossMaxHp = 50000,
	bossRemainingSec = 0,
	serverEventText = nil,
	nextGoalText = "滚入雪道粘萌宠!",
	notificationCount = 0,
}

local function setTextIfChanged(label: TextLabel?, nextText: string): ()
	if label == nil then
		return
	end
	if _cachedTexts[label] ~= nextText then
		_cachedTexts[label] = nextText
		label.Text = nextText
	end
end

local function makePillFrame(
	name: string,
	parent: Instance,
	strokeColor: Color3,
	order: number
): Frame
	local pill = Instance.new("Frame")
	pill.Name = name
	pill.LayoutOrder = order
	pill.AutomaticSize = Enum.AutomaticSize.X
	pill.Size = UDim2.fromOffset(0, 36)
	pill.BackgroundColor3 = TOKENS.SURFACE_CARD
	pill.BackgroundTransparency = 0.06
	pill.BorderSizePixel = 0
	pill.Parent = parent
	pill:AddTag("ToyBoxPill")

	local corner = Instance.new("UICorner")
	corner.CornerRadius = TOKENS.RADIUS_PILL
	corner.Parent = pill

	local stroke = Instance.new("UIStroke")
	stroke.Color = strokeColor
	stroke.Thickness = 2
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = pill

	local pad = Instance.new("UIPadding")
	pad.PaddingLeft = UDim.new(0, 10)
	pad.PaddingRight = UDim.new(0, 10)
	pad.Parent = pill

	local list = Instance.new("UIListLayout")
	list.FillDirection = Enum.FillDirection.Horizontal
	list.VerticalAlignment = Enum.VerticalAlignment.Center
	list.SortOrder = Enum.SortOrder.LayoutOrder
	list.Padding = UDim.new(0, 6)
	list.Parent = pill

	return pill
end

local function makeIconButton(
	name: string,
	parent: Instance,
	bgColor: Color3,
	strokeColor: Color3,
	text: string,
	textColor: Color3,
	order: number
): TextButton
	local btn = Instance.new("TextButton")
	btn.Name = name
	btn.LayoutOrder = order
	btn.Size = UDim2.fromOffset(44, 44)
	btn.BackgroundColor3 = bgColor
	btn.BorderSizePixel = 0
	btn.FontFace = TOKENS.FONT_DISPLAY
	btn.TextSize = 13
	btn.TextColor3 = textColor
	btn.Text = text
	btn.AutoButtonColor = false
	btn.Parent = parent
	btn:AddTag("ToyBoxBtn")

	local sizeConstraint = Instance.new("UISizeConstraint")
	sizeConstraint.MinSize = Vector2.new(44, 44)
	sizeConstraint.Parent = btn

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 12)
	corner.Parent = btn

	local stroke = Instance.new("UIStroke")
	stroke.Color = strokeColor
	stroke.Thickness = 2
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = btn

	return btn
end

local function makeActionClusterButton(
	name: string,
	parent: Instance,
	bgTop: Color3,
	bgBot: Color3,
	strokeColor: Color3,
	title: string,
	hotkeyText: string,
	order: number
): TextButton
	local btn = Instance.new("TextButton")
	btn.Name = name
	btn.LayoutOrder = order
	btn.Size = UDim2.fromOffset(68, 68)
	btn.BackgroundColor3 = bgBot
	btn.BorderSizePixel = 0
	btn.Text = ""
	btn.AutoButtonColor = false
	btn.ClipsDescendants = false
	btn.Parent = parent

	local sizeConstraint = Instance.new("UISizeConstraint")
	sizeConstraint.MinSize = Vector2.new(44, 44)
	sizeConstraint.Parent = btn

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 18)
	corner.Parent = btn

	local grad = Instance.new("UIGradient")
	grad.Rotation = 90
	grad.Color = ColorSequence.new(bgTop, bgBot)
	grad.Parent = btn

	local stroke = Instance.new("UIStroke")
	stroke.Color = strokeColor
	stroke.Thickness = 2.5
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = btn

	local titleLabel = Instance.new("TextLabel")
	titleLabel.Name = "ActionLabel"
	titleLabel.Size = UDim2.new(1, -6, 0, 22)
	titleLabel.Position = UDim2.fromScale(0.5, 0.5)
	titleLabel.AnchorPoint = Vector2.new(0.5, 0.5)
	titleLabel.BackgroundTransparency = 1
	titleLabel.FontFace = TOKENS.FONT_BODY
	titleLabel.TextSize = 13
	titleLabel.TextColor3 = TOKENS.INK_WHITE
	titleLabel.Text = title
	titleLabel.Parent = btn

	local hotkeyBadge = Instance.new("TextLabel")
	hotkeyBadge.Name = "HotkeyHint"
	hotkeyBadge.Size = UDim2.fromOffset(44, 18)
	hotkeyBadge.Position = UDim2.new(0.5, 0, 0, -20)
	hotkeyBadge.AnchorPoint = Vector2.new(0.5, 0)
	hotkeyBadge.BackgroundColor3 = TOKENS.SURFACE_CARD
	hotkeyBadge.BorderSizePixel = 0
	hotkeyBadge.FontFace = TOKENS.FONT_DISPLAY
	hotkeyBadge.TextSize = 10
	hotkeyBadge.TextColor3 = TOKENS.INK_SKY
	hotkeyBadge.Text = hotkeyText
	hotkeyBadge.Parent = btn

	local hkCorner = Instance.new("UICorner")
	hkCorner.CornerRadius = UDim.new(0, 6)
	hkCorner.Parent = hotkeyBadge

	local hkStroke = Instance.new("UIStroke")
	hkStroke.Color = TOKENS.INK_SKY
	hkStroke.Thickness = 1.5
	hkStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	hkStroke.Parent = hotkeyBadge

	MobileDrawerController.RegisterHotkeyHint(hotkeyBadge)
	return btn
end

local function refreshResponsiveRowVisibility(): ()
	local mode = ToyBoxStyleSheet.GetBreakpointMode()
	local isCompact = mode == "compact" or mode == "narrow"
	local isNarrow = mode == "narrow"

	if _drawerToggleBtn ~= nil then
		_drawerToggleBtn.Visible = true
	end
	if _settingsBtn ~= nil then
		_settingsBtn.Visible = not isCompact
	end
	if _drawerToggleText ~= nil then
		_drawerToggleText.Visible = not isNarrow
	end
	if _coinsRateLabel ~= nil then
		_coinsRateLabel.Visible = not isNarrow
	end
	if _multChipLabel ~= nil then
		_multChipLabel.Visible = not isNarrow
	end
	if _worldPctLabel ~= nil then
		_worldPctLabel.Visible = not isCompact
	end
end

local function buildHudTree(): ()
	local localPlayer = Players.LocalPlayer
	if localPlayer == nil then
		return
	end
	local playerGui = localPlayer:WaitForChild("PlayerGui")

	local screenGui = Instance.new("ScreenGui")
	screenGui.Name = "ToyBoxHudGui"
	screenGui.ResetOnSpawn = false
	screenGui.IgnoreGuiInset = false
	screenGui.ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets
	screenGui.SafeAreaCompatibility = Enum.SafeAreaCompatibility.FullscreenExtension
	screenGui.ClipToDeviceSafeArea = true
	screenGui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	screenGui.Parent = playerGui
	ToyBoxStyleSheet.ApplyStyleLink(screenGui)
	_screenGui = screenGui
	_janitor:Add(screenGui, "Destroy")

	-- Top 2-Row HUD container (<=2 rows strictly enforced)
	local topStack = Instance.new("Frame")
	topStack.Name = "HudTopStack"
	topStack.AnchorPoint = Vector2.new(0.5, 0)
	topStack.Position = UDim2.new(0.5, 0, 0, 4)
	topStack.Size = UDim2.new(1, -16, 0, 92)
	topStack.BackgroundTransparency = 1
	topStack.Parent = screenGui

	local stackLayout = Instance.new("UIListLayout")
	stackLayout.FillDirection = Enum.FillDirection.Vertical
	stackLayout.HorizontalAlignment = Enum.HorizontalAlignment.Center
	stackLayout.SortOrder = Enum.SortOrder.LayoutOrder
	stackLayout.Padding = UDim.new(0, 4)
	stackLayout.Parent = topStack

	-- ROW 1: Coins + World Radar + Robux + Audio/Settings/Menu Drawer
	local row1 = Instance.new("Frame")
	row1.Name = "HudRowPrimary"
	row1.LayoutOrder = 1
	row1.Size = UDim2.new(1, 0, 0, 44)
	row1.BackgroundTransparency = 1
	row1.Parent = topStack

	local row1Layout = Instance.new("UIListLayout")
	row1Layout.FillDirection = Enum.FillDirection.Horizontal
	row1Layout.HorizontalAlignment = Enum.HorizontalAlignment.Center
	row1Layout.VerticalAlignment = Enum.VerticalAlignment.Center
	row1Layout.SortOrder = Enum.SortOrder.LayoutOrder
	row1Layout.Padding = UDim.new(0, 6)
	row1Layout.Parent = row1

	-- Coins Pill
	local coinsPill = makePillFrame("CoinsPill", row1, TOKENS.INK_AMBER, 1)
	local coinBadge = Instance.new("TextLabel")
	coinBadge.Name = "CoinGlyph"
	coinBadge.LayoutOrder = 1
	coinBadge.Size = UDim2.fromOffset(22, 22)
	coinBadge.BackgroundColor3 = TOKENS.GRAD_GOLD_BOT
	coinBadge.BorderSizePixel = 0
	coinBadge.FontFace = TOKENS.FONT_DISPLAY
	coinBadge.TextSize = 13
	coinBadge.TextColor3 = TOKENS.INK_AMBER
	coinBadge.Text = "$"
	coinBadge.Parent = coinsPill
	local cbCorner = Instance.new("UICorner")
	cbCorner.CornerRadius = TOKENS.RADIUS_PILL
	cbCorner.Parent = coinBadge
	local cbStroke = Instance.new("UIStroke")
	cbStroke.Color = TOKENS.INK_AMBER
	cbStroke.Thickness = 1.8
	cbStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	cbStroke.Parent = coinBadge

	local coinsVal = Instance.new("TextLabel")
	coinsVal.Name = "CoinsValue"
	coinsVal.LayoutOrder = 2
	coinsVal.AutomaticSize = Enum.AutomaticSize.X
	coinsVal.Size = UDim2.fromOffset(0, 26)
	coinsVal.BackgroundTransparency = 1
	coinsVal.FontFace = TOKENS.FONT_DISPLAY
	coinsVal.TextSize = 15
	coinsVal.TextColor3 = TOKENS.INK_AMBER
	coinsVal.Text = "0"
	coinsVal.Parent = coinsPill
	coinsVal:AddTag("ToyBoxHudText")
	_coinsValueLabel = coinsVal

	local coinsRate = Instance.new("TextLabel")
	coinsRate.Name = "CoinsRate"
	coinsRate.LayoutOrder = 3
	coinsRate.AutomaticSize = Enum.AutomaticSize.X
	coinsRate.Size = UDim2.fromOffset(0, 22)
	coinsRate.BackgroundTransparency = 1
	coinsRate.FontFace = TOKENS.FONT_BODY
	coinsRate.TextSize = 12
	coinsRate.TextColor3 = TOKENS.INK_GREEN
	coinsRate.Text = "+0/s"
	coinsRate.Parent = coinsPill
	coinsRate:AddTag("ToyBoxHudSubText")
	_coinsRateLabel = coinsRate

	local multChip = Instance.new("TextLabel")
	multChip.Name = "MultChip"
	multChip.LayoutOrder = 4
	multChip.AutomaticSize = Enum.AutomaticSize.X
	multChip.Size = UDim2.fromOffset(0, 20)
	multChip.BackgroundColor3 = TOKENS.SURFACE_ICE
	multChip.BorderSizePixel = 0
	multChip.FontFace = TOKENS.FONT_DISPLAY
	multChip.TextSize = 11
	multChip.TextColor3 = TOKENS.INK_SKY
	multChip.Text = " 1.0x "
	multChip.Parent = coinsPill
	local mcCorner = Instance.new("UICorner")
	mcCorner.CornerRadius = TOKENS.RADIUS_PILL
	mcCorner.Parent = multChip
	_multChipLabel = multChip

	-- World Radar Pill
	local worldPill = makePillFrame("WorldPill", row1, TOKENS.INK_SKY, 2)
	local worldDot = Instance.new("Frame")
	worldDot.Name = "WorldDot"
	worldDot.LayoutOrder = 1
	worldDot.Size = UDim2.fromOffset(10, 10)
	worldDot.BackgroundColor3 = TOKENS.GRAD_BLUE_BOT
	worldDot.BorderSizePixel = 0
	worldDot.Parent = worldPill
	local wdCorner = Instance.new("UICorner")
	wdCorner.CornerRadius = TOKENS.RADIUS_PILL
	wdCorner.Parent = worldDot
	_worldDot = worldDot

	local worldName = Instance.new("TextLabel")
	worldName.Name = "WorldName"
	worldName.LayoutOrder = 2
	worldName.AutomaticSize = Enum.AutomaticSize.X
	worldName.Size = UDim2.fromOffset(0, 26)
	worldName.BackgroundTransparency = 1
	worldName.FontFace = TOKENS.FONT_BODY
	worldName.TextSize = 13
	worldName.TextColor3 = TOKENS.INK_SKY
	worldName.Text = "W1 极地雪国"
	worldName.Parent = worldPill
	worldName:AddTag("ToyBoxHudText")
	_worldNameLabel = worldName

	local worldPct = Instance.new("TextLabel")
	worldPct.Name = "WorldPct"
	worldPct.LayoutOrder = 3
	worldPct.AutomaticSize = Enum.AutomaticSize.X
	worldPct.Size = UDim2.fromOffset(0, 20)
	worldPct.BackgroundTransparency = 1
	worldPct.FontFace = TOKENS.FONT_DISPLAY
	worldPct.TextSize = 12
	worldPct.TextColor3 = TOKENS.INK_GREEN
	worldPct.Text = "0%"
	worldPct.Parent = worldPill
	_worldPctLabel = worldPct

	-- Robux / Spent Pill
	local robuxPill = makePillFrame("RobuxPill", row1, TOKENS.INK_GREEN, 3)
	local gemBadge = Instance.new("TextLabel")
	gemBadge.Name = "GemGlyph"
	gemBadge.LayoutOrder = 1
	gemBadge.Size = UDim2.fromOffset(20, 20)
	gemBadge.BackgroundColor3 = Color3.fromHex("#34D399")
	gemBadge.BorderSizePixel = 0
	gemBadge.FontFace = TOKENS.FONT_DISPLAY
	gemBadge.TextSize = 11
	gemBadge.TextColor3 = TOKENS.INK_GREEN
	gemBadge.Text = "R$"
	gemBadge.Parent = robuxPill
	local gbCorner = Instance.new("UICorner")
	gbCorner.CornerRadius = UDim.new(0, 6)
	gbCorner.Parent = gemBadge

	local robuxVal = Instance.new("TextLabel")
	robuxVal.Name = "RobuxValue"
	robuxVal.LayoutOrder = 2
	robuxVal.AutomaticSize = Enum.AutomaticSize.X
	robuxVal.Size = UDim2.fromOffset(0, 26)
	robuxVal.BackgroundTransparency = 1
	robuxVal.FontFace = TOKENS.FONT_DISPLAY
	robuxVal.TextSize = 13
	robuxVal.TextColor3 = TOKENS.INK_GREEN
	robuxVal.Text = "0 R$"
	robuxVal.Parent = robuxPill
	_robuxValLabel = robuxVal

	-- Audio Mute Button (>=44x44)
	local muteBtn = makeIconButton(
		"MuteBtn",
		row1,
		TOKENS.SURFACE_ICE,
		TOKENS.INK_SKY,
		"SFX",
		TOKENS.INK_SKY,
		4
	)
	_muteBtn = muteBtn
	_janitor:Add(
		muteBtn.Activated:Connect(function()
			_isMuted = not _isMuted
			muteBtn.Text = if _isMuted then "MUTE" else "SFX"
			muteBtn.BackgroundColor3 = if _isMuted then TOKENS.SURFACE_ROSE else TOKENS.SURFACE_ICE
			muteBtn.TextColor3 = if _isMuted then TOKENS.INK_ROSE else TOKENS.INK_SKY
			localPlayer:SetAttribute("AudioMuted", _isMuted)
		end),
		"Disconnect"
	)

	-- Desktop Settings Button (>=44x44)
	local settingsBtn = makeIconButton(
		"SettingsBtn",
		row1,
		TOKENS.SURFACE_CARD,
		TOKENS.INK_SLATE,
		"SET",
		TOKENS.INK_SLATE,
		5
	)
	_settingsBtn = settingsBtn
	_janitor:Add(
		settingsBtn.Activated:Connect(function()
			HudController.OpenModal("settings")
		end),
		"Disconnect"
	)

	-- Mobile Drawer Toggle Button (>=44x44)
	local drawerBtn = makeIconButton(
		"DrawerToggleBtn",
		row1,
		TOKENS.GRAD_GOLD_TOP,
		TOKENS.INK_AMBER,
		"",
		TOKENS.INK_AMBER,
		6
	)
	drawerBtn.AutomaticSize = Enum.AutomaticSize.X
	local dbLayout = Instance.new("UIListLayout")
	dbLayout.FillDirection = Enum.FillDirection.Horizontal
	dbLayout.VerticalAlignment = Enum.VerticalAlignment.Center
	dbLayout.HorizontalAlignment = Enum.HorizontalAlignment.Center
	dbLayout.Padding = UDim.new(0, 4)
	dbLayout.Parent = drawerBtn

	local dbPad = Instance.new("UIPadding")
	dbPad.PaddingLeft = UDim.new(0, 10)
	dbPad.PaddingRight = UDim.new(0, 10)
	dbPad.Parent = drawerBtn

	local dbIcon = Instance.new("TextLabel")
	dbIcon.Name = "GridIcon"
	dbIcon.Size = UDim2.fromOffset(18, 18)
	dbIcon.BackgroundTransparency = 1
	dbIcon.FontFace = TOKENS.FONT_DISPLAY
	dbIcon.TextSize = 13
	dbIcon.TextColor3 = TOKENS.INK_AMBER
	dbIcon.Text = "::"
	dbIcon.Parent = drawerBtn

	local dbLabel = Instance.new("TextLabel")
	dbLabel.Name = "DrawerLabel"
	dbLabel.AutomaticSize = Enum.AutomaticSize.X
	dbLabel.Size = UDim2.fromOffset(0, 22)
	dbLabel.BackgroundTransparency = 1
	dbLabel.FontFace = TOKENS.FONT_BODY
	dbLabel.TextSize = 12
	dbLabel.TextColor3 = TOKENS.INK_AMBER
	dbLabel.Text = "菜单"
	dbLabel.Parent = drawerBtn
	_drawerToggleText = dbLabel

	local dbBadge = Instance.new("TextLabel")
	dbBadge.Name = "DrawerBadge"
	dbBadge.Visible = false
	dbBadge.Size = UDim2.fromOffset(20, 18)
	dbBadge.BackgroundColor3 = TOKENS.GRAD_ROSE_BOT
	dbBadge.BorderSizePixel = 0
	dbBadge.FontFace = TOKENS.FONT_DISPLAY
	dbBadge.TextSize = 10
	dbBadge.TextColor3 = TOKENS.INK_WHITE
	dbBadge.Text = "0"
	dbBadge.Parent = drawerBtn
	local dbbCorner = Instance.new("UICorner")
	dbbCorner.CornerRadius = TOKENS.RADIUS_PILL
	dbbCorner.Parent = dbBadge
	_drawerBadge = dbBadge
	_drawerToggleBtn = drawerBtn

	_janitor:Add(
		drawerBtn.Activated:Connect(function()
			MobileDrawerController.ToggleDrawer()
		end),
		"Disconnect"
	)

	-- ROW 2: Snowball Progress Bar + Mode Badge + Singleton Priority Slot
	local row2 = Instance.new("Frame")
	row2.Name = "HudRowSecondary"
	row2.LayoutOrder = 2
	row2.Size = UDim2.new(1, 0, 0, 34)
	row2.BackgroundTransparency = 1
	row2.Parent = topStack

	local row2Layout = Instance.new("UIListLayout")
	row2Layout.FillDirection = Enum.FillDirection.Horizontal
	row2Layout.HorizontalAlignment = Enum.HorizontalAlignment.Center
	row2Layout.VerticalAlignment = Enum.VerticalAlignment.Center
	row2Layout.SortOrder = Enum.SortOrder.LayoutOrder
	row2Layout.Padding = UDim.new(0, 6)
	row2Layout.Parent = row2

	local ballBar = Instance.new("Frame")
	ballBar.Name = "SnowballBar"
	ballBar.LayoutOrder = 1
	ballBar.Size = UDim2.fromOffset(220, 28)
	ballBar.BackgroundColor3 = TOKENS.SURFACE_CARD
	ballBar.BorderSizePixel = 0
	ballBar.ClipsDescendants = true
	ballBar.Parent = row2
	local bbCorner = Instance.new("UICorner")
	bbCorner.CornerRadius = TOKENS.RADIUS_PILL
	bbCorner.Parent = ballBar
	local bbStroke = Instance.new("UIStroke")
	bbStroke.Color = TOKENS.INK_SKY
	bbStroke.Thickness = 2
	bbStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	bbStroke.Parent = ballBar

	local ballFill = Instance.new("Frame")
	ballFill.Name = "Fill"
	ballFill.Size = UDim2.fromScale(0, 1)
	ballFill.BackgroundColor3 = TOKENS.GRAD_BLUE_TOP
	ballFill.BorderSizePixel = 0
	ballFill.Parent = ballBar
	_ballBarFill = ballFill

	local ballLabel = Instance.new("TextLabel")
	ballLabel.Name = "BarLabel"
	ballLabel.Size = UDim2.fromScale(1, 1)
	ballLabel.BackgroundTransparency = 1
	ballLabel.FontFace = TOKENS.FONT_BODY
	ballLabel.TextSize = 12
	ballLabel.TextColor3 = TOKENS.INK_SKY
	ballLabel.Text = "雪球 1.2m · 0/12 只"
	ballLabel.ZIndex = 2
	ballLabel.Parent = ballBar
	_ballBarLabel = ballLabel

	local modeBadge = Instance.new("TextLabel")
	modeBadge.Name = "ModeBadge"
	modeBadge.LayoutOrder = 2
	modeBadge.AutomaticSize = Enum.AutomaticSize.None
	modeBadge.Size = UDim2.fromOffset(82, 28)
	modeBadge.BackgroundColor3 = TOKENS.SURFACE_GREEN
	modeBadge.BorderSizePixel = 0
	modeBadge.FontFace = TOKENS.FONT_BODY
	modeBadge.TextSize = 11
	modeBadge.TextColor3 = TOKENS.INK_GREEN
	modeBadge.Text = "步行广场"
	modeBadge.Parent = row2
	local mbCorner = Instance.new("UICorner")
	mbCorner.CornerRadius = TOKENS.RADIUS_PILL
	mbCorner.Parent = modeBadge
	local mbStroke = Instance.new("UIStroke")
	mbStroke.Color = TOKENS.INK_GREEN
	mbStroke.Thickness = 1.8
	mbStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	mbStroke.Parent = modeBadge
	_modeBadgeLabel = modeBadge

	-- Singleton Priority Banner (Boss / Server Event / Next Goal)
	local priorityBanner = Instance.new("Frame")
	priorityBanner.Name = "PriorityBanner"
	priorityBanner.LayoutOrder = 3
	priorityBanner.AutomaticSize = Enum.AutomaticSize.X
	priorityBanner.Size = UDim2.fromOffset(0, 28)
	priorityBanner.BackgroundColor3 = TOKENS.SURFACE_AMBER
	priorityBanner.BorderSizePixel = 0
	priorityBanner.Parent = row2
	local pbCorner = Instance.new("UICorner")
	pbCorner.CornerRadius = TOKENS.RADIUS_PILL
	pbCorner.Parent = priorityBanner
	local pbStroke = Instance.new("UIStroke")
	pbStroke.Color = TOKENS.INK_AMBER
	pbStroke.Thickness = 1.8
	pbStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	pbStroke.Parent = priorityBanner
	local pbPad = Instance.new("UIPadding")
	pbPad.PaddingLeft = UDim.new(0, 10)
	pbPad.PaddingRight = UDim.new(0, 10)
	pbPad.Parent = priorityBanner
	local priorityLabel = Instance.new("TextLabel")
	priorityLabel.Name = "PriorityText"
	priorityLabel.AutomaticSize = Enum.AutomaticSize.X
	priorityLabel.Size = UDim2.fromOffset(0, 28)
	priorityLabel.BackgroundTransparency = 1
	priorityLabel.FontFace = TOKENS.FONT_BODY
	priorityLabel.TextSize = 11
	priorityLabel.TextColor3 = TOKENS.INK_AMBER
	priorityLabel.Text = "滚入雪道粘萌宠!"
	priorityLabel.Parent = priorityBanner
	_priorityBanner = priorityBanner
	_priorityLabel = priorityLabel

	-- Policy-Gated 2D Paid Wheel Banner (hidden by default via PolicyVisualGate fail-safe)
	local paidWheelBanner = Instance.new("TextButton")
	paidWheelBanner.Name = "PaidWheelGateSlot"
	paidWheelBanner.Visible = false
	paidWheelBanner.AnchorPoint = Vector2.new(1, 0)
	paidWheelBanner.Position = UDim2.new(1, -12, 0, 104)
	paidWheelBanner.AutomaticSize = Enum.AutomaticSize.None
	paidWheelBanner.Size = UDim2.fromOffset(108, 44)
	paidWheelBanner.BackgroundColor3 = TOKENS.SURFACE_PURPLE
	paidWheelBanner.BorderSizePixel = 0
	paidWheelBanner.FontFace = TOKENS.FONT_DISPLAY
	paidWheelBanner.TextSize = 12
	paidWheelBanner.TextWrapped = false
	paidWheelBanner.TextColor3 = TOKENS.INK_PURPLE
	paidWheelBanner.Text = "转盘 29R$"
	paidWheelBanner.AutoButtonColor = false
	paidWheelBanner.Parent = screenGui
	local pwbSizeConstraint = Instance.new("UISizeConstraint")
	pwbSizeConstraint.MinSize = Vector2.new(44, 44)
	pwbSizeConstraint.Parent = paidWheelBanner
	local pwbCorner = Instance.new("UICorner")
	pwbCorner.CornerRadius = TOKENS.RADIUS_PILL
	pwbCorner.Parent = paidWheelBanner
	local pwbStroke = Instance.new("UIStroke")
	pwbStroke.Color = TOKENS.INK_PURPLE
	pwbStroke.Thickness = 2
	pwbStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	pwbStroke.Parent = paidWheelBanner
	_paidWheelBanner = paidWheelBanner
	PolicyVisualGate.RegisterPaidRandomGui(paidWheelBanner, false)
	_janitor:Add(
		paidWheelBanner.Activated:Connect(function()
			HudController.OpenModal("wheel")
		end),
		"Disconnect"
	)

	-- Lightweight Toast Banner (below TopStack)
	local toast = Instance.new("TextLabel")
	toast.Name = "ToyBoxToast"
	toast.Visible = false
	toast.AnchorPoint = Vector2.new(0.5, 0)
	toast.Position = UDim2.new(0.5, 0, 0, 96)
	toast.AutomaticSize = Enum.AutomaticSize.X
	toast.Size = UDim2.fromOffset(0, 30)
	toast.BackgroundColor3 = TOKENS.SURFACE_CREAM
	toast.BorderSizePixel = 0
	toast.FontFace = TOKENS.FONT_BODY
	toast.TextSize = 13
	toast.TextColor3 = TOKENS.INK_SKY
	toast.Text = ""
	toast.ZIndex = 30
	toast.Parent = screenGui
	local tCorner = Instance.new("UICorner")
	tCorner.CornerRadius = TOKENS.RADIUS_PILL
	tCorner.Parent = toast
	local tStroke = Instance.new("UIStroke")
	tStroke.Color = TOKENS.INK_SKY
	tStroke.Thickness = 2
	tStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	tStroke.Parent = toast
	local tPad = Instance.new("UIPadding")
	tPad.PaddingLeft = UDim.new(0, 14)
	tPad.PaddingRight = UDim.new(0, 14)
	tPad.Parent = toast
	_toastLabel = toast

	-- Bottom-Right Thumb Cluster (>=44x44px, Hotkey hints auto-hidden on touch)
	local actionCluster = Instance.new("Frame")
	actionCluster.Name = "ActionButtonsCluster"
	actionCluster.AnchorPoint = Vector2.new(1, 1)
	actionCluster.Position = UDim2.new(1, -12, 1, -12)
	actionCluster.Size = UDim2.fromOffset(224, 76)
	actionCluster.BackgroundTransparency = 1
	actionCluster.Parent = screenGui

	local acLayout = Instance.new("UIListLayout")
	acLayout.FillDirection = Enum.FillDirection.Horizontal
	acLayout.HorizontalAlignment = Enum.HorizontalAlignment.Right
	acLayout.VerticalAlignment = Enum.VerticalAlignment.Bottom
	acLayout.SortOrder = Enum.SortOrder.LayoutOrder
	acLayout.Padding = UDim.new(0, 8)
	acLayout.Parent = actionCluster

	local sprintBtn = makeActionClusterButton(
		"SprintBtn",
		actionCluster,
		TOKENS.GRAD_GOLD_TOP,
		TOKENS.GRAD_GOLD_BOT,
		TOKENS.INK_AMBER,
		"冲刺",
		"Space",
		1
	)
	local autoBtn = makeActionClusterButton(
		"AutoRollBtn",
		actionCluster,
		TOKENS.GRAD_BLUE_TOP,
		TOKENS.GRAD_BLUE_BOT,
		TOKENS.INK_SKY,
		"自动滚",
		"F",
		2
	)
	local popBtn = makeActionClusterButton(
		"RecallPopBtn",
		actionCluster,
		TOKENS.GRAD_GREEN_TOP,
		TOKENS.GRAD_GREEN_BOT,
		TOKENS.INK_GREEN,
		"回家炸",
		"R",
		3
	)

	_janitor:Add(
		sprintBtn.Activated:Connect(function()
			localPlayer:SetAttribute(
				"UiSprintTrigger",
				(localPlayer:GetAttribute("UiSprintTrigger") or 0) + 1
			)
		end),
		"Disconnect"
	)
	_janitor:Add(
		autoBtn.Activated:Connect(function()
			local nextEnabled = not (localPlayer:GetAttribute("UiAutoRollToggle") == true)
			localPlayer:SetAttribute("UiAutoRollToggle", nextEnabled)
			local remotes = ReplicatedStorage:FindFirstChild("Remotes")
			local toggleRemote = if remotes ~= nil
				then remotes:FindFirstChild(NetContract.C2S.RequestToggleAutoRoll)
				else nil
			if toggleRemote ~= nil and toggleRemote:IsA("RemoteEvent") then
				toggleRemote:FireServer({ enabled = nextEnabled })
			end
		end),
		"Disconnect"
	)
	_janitor:Add(
		popBtn.Activated:Connect(function()
			local remotes = ReplicatedStorage:FindFirstChild("Remotes")
			local cashoutRemote = if remotes ~= nil
				then remotes:FindFirstChild(NetContract.C2S.RequestCashoutPop)
				else nil
			if cashoutRemote ~= nil and cashoutRemote:IsA("RemoteEvent") then
				cashoutRemote:FireServer({})
			end
		end),
		"Disconnect"
	)

	-- Mount collapsible utility drawer & Toy-Box Modals into this safe-area ScreenGui
	MobileDrawerController.MountInto(screenGui)
	refreshResponsiveRowVisibility()
end

local function fireC2SRemote(channelName: string, payload: any): ()
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	local remote = if remotes ~= nil then remotes:FindFirstChild(channelName) else nil
	if remote ~= nil and remote:IsA("RemoteEvent") then
		remote:FireServer(payload)
	else
		HudController.ShowToast("正在连接服务器通道: " .. channelName, 1.8)
	end
end

local function mountModalsAndDock(screenGui: ScreenGui): ()
	ToyBoxModals.Mount(screenGui, {
		fireRemote = fireC2SRemote,
		getSnapshot = function()
			return _fullSnapshot
		end,
		showToast = HudController.ShowToast,
		isMuted = function()
			return _isMuted
		end,
		toggleMuted = function()
			_isMuted = not _isMuted
			if _muteBtn ~= nil then
				_muteBtn.Text = if _isMuted then "MUTE" else "SFX"
				_muteBtn.BackgroundColor3 = if _isMuted
					then TOKENS.SURFACE_ROSE
					else TOKENS.SURFACE_ICE
				_muteBtn.TextColor3 = if _isMuted then TOKENS.INK_ROSE else TOKENS.INK_SKY
			end
			local lp = Players.LocalPlayer
			if lp ~= nil then
				lp:SetAttribute("AudioMuted", _isMuted)
			end
			return _isMuted
		end,
	})
	_janitor:Add(
		MobileDrawerController.OnDockAction(function(dockId: string)
			HudController.OpenModal(dockId)
		end),
		true,
		"DockActionConn"
	)
end

local function flushHudDom(): ()
	local s = _state
	setTextIfChanged(_coinsValueLabel, ToyBoxFormatters.formatCompactNumber(s.coins or 0))
	setTextIfChanged(
		_coinsRateLabel,
		"+" .. ToyBoxFormatters.formatCompactNumber(s.coinsPerSec or 0) .. "/s"
	)
	setTextIfChanged(_multChipLabel, string.format(" %.1fx ", s.globalMultiplier or 1.0))

	local worldMeta = ToyBoxFormatters.getWorldBadgeMeta(s.currentWorld or "w1")
	setTextIfChanged(_worldNameLabel, worldMeta.shortLabel)
	setTextIfChanged(_worldPctLabel, string.format("%d%%", math.floor(s.codexPercent or 0)))
	if _worldDot ~= nil then
		_worldDot.BackgroundColor3 = worldMeta.borderColor
	end

	local robuxDisplay = s.robuxBalance or s.totalRobuxSpent or 0
	setTextIfChanged(_robuxValLabel, ToyBoxFormatters.formatCompactNumber(robuxDisplay) .. " R$")

	local notifCount = s.notificationCount or 0
	if _drawerBadge ~= nil then
		_drawerBadge.Visible = notifCount > 0
		if notifCount > 0 then
			setTextIfChanged(_drawerBadge, tostring(notifCount))
		end
	end

	-- Snowball progress bar
	local diameter = s.snowballDiameterMeters or 1.2
	local stuck = s.stuckPetCount or 0
	local cap = math.max(1, s.maxStickCapacity or 12)
	local ratio = math.clamp(stuck / cap, 0, 1)

	if s.feverActive then
		local dur = math.max(0.1, s.feverDurationSec or 8)
		local rem = math.max(0, s.feverRemainingSec or 0)
		ratio = math.clamp(rem / dur, 0, 1)
		if _ballBarFill ~= nil then
			_ballBarFill.BackgroundColor3 = TOKENS.GRAD_ROSE_BOT
		end
		setTextIfChanged(
			_ballBarLabel,
			string.format("STICKY FEVER! %.1fs (%d/%d)", rem, stuck, cap)
		)
	else
		if _ballBarFill ~= nil then
			_ballBarFill.BackgroundColor3 = if stuck >= cap
				then TOKENS.GRAD_GREEN_TOP
				else TOKENS.GRAD_BLUE_TOP
		end
		setTextIfChanged(
			_ballBarLabel,
			string.format("雪球 %.1fm · %d/%d 只", diameter, stuck, cap)
		)
	end

	if _ballBarFill ~= nil and math.abs(ratio - _cachedFillRatio) > 0.005 then
		_cachedFillRatio = ratio
		_ballBarFill.Size = UDim2.fromScale(ratio, 1)
	end

	local mode = s.locomotionMode or "walking"
	setTextIfChanged(_modeBadgeLabel, if mode == "rolling" then "雪道滚球" else "步行广场")

	-- Singleton priority slot: Server Event > Active Boss > Next Goal
	if s.serverEventText ~= nil and #s.serverEventText > 0 then
		setTextIfChanged(_priorityLabel, s.serverEventText)
		if _priorityBanner ~= nil then
			_priorityBanner.BackgroundColor3 = TOKENS.SURFACE_PURPLE
		end
	elseif s.bossActive then
		local hp = ToyBoxFormatters.formatCompactNumber(s.bossHp or 0)
		local maxHp = ToyBoxFormatters.formatCompactNumber(s.bossMaxHp or 50000)
		local timeStr = ToyBoxFormatters.formatMmSs(s.bossRemainingSec or 0)
		setTextIfChanged(_priorityLabel, string.format("冰龙王 %s/%s · %s", hp, maxHp, timeStr))
		if _priorityBanner ~= nil then
			_priorityBanner.BackgroundColor3 = TOKENS.SURFACE_ROSE
		end
	else
		setTextIfChanged(_priorityLabel, s.nextGoalText or "滚入雪道粘萌宠!")
		if _priorityBanner ~= nil then
			_priorityBanner.BackgroundColor3 = TOKENS.SURFACE_AMBER
		end
	end

	if _toastLabel ~= nil and _toastLabel.Visible and os.clock() >= _toastExpireAt then
		_toastLabel.Visible = false
	end
end

function HudController.ShowToast(message: string, durationSec: number?): ()
	if _toastLabel == nil then
		return
	end
	setTextIfChanged(_toastLabel, message)
	_toastLabel.Visible = true
	_toastExpireAt = os.clock() + (durationSec or 2.8)
end

local function computeDerivedEconomy(snap: { [string]: any }): (number, number)
	local now = os.time()
	local treeLevel = math.max(1, math.floor(snap.treeLevel or 1))
	local rebirthCount = math.max(0, math.floor(snap.rebirthCount or 0))
	local maxStarCount = if typeof(snap.maxStarSpeciesIds) == "table"
		then #(snap.maxStarSpeciesIds :: { any })
		else 0
	local yardLevel = math.clamp(math.floor(snap.yardShowcaseLevel or 1), 1, 10)
	local yardDef = ShopConfig.YARD_LEVELS[yardLevel]
	local yardMult = 1 + (if yardDef ~= nil then yardDef.passiveBonusPct / 100 else 0)

	local hasPassC = false
	if typeof(snap.ownedPasses) == "table" then
		for _, id in ipairs(snap.ownedPasses :: { any }) do
			if id == "pass_c" then
				hasPassC = true
				break
			end
		end
	end
	local passCMult = if hasPassC then 2.0 else 1.0

	local events = snap.activeServerEvents
	local auroraMult = if typeof(events) == "table" and ((events.aurora_party or 0) > now)
		then 2.0
		else 1.0

	local prestige = ShopConfig.getPrestigeTierForSpent(snap.totalRobuxSpent or 0)
	local prestigeMult = (1 + prestige.globalCoinsBonus) * (1 + prestige.petRateBonus)

	local activePotions = snap.activePotionEndsAt
	local potionCoinsMult = if typeof(activePotions) == "table"
			and ((activePotions.coins_2x or 0) > now)
		then 2.0
		else 1.0

	local globalMult = UpgradeConfig.getTreeCoinsMultiplier(treeLevel)
		* UpgradeConfig.getRebirthMultiplier(rebirthCount)
		* (1 + maxStarCount * PetConfig.MAX_STAR_SPECIES_GLOBAL_BONUS)
		* yardMult
		* passCMult
		* auroraMult
		* prestigeMult
		* potionCoinsMult

	local baseCps = 0
	if typeof(snap.pets) == "table" then
		for _, pet in ipairs(snap.pets :: { any }) do
			if typeof(pet) == "table" and pet.isEquipped then
				baseCps += PetConfig.computePetCoinsPerSec(
					pet.speciesId,
					pet.mutation or "normal",
					pet.star or 0,
					pet.sizeTier or "S"
				)
			end
		end
	end

	return math.floor(globalMult * 100 + 0.5) / 100,
		math.floor(baseCps * globalMult * 100 + 0.5) / 100
end

function HudController.ApplyStateSnapshot(payload: any): ()
	if typeof(payload) ~= "table" then
		return
	end
	for k, v in pairs(payload :: { [string]: any }) do
		_fullSnapshot[k] = v
	end

	local derivedMult, derivedCps = computeDerivedEconomy(_fullSnapshot)
	if typeof(payload.coins) == "number" then
		_state.coins = payload.coins
	end
	if typeof(payload.coinsPerSec) == "number" then
		_state.coinsPerSec = payload.coinsPerSec
	else
		_state.coinsPerSec = derivedCps
	end
	if typeof(payload.globalMultiplier) == "number" then
		_state.globalMultiplier = payload.globalMultiplier
	else
		_state.globalMultiplier = derivedMult
	end
	if typeof(payload.totalRobuxSpent) == "number" then
		_state.totalRobuxSpent = payload.totalRobuxSpent
	end
	if typeof(payload.currentWorld) == "string" then
		_state.currentWorld = payload.currentWorld
		local lp = Players.LocalPlayer
		if lp ~= nil then
			lp:SetAttribute("CurrentWorld", payload.currentWorld)
		end
	end
	if typeof(payload.codexPercent) == "number" then
		_state.codexPercent = payload.codexPercent
	elseif typeof(payload.discoveredSpeciesIds) == "table" then
		_state.codexPercent =
			math.clamp((#(payload.discoveredSpeciesIds :: { any }) / 40) * 100, 0, 100)
	end
	if typeof(payload.snowball) == "table" then
		local sb = payload.snowball
		if typeof(sb.diameterStuds) == "number" then
			_state.snowballDiameterMeters = sb.diameterStuds / 4
			local lp = Players.LocalPlayer
			if lp ~= nil then
				lp:SetAttribute("SnowballDiameterStuds", sb.diameterStuds)
			end
		end
		if typeof(sb.attachedCount) == "number" then
			_state.stuckPetCount = sb.attachedCount
		end
		if typeof(sb.feverRemainingSec) == "number" then
			_state.feverRemainingSec = sb.feverRemainingSec
			_state.feverActive = sb.feverRemainingSec > 0
		end
	end
	if typeof(payload.snowballDiameterMeters) == "number" then
		_state.snowballDiameterMeters = payload.snowballDiameterMeters
	end
	if typeof(payload.stuckPetCount) == "number" then
		_state.stuckPetCount = payload.stuckPetCount
	end
	if typeof(payload.maxStickCapacity) == "number" then
		_state.maxStickCapacity = payload.maxStickCapacity
	end
	if typeof(payload.locomotionMode) == "string" then
		_state.locomotionMode = payload.locomotionMode
	end
	if typeof(payload.autoRollEnabled) == "boolean" then
		local lp = Players.LocalPlayer
		if lp ~= nil then
			lp:SetAttribute("UiAutoRollToggle", payload.autoRollEnabled)
		end
	end
	if typeof(payload.policy) == "table" then
		PolicyVisualGate.ApplyServerSnapshot(payload.policy)
	end
	_dirty = true
	ToyBoxModals.Refresh(_fullSnapshot)
end

function HudController.ApplyPetsUpdate(payload: any): ()
	if typeof(payload) ~= "table" then
		return
	end
	if typeof(payload.pets) == "table" then
		_fullSnapshot.pets = payload.pets
		_fullSnapshot.petCount = #(payload.pets :: { any })
	end
	if typeof(payload.discoveredSpeciesIds) == "table" then
		_fullSnapshot.discoveredSpeciesIds = payload.discoveredSpeciesIds
		_state.codexPercent =
			math.clamp((#(payload.discoveredSpeciesIds :: { any }) / 40) * 100, 0, 100)
	end
	if typeof(payload.maxStarSpeciesIds) == "table" then
		_fullSnapshot.maxStarSpeciesIds = payload.maxStarSpeciesIds
	end
	local derivedMult, derivedCps = computeDerivedEconomy(_fullSnapshot)
	_state.globalMultiplier = derivedMult
	_state.coinsPerSec = derivedCps
	_dirty = true
	ToyBoxModals.Refresh(_fullSnapshot)
end

function HudController.OpenModal(modalId: string, focusId: string?): ()
	ToyBoxModals.Open(modalId :: ToyBoxModals.ModalId, focusId)
end

function HudController.CloseModal(): ()
	ToyBoxModals.Close()
end

function HudController.GetActiveModal(): string
	return ToyBoxModals.GetActiveModal()
end

function HudController.TriggerCashoutOrPets(): ()
	if (_state.stuckPetCount or 0) > 0 then
		fireC2SRemote(NetContract.C2S.RequestCashoutPop, {})
		HudController.ShowToast("炸球结算中! 萌宠与金币入库!", 2.4)
	else
		HudController.OpenModal("pets")
	end
end

function HudController.GetSnapshot(): { [string]: any }
	return _fullSnapshot
end

local function syncFromLocalPlayerAttributes(): ()
	local player = Players.LocalPlayer
	if player == nil then
		return
	end
	local diam = player:GetAttribute("SnowballDiameterMeters")
	if typeof(diam) == "number" and diam ~= _state.snowballDiameterMeters then
		_state.snowballDiameterMeters = diam
		_dirty = true
	end
	local stuck = player:GetAttribute("SnowballStuckCount")
	if typeof(stuck) == "number" and stuck ~= _state.stuckPetCount then
		_state.stuckPetCount = stuck
		_dirty = true
	end
	local cap = player:GetAttribute("SnowballMaxCapacity")
	if typeof(cap) == "number" and cap ~= _state.maxStickCapacity then
		_state.maxStickCapacity = cap
		_dirty = true
	end
	local mode = player:GetAttribute("LocomotionMode")
	if typeof(mode) == "string" and mode ~= _state.locomotionMode then
		_state.locomotionMode = mode
		_dirty = true
	end
	local feverActive = player:GetAttribute("FeverActive")
	if typeof(feverActive) == "boolean" and feverActive ~= _state.feverActive then
		_state.feverActive = feverActive
		_dirty = true
	end
	local feverRem = player:GetAttribute("FeverRemainingSec")
	if typeof(feverRem) == "number" and feverRem ~= _state.feverRemainingSec then
		_state.feverRemainingSec = feverRem
		_dirty = true
	end
end

local function bindRemotes(): ()
	task.spawn(function()
		local remotes = ReplicatedStorage:WaitForChild("Remotes", 15)
		if remotes == nil or not _started then
			return
		end

		local stateRemote = remotes:WaitForChild(NetContract.S2C.StateSnapshot, 10)
		if not _started then
			return
		end
		if stateRemote ~= nil and stateRemote:IsA("RemoteEvent") then
			_janitor:Add(
				stateRemote.OnClientEvent:Connect(function(payload: any)
					HudController.ApplyStateSnapshot(payload)
				end),
				"Disconnect",
				"StateSnapshotConn"
			)
		end

		local policyRemote = remotes:WaitForChild(NetContract.S2C.PolicySnapshot, 10)
		if not _started then
			return
		end
		if policyRemote ~= nil and policyRemote:IsA("RemoteEvent") then
			_janitor:Add(
				policyRemote.OnClientEvent:Connect(function(payload: any)
					PolicyVisualGate.ApplyServerSnapshot(payload)
				end),
				"Disconnect",
				"HudPolicySnapshotConn"
			)
		end

		local petsRemote = remotes:WaitForChild(NetContract.S2C.PetsUpdate, 10)
		if not _started then
			return
		end
		if petsRemote ~= nil and petsRemote:IsA("RemoteEvent") then
			_janitor:Add(
				petsRemote.OnClientEvent:Connect(function(payload: any)
					HudController.ApplyPetsUpdate(payload)
				end),
				"Disconnect",
				"PetsUpdateConn"
			)
		end

		local bannerRemote = remotes:WaitForChild(NetContract.S2C.ServerEventBanner, 10)
		if not _started then
			return
		end
		if bannerRemote ~= nil and bannerRemote:IsA("RemoteEvent") then
			_janitor:Add(
				bannerRemote.OnClientEvent:Connect(function(payload: any)
					if typeof(payload) == "table" then
						local msg = if typeof(payload.text) == "string"
							then payload.text
							elseif typeof(payload.name) == "string" then (
								"全服事件开启: " .. payload.name
							)
							else nil
						if msg ~= nil then
							_state.serverEventText = msg
							_dirty = true
							HudController.ShowToast(msg, 4.0)
						end
					end
				end),
				"Disconnect",
				"ServerBannerConn"
			)
		end

		local rejectedRemote = remotes:WaitForChild(NetContract.S2C.IntentRejected, 10)
		if not _started then
			return
		end
		if rejectedRemote ~= nil and rejectedRemote:IsA("RemoteEvent") then
			_janitor:Add(
				rejectedRemote.OnClientEvent:Connect(function(payload: any)
					if typeof(payload) == "table" and typeof(payload.reason) == "string" then
						HudController.ShowToast("操作提示: " .. payload.reason, 2.2)
					end
				end),
				"Disconnect",
				"IntentRejectedConn"
			)
		end

		local bossRemote = remotes:WaitForChild(NetContract.S2C.BossStateUpdate, 10)
		if not _started then
			return
		end
		if bossRemote ~= nil and bossRemote:IsA("RemoteEvent") then
			_janitor:Add(
				bossRemote.OnClientEvent:Connect(function(payload: any)
					if typeof(payload) ~= "table" then
						return
					end
					_state.bossActive = payload.isActive == true
					if typeof(payload.hp) == "number" then
						_state.bossHp = payload.hp
					end
					if typeof(payload.maxHp) == "number" then
						_state.bossMaxHp = payload.maxHp
					end
					if typeof(payload.cycleRemainingSec) == "number" then
						_state.bossRemainingSec = payload.cycleRemainingSec
					end
					_dirty = true
				end),
				"Disconnect",
				"BossStateConn"
			)
		end

		local purchaseRemote = remotes:WaitForChild(NetContract.S2C.PurchaseResult, 10)
		if not _started then
			return
		end
		if purchaseRemote ~= nil and purchaseRemote:IsA("RemoteEvent") then
			_janitor:Add(
				purchaseRemote.OnClientEvent:Connect(function(payload: any)
					if typeof(payload) ~= "table" then
						return
					end
					if payload.kind == "wheel_spin" and typeof(payload.results) == "table" then
						local results = payload.results :: { any }
						if #results > 0 then
							local first = results[1]
							local prizeTxt = if typeof(first) == "table"
									and typeof(first.summary) == "string"
								then first.summary
								else "幸运奖励"
							if #results > 1 then
								HudController.ShowToast(
									string.format(
										"十连抽获得: %s 等 %d 项!",
										prizeTxt,
										#results
									),
									3.5
								)
							else
								HudController.ShowToast("转盘获得: " .. prizeTxt, 3.2)
							end
							return
						end
					end
					local skuName = if typeof(payload.skuId) == "string"
						then payload.skuId
						else "商品"
					HudController.ShowToast("购买成功: " .. skuName, 3.0)
				end),
				"Disconnect",
				"PurchaseResultConn"
			)
		end

		local syncRemote = remotes:WaitForChild(NetContract.C2S.RequestStateSync, 10)
		if not _started then
			return
		end
		if syncRemote ~= nil and syncRemote:IsA("RemoteEvent") then
			syncRemote:FireServer({})
		end
	end)
end

function HudController.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	buildHudTree()
	if _screenGui ~= nil then
		mountModalsAndDock(_screenGui)
	end
end

function HudController.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		HudController.Init()
	end
	_started = true

	_janitor:Add(
		ToyBoxStyleSheet.OnBreakpointChanged(function(_mode)
			refreshResponsiveRowVisibility()
		end),
		true,
		"HudBreakpointConn"
	)

	bindRemotes()

	local lp = Players.LocalPlayer
	if lp ~= nil then
		local function handleUiOpenModalAttr(): ()
			local targetModal = lp:GetAttribute("UiOpenModal")
			if typeof(targetModal) == "string" and #targetModal > 0 then
				if targetModal == "none" then
					HudController.CloseModal()
				else
					HudController.OpenModal(targetModal)
				end
			end
		end
		handleUiOpenModalAttr()
		_janitor:Add(
			lp:GetAttributeChangedSignal("UiOpenModal"):Connect(handleUiOpenModalAttr),
			"Disconnect",
			"UiOpenModalAttrConn"
		)
	end

	_janitor:Add(
		RunService.Heartbeat:Connect(function()
			local now = os.clock()
			if now - _lastFlushClock < UPDATE_INTERVAL_SEC then
				return
			end
			_lastFlushClock = now
			syncFromLocalPlayerAttributes()
			if _dirty or (_toastLabel ~= nil and _toastLabel.Visible) then
				_dirty = false
				flushHudDom()
			end
			if now - _lastCountdownClock >= 1.0 then
				_lastCountdownClock = now
				ToyBoxModals.TickCountdown(_fullSnapshot)
			end
		end),
		"Disconnect",
		"HudThrottleConn"
	)

	flushHudDom()
end

function HudController.Destroy(): ()
	ToyBoxModals.Destroy()
	_janitor:Cleanup()
	_screenGui = nil
	_coinsValueLabel = nil
	_coinsRateLabel = nil
	_multChipLabel = nil
	_worldDot = nil
	_worldNameLabel = nil
	_worldPctLabel = nil
	_robuxValLabel = nil
	_muteBtn = nil
	_settingsBtn = nil
	_drawerToggleBtn = nil
	_drawerToggleText = nil
	_drawerBadge = nil
	_ballBarFill = nil
	_ballBarLabel = nil
	_modeBadgeLabel = nil
	_priorityBanner = nil
	_priorityLabel = nil
	_toastLabel = nil
	_paidWheelBanner = nil
	_cachedTexts = {}
	_cachedFillRatio = -1
	_fullSnapshot = createDefaultFullSnapshot()
	_initialized = false
	_started = false
end

return HudController
