--!strict
-- Collapsible Mobile Utility Drawer & Input-Aware Hotkey Hint Controller (V6.6)
-- Enforces >=44x44px touch targets, 3-column mobile drawer on <=860w / <=460h viewports,
-- and hides keyboard hints ([Space], [F], [R], [Esc]) on touch devices.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local PolicyVisualGate = require("./PolicyVisualGate")
local ToyBoxFormatters = require("./ToyBoxFormatters")
local ToyBoxStyleSheet = require("./ToyBoxStyleSheet")
local TOKENS = ToyBoxFormatters.TOKENS

local dynamicRequire: (any) -> any = require
local Packages = ReplicatedStorage:WaitForChild("Packages")
local Janitor = dynamicRequire(Packages:WaitForChild("Janitor"))

type JanitorLike = {
	Add: <T>(self: JanitorLike, object: T, methodName: (boolean | string)?, index: any?) -> T,
	Cleanup: (self: JanitorLike) -> (),
	Destroy: (self: JanitorLike) -> (),
}

export type DockItemSpec = {
	id: string,
	label: string,
	shortTag: string,
	accentBg: Color3,
	accentInk: Color3,
	mobileOnly: boolean?,
}

local DOCK_ITEMS: { DockItemSpec } = table.freeze({
	table.freeze({
		id = "shop",
		label = "商店",
		shortTag = "$",
		accentBg = TOKENS.GRAD_GOLD_TOP,
		accentInk = TOKENS.INK_AMBER,
	}),
	table.freeze({
		id = "pets",
		label = "宠物/图鉴",
		shortTag = "PET",
		accentBg = Color3.fromHex("#FBCFE8"),
		accentInk = TOKENS.INK_ROSE,
	}),
	table.freeze({
		id = "wheel",
		label = "转盘/药水",
		shortTag = "WIN",
		accentBg = Color3.fromHex("#E9D5FF"),
		accentInk = TOKENS.INK_PURPLE,
	}),
	table.freeze({
		id = "playtime",
		label = "在线礼包",
		shortTag = "GIFT",
		accentBg = Color3.fromHex("#FECDD3"),
		accentInk = TOKENS.INK_ROSE,
	}),
	table.freeze({
		id = "upgrades",
		label = "雪球升级",
		shortTag = "UP",
		accentBg = Color3.fromHex("#BBF7D0"),
		accentInk = TOKENS.INK_GREEN,
	}),
	table.freeze({
		id = "yard",
		label = "庭院/神树",
		shortTag = "YARD",
		accentBg = Color3.fromHex("#DCFCE7"),
		accentInk = TOKENS.INK_GREEN,
	}),
	table.freeze({
		id = "worlds",
		label = "世界/转生",
		shortTag = "MAP",
		accentBg = Color3.fromHex("#BAE6FD"),
		accentInk = TOKENS.INK_SKY,
	}),
	table.freeze({
		id = "codes",
		label = "兑换码",
		shortTag = "KEY",
		accentBg = Color3.fromHex("#DDD6FE"),
		accentInk = TOKENS.INK_PURPLE,
	}),
	table.freeze({
		id = "quests",
		label = "任务/称号",
		shortTag = "TASK",
		accentBg = Color3.fromHex("#FEF08A"),
		accentInk = TOKENS.INK_AMBER,
	}),
	table.freeze({
		id = "calendar",
		label = "12日签到",
		shortTag = "DAY",
		accentBg = Color3.fromHex("#FFE4E6"),
		accentInk = TOKENS.INK_ROSE,
	}),
	table.freeze({
		id = "party",
		label = "全服派对",
		shortTag = "VIP",
		accentBg = Color3.fromHex("#FDE68A"),
		accentInk = TOKENS.INK_AMBER,
	}),
	table.freeze({
		id = "settings",
		label = "设置",
		shortTag = "CFG",
		accentBg = Color3.fromHex("#E2E8F0"),
		accentInk = TOKENS.INK_SLATE,
		mobileOnly = true,
	}),
})

local MobileDrawerController = {}

MobileDrawerController.Name = "MobileDrawerController"

local _initialized = false
local _started = false
local _janitor: JanitorLike = Janitor.new()

local _dockContainer: Frame? = nil
local _gridLayout: UIGridLayout? = nil
local _drawerOpen = false
local _isTouchActive = false

local _badgeLabels: { [string]: TextLabel } = {}
local _mobileOnlyButtons: { GuiObject } = {}
local _hotkeyHints: { GuiObject } = {}
local _actionListeners: { (dockId: string) -> () } = {}

local function isUsingTouchInput(): boolean
	local lastType = UserInputService:GetLastInputType()
	if lastType == Enum.UserInputType.Touch then
		return true
	end
	if
		lastType == Enum.UserInputType.Keyboard
		or lastType == Enum.UserInputType.MouseButton1
		or lastType == Enum.UserInputType.MouseMovement
	then
		return false
	end
	return UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled
end

local function refreshHotkeyVisibility(): ()
	local compact = ToyBoxStyleSheet.IsCompactViewport()
	local showHotkeys = not _isTouchActive and not compact

	for idx = #_hotkeyHints, 1, -1 do
		local hint = _hotkeyHints[idx]
		if hint.Parent == nil then
			table.remove(_hotkeyHints, idx)
		else
			hint.Visible = showHotkeys
		end
	end
end

local function refreshLayoutForViewport(): ()
	local dock = _dockContainer
	if dock == nil then
		return
	end

	local compact = ToyBoxStyleSheet.IsCompactViewport()
	local grid = _gridLayout

	if compact then
		dock.AnchorPoint = Vector2.new(0, 0)
		dock.Position = UDim2.fromOffset(10, 86)
		dock.Size = UDim2.fromOffset(264, 0)
		dock.AutomaticSize = Enum.AutomaticSize.Y
		dock.Visible = _drawerOpen
		if grid ~= nil then
			grid.CellSize = UDim2.fromOffset(78, 58)
			grid.CellPadding = UDim2.fromOffset(6, 6)
		end
	else
		-- Desktop: collapsed by default (toggled via Row 1 Menu button) to keep 75%+ viewport clear
		dock.AnchorPoint = Vector2.new(0, 0)
		dock.Position = UDim2.fromOffset(12, 102)
		dock.Size = UDim2.fromOffset(264, 0)
		dock.AutomaticSize = Enum.AutomaticSize.Y
		dock.Visible = _drawerOpen
		if grid ~= nil then
			grid.CellSize = UDim2.fromOffset(78, 54)
			grid.CellPadding = UDim2.fromOffset(6, 6)
		end
	end

	for _, mobBtn in ipairs(_mobileOnlyButtons) do
		mobBtn.Visible = compact
	end

	refreshHotkeyVisibility()
end

local function createDockButton(spec: DockItemSpec, parent: Instance): TextButton
	local btn = Instance.new("TextButton")
	btn.Name = "Dock_" .. spec.id
	btn.BackgroundColor3 = TOKENS.SURFACE_CARD
	btn.BorderSizePixel = 0
	btn.Text = ""
	btn.AutoButtonColor = false
	btn.Parent = parent
	btn:AddTag("ToyBoxCard")

	local sizeConstraint = Instance.new("UISizeConstraint")
	sizeConstraint.MinSize = Vector2.new(44, 44)
	sizeConstraint.Parent = btn

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 14)
	corner.Parent = btn

	local stroke = Instance.new("UIStroke")
	stroke.Color = spec.accentInk
	stroke.Thickness = 2
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = btn

	-- Vector-style pure Frame badge (Zero Tofu Emoji)
	local iconPill = Instance.new("Frame")
	iconPill.Name = "IconPill"
	iconPill.Size = UDim2.fromOffset(36, 20)
	iconPill.Position = UDim2.new(0.5, 0, 0, 6)
	iconPill.AnchorPoint = Vector2.new(0.5, 0)
	iconPill.BackgroundColor3 = spec.accentBg
	iconPill.BorderSizePixel = 0
	iconPill.Parent = btn

	local pillCorner = Instance.new("UICorner")
	pillCorner.CornerRadius = UDim.new(0, 8)
	pillCorner.Parent = iconPill

	local pillStroke = Instance.new("UIStroke")
	pillStroke.Color = spec.accentInk
	pillStroke.Thickness = 1.5
	pillStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	pillStroke.Parent = iconPill

	local shortLabel = Instance.new("TextLabel")
	shortLabel.Name = "ShortTag"
	shortLabel.Size = UDim2.fromScale(1, 1)
	shortLabel.BackgroundTransparency = 1
	shortLabel.FontFace = TOKENS.FONT_DISPLAY
	shortLabel.TextSize = 11
	shortLabel.TextColor3 = spec.accentInk
	shortLabel.Text = spec.shortTag
	shortLabel.Parent = iconPill

	local titleLabel = Instance.new("TextLabel")
	titleLabel.Name = "Label"
	titleLabel.Size = UDim2.new(1, -6, 0, 18)
	titleLabel.Position = UDim2.new(0.5, 0, 1, -22)
	titleLabel.AnchorPoint = Vector2.new(0.5, 0)
	titleLabel.BackgroundTransparency = 1
	titleLabel.FontFace = TOKENS.FONT_BODY
	titleLabel.TextSize = 11
	titleLabel.TextColor3 = TOKENS.INK_SLATE
	titleLabel.TextTruncate = Enum.TextTruncate.AtEnd
	titleLabel.Text = spec.label
	titleLabel.Parent = btn

	-- Notification badge (top-right corner)
	local notif = Instance.new("TextLabel")
	notif.Name = "Badge"
	notif.Visible = false
	notif.Size = UDim2.fromOffset(30, 16)
	notif.Position = UDim2.new(1, -2, 0, -2)
	notif.AnchorPoint = Vector2.new(1, 0)
	notif.BackgroundColor3 = TOKENS.GRAD_ROSE_BOT
	notif.BorderSizePixel = 0
	notif.FontFace = TOKENS.FONT_DISPLAY
	notif.TextSize = 10
	notif.TextColor3 = TOKENS.INK_WHITE
	notif.Text = ""
	notif.Parent = btn

	local notifCorner = Instance.new("UICorner")
	notifCorner.CornerRadius = TOKENS.RADIUS_PILL
	notifCorner.Parent = notif

	local notifStroke = Instance.new("UIStroke")
	notifStroke.Color = TOKENS.INK_WHITE
	notifStroke.Thickness = 1.5
	notifStroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	notifStroke.Parent = notif

	_badgeLabels[spec.id] = notif

	_janitor:Add(
		btn.Activated:Connect(function()
			MobileDrawerController.SetDrawerOpen(false)
			for _, listener in ipairs(_actionListeners) do
				task.spawn(listener, spec.id)
			end
		end),
		"Disconnect"
	)

	if spec.id == "wheel" then
		-- When paid random is restricted, wheel badge shows "FREE" instead of paid hints
		PolicyVisualGate.OnPolicyChanged(function(restricted: boolean)
			if restricted and notif.Text == "R$" then
				notif.Text = "FREE"
				notif.BackgroundColor3 = TOKENS.GRAD_GREEN_BOT
			end
		end)
	end

	return btn
end

function MobileDrawerController.MountInto(parentGui: Instance): Frame
	if _dockContainer ~= nil then
		_dockContainer.Parent = parentGui
		refreshLayoutForViewport()
		return _dockContainer
	end

	local dock = Instance.new("Frame")
	dock.Name = "ToyBoxUtilityDrawer"
	dock.ZIndex = 20
	dock.Parent = parentGui
	dock:AddTag("ToyBoxDrawer")

	local padding = Instance.new("UIPadding")
	padding.PaddingTop = UDim.new(0, 8)
	padding.PaddingBottom = UDim.new(0, 8)
	padding.PaddingLeft = UDim.new(0, 8)
	padding.PaddingRight = UDim.new(0, 8)
	padding.Parent = dock

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 20)
	corner.Parent = dock

	local stroke = Instance.new("UIStroke")
	stroke.Color = TOKENS.INK_SKY
	stroke.Thickness = 3
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = dock

	local grid = Instance.new("UIGridLayout")
	grid.SortOrder = Enum.SortOrder.LayoutOrder
	grid.FillDirectionMaxCells = 3
	grid.HorizontalAlignment = Enum.HorizontalAlignment.Center
	grid.Parent = dock

	_dockContainer = dock
	_gridLayout = grid
	_janitor:Add(dock, "Destroy")

	for idx, spec in ipairs(DOCK_ITEMS) do
		local btn = createDockButton(spec, dock)
		btn.LayoutOrder = idx
		if spec.mobileOnly then
			table.insert(_mobileOnlyButtons, btn)
		end
	end

	refreshLayoutForViewport()
	return dock
end

function MobileDrawerController.RegisterHotkeyHint(hintObj: GuiObject): ()
	table.insert(_hotkeyHints, hintObj)
	refreshHotkeyVisibility()
end

function MobileDrawerController.SetDockBadge(dockId: string, text: string?): ()
	local badge: TextLabel? = _badgeLabels[dockId]
	if badge == nil then
		return
	end
	if text == nil or text == "" then
		badge.Visible = false
		return
	end
	if dockId == "wheel" and PolicyVisualGate.IsPaidRandomRestricted() and text == "R$" then
		badge.Text = "FREE"
		badge.BackgroundColor3 = TOKENS.GRAD_GREEN_BOT
	else
		badge.Text = text
		badge.BackgroundColor3 = if text == "FREE" or text == "UP"
			then TOKENS.GRAD_GREEN_BOT
			else TOKENS.GRAD_ROSE_BOT
	end
	badge.Visible = true
end

function MobileDrawerController.SetDrawerOpen(isOpen: boolean): ()
	_drawerOpen = isOpen
	if _dockContainer ~= nil then
		_dockContainer.Visible = _drawerOpen
	end
end

function MobileDrawerController.ToggleDrawer(): boolean
	MobileDrawerController.SetDrawerOpen(not _drawerOpen)
	return _drawerOpen
end

function MobileDrawerController.IsDrawerOpen(): boolean
	return _drawerOpen
end

function MobileDrawerController.OnDockAction(callback: (dockId: string) -> ()): () -> ()
	table.insert(_actionListeners, callback)
	return function()
		local idx = table.find(_actionListeners, callback)
		if idx ~= nil then
			table.remove(_actionListeners, idx)
		end
	end
end

function MobileDrawerController.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	_isTouchActive = isUsingTouchInput()
end

function MobileDrawerController.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		MobileDrawerController.Init()
	end
	_started = true

	_janitor:Add(
		ToyBoxStyleSheet.OnBreakpointChanged(function(_mode)
			refreshLayoutForViewport()
		end),
		true,
		"BreakpointConn"
	)

	_janitor:Add(
		UserInputService.LastInputTypeChanged:Connect(function(_inputType)
			local nextTouch = isUsingTouchInput()
			if nextTouch ~= _isTouchActive then
				_isTouchActive = nextTouch
				refreshHotkeyVisibility()
			end
		end),
		"Disconnect",
		"InputTypeConn"
	)

	refreshLayoutForViewport()
end

function MobileDrawerController.Destroy(): ()
	_janitor:Cleanup()
	_dockContainer = nil
	_gridLayout = nil
	_badgeLabels = {}
	_mobileOnlyButtons = {}
	_hotkeyHints = {}
	_actionListeners = {}
	_drawerOpen = false
	_initialized = false
	_started = false
end

return MobileDrawerController
