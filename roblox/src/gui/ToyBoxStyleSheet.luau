--!strict
-- Native Roblox StyleSheet / StyleRule / StyleDerive system for Modern Toy-Box UI (V6.6).
-- Pure native Roblox UI: builds StarterGui/ToyBoxStyleSheet + MobileCompact StyleDerive
-- and watches Workspace.CurrentCamera.ViewportSize with Janitor cleanup.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local StarterGui = game:GetService("StarterGui")
local Workspace = game:GetService("Workspace")

local ToyBoxFormatters = require("./ToyBoxFormatters")
local TOKENS = ToyBoxFormatters.TOKENS

local dynamicRequire: (any) -> any = require
local Packages = ReplicatedStorage:WaitForChild("Packages")
local Janitor = dynamicRequire(Packages:WaitForChild("Janitor"))

type JanitorLike = {
	Add: <T>(self: JanitorLike, object: T, methodName: (boolean | string)?, index: any?) -> T,
	Cleanup: (self: JanitorLike) -> (),
	Destroy: (self: JanitorLike) -> (),
}

export type BreakpointMode = "desktop" | "compact" | "narrow"

local ToyBoxStyleSheet = {}

ToyBoxStyleSheet.Name = "ToyBoxStyleSheet"
ToyBoxStyleSheet.COMPACT_MAX_WIDTH = 860
ToyBoxStyleSheet.COMPACT_MAX_HEIGHT = 460
ToyBoxStyleSheet.NARROW_MAX_WIDTH = 560

local _initialized = false
local _started = false
local _janitor: JanitorLike = Janitor.new()
local _baseSheet: StyleSheet? = nil
local _mobileSheet: StyleSheet? = nil
local _narrowSheet: StyleSheet? = nil
local _mobileDerive: StyleDerive? = nil
local _narrowDerive: StyleDerive? = nil
local _currentMode: BreakpointMode = "desktop"
local _breakpointListeners: { (mode: BreakpointMode) -> () } = {}

local function addRule(
	parentSheet: StyleSheet,
	name: string,
	selector: string,
	priority: number,
	properties: { [string]: any }
): StyleRule
	local rule = Instance.new("StyleRule")
	rule.Name = name
	rule.Selector = selector
	rule.Priority = priority
	rule:SetProperties(properties)
	rule.Parent = parentSheet
	return rule
end

local function populateSheetTokens(sheet: StyleSheet): ()
	sheet:SetAttribute("SurfaceCard", TOKENS.SURFACE_CARD)
	sheet:SetAttribute("SurfaceIce", TOKENS.SURFACE_ICE)
	sheet:SetAttribute("SurfaceCream", TOKENS.SURFACE_CREAM)
	sheet:SetAttribute("SurfaceGreen", TOKENS.SURFACE_GREEN)
	sheet:SetAttribute("SurfacePurple", TOKENS.SURFACE_PURPLE)
	sheet:SetAttribute("SurfaceRose", TOKENS.SURFACE_ROSE)
	sheet:SetAttribute("InkSky", TOKENS.INK_SKY)
	sheet:SetAttribute("InkGreen", TOKENS.INK_GREEN)
	sheet:SetAttribute("InkAmber", TOKENS.INK_AMBER)
	sheet:SetAttribute("InkRose", TOKENS.INK_ROSE)
	sheet:SetAttribute("InkPurple", TOKENS.INK_PURPLE)
	sheet:SetAttribute("InkSlate", TOKENS.INK_SLATE)
	sheet:SetAttribute("LipGreen", TOKENS.LIP_GREEN)
	sheet:SetAttribute("LipAmber", TOKENS.LIP_AMBER)
	sheet:SetAttribute("LipSky", TOKENS.LIP_SKY)
	sheet:SetAttribute("RadiusCard", TOKENS.RADIUS_CARD)
	sheet:SetAttribute("RadiusBtn", TOKENS.RADIUS_BTN)
	sheet:SetAttribute("RadiusPill", TOKENS.RADIUS_PILL)
	sheet:SetAttribute("FontDisplay", TOKENS.FONT_DISPLAY)
	sheet:SetAttribute("FontBody", TOKENS.FONT_BODY)
end

local function buildBaseRules(sheet: StyleSheet): ()
	-- Typography defaults: FredokaOne for crisp Latin/numeric Toy-Box display, SourceSansBold for CJK clarity
	addRule(sheet, "BaseTextLabel", "TextLabel", 1, {
		FontFace = TOKENS.FONT_BODY,
		TextColor3 = TOKENS.INK_SLATE,
		BackgroundTransparency = 1,
	})
	addRule(sheet, "BaseTextButton", "TextButton", 1, {
		FontFace = TOKENS.FONT_BODY,
		TextColor3 = TOKENS.INK_WHITE,
		AutoButtonColor = false,
	})
	addRule(sheet, "DisplayText", ".ToyBoxDisplayText", 10, {
		FontFace = TOKENS.FONT_DISPLAY,
	})
	addRule(sheet, "BodyText", ".ToyBoxBodyText", 10, {
		FontFace = TOKENS.FONT_BODY,
	})

	-- Light Ice-White / Cream Cards + Colored-Ink Strokes
	addRule(sheet, "Card", ".ToyBoxCard", 10, {
		BackgroundColor3 = TOKENS.SURFACE_CREAM,
		BackgroundTransparency = 0.02,
		BorderSizePixel = 0,
	})
	addRule(sheet, "CardCorner", ".ToyBoxCard > UICorner", 10, {
		CornerRadius = TOKENS.RADIUS_CARD,
	})
	addRule(sheet, "CardStroke", ".ToyBoxCard > UIStroke", 10, {
		Color = TOKENS.INK_SKY,
		Thickness = 2.5,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	})

	-- World 3D Billboard / SurfaceGui Signage Card (#FFFDF7 cream card + colored ink rim)
	addRule(sheet, "SignageCard", ".ToyBoxSignageCard", 12, {
		BackgroundColor3 = TOKENS.SURFACE_CREAM,
		BackgroundTransparency = 0,
		BorderSizePixel = 0,
	})
	addRule(sheet, "SignageCardCorner", ".ToyBoxSignageCard > UICorner", 12, {
		CornerRadius = UDim.new(0, 12),
	})
	addRule(sheet, "SignageCardStroke", ".ToyBoxSignageCard > UIStroke", 12, {
		Color = TOKENS.INK_SKY,
		Thickness = 3,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	})

	-- HUD Pills
	addRule(sheet, "HudPill", ".ToyBoxPill", 10, {
		BackgroundColor3 = TOKENS.SURFACE_CARD,
		BackgroundTransparency = 0.06,
		BorderSizePixel = 0,
	})
	addRule(sheet, "HudPillCorner", ".ToyBoxPill > UICorner", 10, {
		CornerRadius = TOKENS.RADIUS_PILL,
	})
	addRule(sheet, "HudPillStroke", ".ToyBoxPill > UIStroke", 10, {
		Color = TOKENS.INK_SKY,
		Thickness = 2,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	})

	-- Vivid Colored Header Banners
	addRule(sheet, "HeaderGold", ".ToyBoxHeaderGold", 15, {
		BackgroundColor3 = TOKENS.GRAD_GOLD_BOT,
		BorderSizePixel = 0,
	})
	addRule(sheet, "HeaderSky", ".ToyBoxHeaderSky", 15, {
		BackgroundColor3 = TOKENS.GRAD_BLUE_BOT,
		BorderSizePixel = 0,
	})
	addRule(sheet, "HeaderGreen", ".ToyBoxHeaderGreen", 15, {
		BackgroundColor3 = TOKENS.GRAD_GREEN_BOT,
		BorderSizePixel = 0,
	})

	-- 3D Toy-Box Extruded Buttons + :hover / :pressed Pseudo-States
	addRule(sheet, "BtnBase", ".ToyBoxBtn", 10, {
		BorderSizePixel = 0,
		FontFace = TOKENS.FONT_BODY,
		TextColor3 = TOKENS.INK_WHITE,
		TextSize = 15,
	})
	addRule(sheet, "BtnCorner", ".ToyBoxBtn > UICorner", 10, {
		CornerRadius = TOKENS.RADIUS_BTN,
	})
	addRule(sheet, "BtnHover", ".ToyBoxBtn:hover", 20, {
		BackgroundTransparency = 0.04,
	})
	addRule(sheet, "BtnPressed", ".ToyBoxBtn:press", 25, {
		BackgroundTransparency = 0.12,
	})

	addRule(sheet, "BtnGreen", ".ToyBoxBtnGreen", 12, {
		BackgroundColor3 = TOKENS.GRAD_GREEN_BOT,
	})
	addRule(sheet, "BtnGreenGrad", ".ToyBoxBtnGreen > UIGradient", 12, {
		Rotation = 90,
		Color = ColorSequence.new(TOKENS.GRAD_GREEN_TOP, TOKENS.GRAD_GREEN_BOT),
	})
	addRule(sheet, "BtnGreenStroke", ".ToyBoxBtnGreen > UIStroke", 12, {
		Color = TOKENS.INK_GREEN,
		Thickness = 2.5,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	})

	addRule(sheet, "BtnBlue", ".ToyBoxBtnBlue", 12, {
		BackgroundColor3 = TOKENS.GRAD_BLUE_BOT,
	})
	addRule(sheet, "BtnBlueGrad", ".ToyBoxBtnBlue > UIGradient", 12, {
		Rotation = 90,
		Color = ColorSequence.new(TOKENS.GRAD_BLUE_TOP, TOKENS.GRAD_BLUE_BOT),
	})
	addRule(sheet, "BtnBlueStroke", ".ToyBoxBtnBlue > UIStroke", 12, {
		Color = TOKENS.INK_SKY,
		Thickness = 2.5,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	})

	addRule(sheet, "BtnGold", ".ToyBoxBtnGold", 12, {
		BackgroundColor3 = TOKENS.GRAD_GOLD_BOT,
		TextColor3 = TOKENS.INK_AMBER,
	})
	addRule(sheet, "BtnGoldGrad", ".ToyBoxBtnGold > UIGradient", 12, {
		Rotation = 90,
		Color = ColorSequence.new(TOKENS.GRAD_GOLD_TOP, TOKENS.GRAD_GOLD_BOT),
	})
	addRule(sheet, "BtnGoldStroke", ".ToyBoxBtnGold > UIStroke", 12, {
		Color = TOKENS.INK_AMBER,
		Thickness = 2.5,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	})

	addRule(sheet, "BtnRose", ".ToyBoxBtnRose", 12, {
		BackgroundColor3 = TOKENS.GRAD_ROSE_BOT,
	})
	addRule(sheet, "BtnRoseGrad", ".ToyBoxBtnRose > UIGradient", 12, {
		Rotation = 90,
		Color = ColorSequence.new(TOKENS.GRAD_ROSE_TOP, TOKENS.GRAD_ROSE_BOT),
	})
	addRule(sheet, "BtnRoseStroke", ".ToyBoxBtnRose > UIStroke", 12, {
		Color = TOKENS.INK_ROSE,
		Thickness = 2.5,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	})

	-- Collapsible Mobile Drawer surface
	addRule(sheet, "DrawerPanel", ".ToyBoxDrawer", 12, {
		BackgroundColor3 = TOKENS.SURFACE_CARD,
		BackgroundTransparency = 0.03,
		BorderSizePixel = 0,
	})
	addRule(sheet, "DrawerCorner", ".ToyBoxDrawer > UICorner", 12, {
		CornerRadius = UDim.new(0, 20),
	})
	addRule(sheet, "DrawerStroke", ".ToyBoxDrawer > UIStroke", 12, {
		Color = TOKENS.INK_SKY,
		Thickness = 3,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	})

	-- Desktop vs Mobile text sizing baseline
	addRule(sheet, "HudPrimaryText", ".ToyBoxHudText", 12, {
		TextSize = 15,
	})
	addRule(sheet, "HudSubText", ".ToyBoxHudSubText", 12, {
		TextSize = 12,
	})
end

local function buildMobileCompactRules(sheet: StyleSheet): ()
	-- Overrides active when ViewportSize <= 860w or <= 460h
	addRule(sheet, "MobileHudPrimaryText", ".ToyBoxHudText", 50, {
		TextSize = 13,
	})
	addRule(sheet, "MobileHudSubText", ".ToyBoxHudSubText", 50, {
		TextSize = 10,
	})
	addRule(sheet, "MobileBtn", ".ToyBoxBtn", 50, {
		TextSize = 13,
	})
end

local function buildNarrowRules(sheet: StyleSheet): ()
	-- Overrides active when ViewportSize <= 560w
	addRule(sheet, "NarrowHudPrimaryText", ".ToyBoxHudText", 80, {
		TextSize = 12,
	})
	addRule(sheet, "NarrowHudSubText", ".ToyBoxHudSubText", 80, {
		TextSize = 10,
	})
end

local MODE_DESKTOP: BreakpointMode = "desktop"
local MODE_COMPACT: BreakpointMode = "compact"
local MODE_NARROW: BreakpointMode = "narrow"

local function computeBreakpointMode(viewportSize: Vector2): BreakpointMode
	if viewportSize.X <= ToyBoxStyleSheet.NARROW_MAX_WIDTH then
		return MODE_NARROW
	end
	if
		viewportSize.X <= ToyBoxStyleSheet.COMPACT_MAX_WIDTH
		or viewportSize.Y <= ToyBoxStyleSheet.COMPACT_MAX_HEIGHT
	then
		return MODE_COMPACT
	end
	return MODE_DESKTOP
end

local function applyViewportMode(viewportSize: Vector2): ()
	local mode: BreakpointMode = computeBreakpointMode(viewportSize)
	_currentMode = mode

	if _mobileDerive ~= nil then
		_mobileDerive.Parent = if mode == "compact" or mode == "narrow" then _baseSheet else nil
	end
	if _narrowDerive ~= nil then
		_narrowDerive.Parent = if mode == "narrow" then _baseSheet else nil
	end

	for _, listener in ipairs(_breakpointListeners) do
		task.spawn(listener, mode)
	end
end

local function ensureSheetParent(sheet: StyleSheet): ()
	-- Mount inside StarterGui during studio/boot and also mirror into PlayerGui if available
	local existing = StarterGui:FindFirstChild(sheet.Name)
	if existing ~= nil and existing ~= sheet then
		existing:Destroy()
	end
	sheet.Parent = StarterGui

	local localPlayer = Players.LocalPlayer
	if localPlayer ~= nil then
		local playerGui = localPlayer:FindFirstChildOfClass("PlayerGui")
		if playerGui ~= nil then
			local pgExisting = playerGui:FindFirstChild(sheet.Name)
			if pgExisting == nil then
				sheet.Parent = playerGui
			end
		end
	end
end

function ToyBoxStyleSheet.GetStyleSheet(): StyleSheet
	if _baseSheet == nil then
		ToyBoxStyleSheet.Init()
	end
	return _baseSheet :: StyleSheet
end

function ToyBoxStyleSheet.ApplyStyleLink(target: Instance): StyleLink
	local existing = target:FindFirstChildOfClass("StyleLink")
	if existing ~= nil then
		existing.StyleSheet = ToyBoxStyleSheet.GetStyleSheet()
		return existing
	end
	local link = Instance.new("StyleLink")
	link.Name = "ToyBoxStyleLink"
	link.StyleSheet = ToyBoxStyleSheet.GetStyleSheet()
	link.Parent = target
	return link
end

function ToyBoxStyleSheet.AddClass(instance: Instance, className: string): ()
	instance:AddTag(className)
end

function ToyBoxStyleSheet.CreateExtrudedButton(
	name: string,
	styleTag: "ToyBoxBtnGreen" | "ToyBoxBtnBlue" | "ToyBoxBtnGold" | "ToyBoxBtnRose",
	lipColor: Color3,
	text: string
): (Frame, TextButton)
	-- Container Frame provides 4px extruded bottom lip while keeping >=44px hit target
	local wrapper = Instance.new("Frame")
	wrapper.Name = name
	wrapper.BackgroundColor3 = lipColor
	wrapper.BorderSizePixel = 0
	wrapper.Size = UDim2.fromOffset(110, 44)

	local wrapperCorner = Instance.new("UICorner")
	wrapperCorner.CornerRadius = TOKENS.RADIUS_BTN
	wrapperCorner.Parent = wrapper

	local sizeConstraint = Instance.new("UISizeConstraint")
	sizeConstraint.MinSize = Vector2.new(44, 44)
	sizeConstraint.Parent = wrapper

	local btn = Instance.new("TextButton")
	btn.Name = "Face"
	btn.Size = UDim2.new(1, 0, 1, -4)
	btn.Position = UDim2.fromOffset(0, 0)
	btn.Text = text
	btn.Parent = wrapper
	btn:AddTag("ToyBoxBtn")
	btn:AddTag(styleTag)

	local corner = Instance.new("UICorner")
	corner.CornerRadius = TOKENS.RADIUS_BTN
	corner.Parent = btn

	local gradient = Instance.new("UIGradient")
	gradient.Rotation = 90
	gradient.Parent = btn

	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 2.5
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = btn

	-- Crisp 2px inner top rim highlight (Modern Toy-Box, zero 44% plastic gloss bar)
	local topRim = Instance.new("Frame")
	topRim.Name = "TopRim"
	topRim.BackgroundColor3 = Color3.new(1, 1, 1)
	topRim.BackgroundTransparency = 0.55
	topRim.BorderSizePixel = 0
	topRim.Size = UDim2.new(1, -12, 0, 2)
	topRim.Position = UDim2.fromOffset(6, 2)
	topRim.ZIndex = btn.ZIndex + 1
	topRim.Parent = btn

	local rimCorner = Instance.new("UICorner")
	rimCorner.CornerRadius = UDim.new(1, 0)
	rimCorner.Parent = topRim

	return wrapper, btn
end

function ToyBoxStyleSheet.GetBreakpointMode(): BreakpointMode
	return _currentMode
end

function ToyBoxStyleSheet.IsCompactViewport(): boolean
	return _currentMode == "compact" or _currentMode == "narrow"
end

function ToyBoxStyleSheet.OnBreakpointChanged(callback: (mode: BreakpointMode) -> ()): () -> ()
	table.insert(_breakpointListeners, callback)
	return function()
		local idx = table.find(_breakpointListeners, callback)
		if idx ~= nil then
			table.remove(_breakpointListeners, idx)
		end
	end
end

function ToyBoxStyleSheet.Init(): ()
	if _initialized then
		return
	end
	_initialized = true

	local base = Instance.new("StyleSheet")
	base.Name = "ToyBoxStyleSheet"
	populateSheetTokens(base)
	buildBaseRules(base)
	ensureSheetParent(base)
	_baseSheet = base
	_janitor:Add(base, "Destroy")

	local mobile = Instance.new("StyleSheet")
	mobile.Name = "ToyBoxMobileCompactSheet"
	buildMobileCompactRules(mobile)
	mobile.Parent = base
	_mobileSheet = mobile

	local narrow = Instance.new("StyleSheet")
	narrow.Name = "ToyBoxNarrowSheet"
	buildNarrowRules(narrow)
	narrow.Parent = base
	_narrowSheet = narrow

	local mobileDerive = Instance.new("StyleDerive")
	mobileDerive.Name = "MobileCompactDerive"
	mobileDerive.StyleSheet = mobile
	_mobileDerive = mobileDerive
	_janitor:Add(mobileDerive, "Destroy")

	local narrowDerive = Instance.new("StyleDerive")
	narrowDerive.Name = "NarrowDerive"
	narrowDerive.StyleSheet = narrow
	_narrowDerive = narrowDerive
	_janitor:Add(narrowDerive, "Destroy")
end

function ToyBoxStyleSheet.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		ToyBoxStyleSheet.Init()
	end
	_started = true

	local function bindCamera(cam: Camera?): ()
		if cam == nil then
			return
		end
		applyViewportMode(cam.ViewportSize)
		_janitor:Add(
			cam:GetPropertyChangedSignal("ViewportSize"):Connect(function()
				applyViewportMode(cam.ViewportSize)
			end),
			"Disconnect",
			"ViewportWatcher"
		)
	end

	bindCamera(Workspace.CurrentCamera)
	_janitor:Add(
		Workspace:GetPropertyChangedSignal("CurrentCamera"):Connect(function()
			bindCamera(Workspace.CurrentCamera)
		end),
		"Disconnect",
		"CameraWatcher"
	)
end

function ToyBoxStyleSheet.Destroy(): ()
	_janitor:Cleanup()
	_baseSheet = nil
	_mobileSheet = nil
	_narrowSheet = nil
	_mobileDerive = nil
	_narrowDerive = nil
	_breakpointListeners = {}
	_initialized = false
	_started = false
end

return ToyBoxStyleSheet
