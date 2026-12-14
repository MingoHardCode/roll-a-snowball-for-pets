--!strict
-- 3D World Signage Controller (V6.6)
-- Builds & maintains Modern Toy-Box SurfaceGui / BillboardGui signage:
--   1. 62m Universal Cream-Gold Star Start Arch dynamic world-colored SurfaceGui
--   2. 118m / 170m Fragile Wall red -> green threshold-flipping BillboardGui (MaxDistance = 400)
--   3. Hub & Zone B 1-2 word 0/0/0 cream capsule tags + PolicyVisualGate binding

local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local HudController = require("./HudController")
local PolicyVisualGate = require("./PolicyVisualGate")
local ToyBoxFormatters = require("./ToyBoxFormatters")
local ToyBoxStyleSheet = require("./ToyBoxStyleSheet")
local TOKENS = ToyBoxFormatters.TOKENS

local dynamicRequire: (any) -> any = require
local Packages = ReplicatedStorage:WaitForChild("Packages")
local Janitor = dynamicRequire(Packages:WaitForChild("Janitor"))
local AssetContract =
	dynamicRequire(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("AssetContract"))
local WorldConfig =
	dynamicRequire(ReplicatedStorage:WaitForChild("Config"):WaitForChild("WorldConfig"))

type JanitorLike = {
	Add: <T>(self: JanitorLike, object: T, methodName: (boolean | string)?, index: any?) -> T,
	Cleanup: (self: JanitorLike) -> (),
	Destroy: (self: JanitorLike) -> (),
}

type FragileWallSign = {
	instance: Instance,
	thresholdStuds: number,
	card: Frame,
	stroke: UIStroke,
	titleLabel: TextLabel,
	subLabel: TextLabel,
	lastPassable: boolean?,
}

type StartArchSign = {
	surfaceGui: SurfaceGui,
	billboardGui: BillboardGui?,
	card: Frame,
	stroke: UIStroke,
	titleLabel: TextLabel,
	subLabel: TextLabel,
	accentStrip: Frame,
	bbCard: Frame?,
	bbStroke: UIStroke?,
	bbTitleLabel: TextLabel?,
}

type StallSignMeta = {
	signWord: string,
	policyZone: string?,
	accentColor: Color3,
}

type PadActionSpec = {
	modal: string,
	focusId: string?,
	cashoutOrPets: boolean?,
	padSignWord: string?,
	policyZone: string?,
	accentColor: Color3?,
}

type StepPadEntry = {
	instance: Instance,
	part: BasePart,
	enterRadius: number,
	exitRadius: number,
	spec: PadActionSpec,
}

local STALL_SIGN_META: { [string]: StallSignMeta } = {
	HUB_STALL_NW_A = {
		signWord = "LIMITED",
		policyZone = "NW-A",
		accentColor = TOKENS.INK_PURPLE,
	},
	HUB_STALL_NW_B = {
		signWord = "29 R$ WHEEL",
		policyZone = "NW-B",
		accentColor = TOKENS.INK_AMBER,
	},
	HUB_STALL_NE_A = {
		signWord = "PASSES",
		accentColor = TOKENS.INK_AMBER,
	},
	HUB_STALL_NE_B = {
		signWord = "49 R$ STARTER",
		accentColor = TOKENS.INK_ROSE,
	},
	HUB_STALL_SE_A = {
		signWord = "PARTY",
		accentColor = TOKENS.INK_ROSE,
	},
	HUB_STALL_SE_B = {
		signWord = "CAMPFIRE",
		accentColor = TOKENS.INK_AMBER,
	},
	HUB_STALL_SW_A = {
		signWord = "TOP 3",
		accentColor = TOKENS.INK_SKY,
	},
	HUB_STALL_SW_B = {
		signWord = "TOP #1",
		accentColor = TOKENS.INK_AMBER,
	},
	YARD_ARM0_CART_L1 = {
		signWord = "UPGRADE",
		accentColor = TOKENS.INK_SKY,
	},
	YARD_ARM0_CART_L2 = {
		signWord = "49 R$ / 2X",
		accentColor = TOKENS.INK_ROSE,
	},
	YARD_ARM0_CART_L3 = {
		signWord = "FREE SPIN",
		accentColor = TOKENS.INK_GREEN,
	},
	YARD_ARM0_CART_L4 = {
		signWord = "WORLDS",
		accentColor = TOKENS.INK_SKY,
	},
	YARD_ARM0_CART_R1 = {
		signWord = "SELL PETS",
		accentColor = TOKENS.INK_AMBER,
	},
	YARD_ARM0_CART_R2 = {
		signWord = "TRAIN",
		accentColor = TOKENS.INK_GREEN,
	},
	YARD_ARM0_CART_R3 = {
		signWord = "VIP PASSES",
		accentColor = TOKENS.INK_AMBER,
	},
}

local PAD_ACTION_META: { [string]: PadActionSpec } = {
	HUB_STEP_NW_A = {
		modal = "wheel",
		padSignWord = "LIMITED",
		policyZone = "NW-A",
		accentColor = TOKENS.INK_PURPLE,
	},
	HUB_STEP_NW_B = {
		modal = "wheel",
		padSignWord = "29 R$ WHEEL",
		policyZone = "NW-B",
		accentColor = TOKENS.INK_AMBER,
	},
	HUB_STEP_NE_A_PASS1 = {
		modal = "shop",
		focusId = "pass_a",
		padSignWord = "PASS A",
		accentColor = TOKENS.INK_SKY,
	},
	HUB_STEP_NE_A_PASS2 = {
		modal = "shop",
		focusId = "pass_e",
		padSignWord = "PASS E",
		accentColor = TOKENS.INK_PURPLE,
	},
	HUB_STEP_NE_A_PASS3 = {
		modal = "shop",
		focusId = "pass_b",
		padSignWord = "PASS B",
		accentColor = TOKENS.INK_GREEN,
	},
	HUB_STEP_NE_A_PASS4 = {
		modal = "shop",
		focusId = "pass_d",
		padSignWord = "PASS D",
		accentColor = TOKENS.INK_ROSE,
	},
	HUB_STEP_NE_A_PASS5 = {
		modal = "shop",
		focusId = "pass_c",
		padSignWord = "PASS C",
		accentColor = TOKENS.INK_AMBER,
	},
	HUB_STEP_NE_B = {
		modal = "shop",
		focusId = "starter_pack",
	},
	HUB_STEP_SE_A = {
		modal = "party",
	},
	HUB_STEP_SE_B = {
		modal = "playtime",
	},
	HUB_STEP_SW_A = {
		modal = "yard",
	},
	HUB_STEP_SW_B = {
		modal = "shop",
	},
	YARD_ARM0_STEP_L1 = {
		modal = "upgrades",
	},
	YARD_ARM0_STEP_L2 = {
		modal = "shop",
	},
	YARD_ARM0_STEP_L3 = {
		modal = "wheel",
	},
	YARD_ARM0_STEP_L4 = {
		modal = "worlds",
	},
	YARD_ARM0_STEP_R1 = {
		modal = "pets",
		cashoutOrPets = true,
	},
	YARD_ARM0_STEP_R2 = {
		modal = "upgrades",
	},
	YARD_ARM0_STEP_R3 = {
		modal = "shop",
	},
}

local WorldSignageController = {}

WorldSignageController.Name = "WorldSignageController"
WorldSignageController.FRAGILE_WALL_MAX_DISTANCE = 140

local _initialized = false
local _started = false
local _janitor: JanitorLike = Janitor.new()

local _fragileWallSigns: { [Instance]: FragileWallSign } = {}
local _startArchSigns: { StartArchSign } = {}
local _stepPads: { [Instance]: StepPadEntry } = {}
local _activePad: Instance? = nil
local _padCooldownUntil: { [Instance]: number } = {}
local _currentWorldId = "w1"
local _lastPollClock = 0

local function resolveTargetAdornee(inst: Instance): BasePart?
	if inst:IsA("BasePart") then
		return inst
	end
	if inst:IsA("Model") then
		if inst.PrimaryPart ~= nil then
			return inst.PrimaryPart
		end
		return inst:FindFirstChildWhichIsA("BasePart", true)
	end
	return nil
end

local function extractThresholdStuds(wallInst: Instance): number
	local thresholdAttr = wallInst:GetAttribute("ThresholdStuds")
	if typeof(thresholdAttr) == "number" and thresholdAttr > 0 then
		return thresholdAttr
	end
	local reqDiam = wallInst:GetAttribute("RequiredDiameter")
	if typeof(reqDiam) == "number" and reqDiam > 0 then
		return reqDiam * 4
	end
	local zAttr = wallInst:GetAttribute("LocalForward")
	if typeof(zAttr) == "number" and zAttr >= 150 then
		return 44
	end
	return 18
end

local function updateFragileWallVisual(entry: FragileWallSign, ballDiameterStuds: number): ()
	local passable = ballDiameterStuds >= entry.thresholdStuds
	if entry.lastPassable == passable then
		return
	end
	entry.lastPassable = passable

	if passable then
		entry.card.BackgroundColor3 = TOKENS.SURFACE_GREEN
		entry.stroke.Color = TOKENS.INK_GREEN
		entry.titleLabel.TextColor3 = TOKENS.INK_GREEN
		entry.titleLabel.Text = "可撞破! 冲!"
		entry.subLabel.TextColor3 = TOKENS.INK_GREEN
		entry.subLabel.Text = string.format("REQ %.0f st · READY", entry.thresholdStuds)
	else
		entry.card.BackgroundColor3 = TOKENS.SURFACE_ROSE
		entry.stroke.Color = TOKENS.INK_ROSE
		entry.titleLabel.TextColor3 = TOKENS.INK_ROSE
		entry.titleLabel.Text = string.format("需 %.0f st 球径!", entry.thresholdStuds)
		entry.subLabel.TextColor3 = TOKENS.INK_SLATE
		entry.subLabel.Text = "SMASH WALL"
	end
end

local function attachFragileWallSign(wallInst: Instance): ()
	if _fragileWallSigns[wallInst] ~= nil then
		return
	end
	local adornee = resolveTargetAdornee(wallInst)
	if adornee == nil then
		return
	end

	-- Remove legacy whitebox label if present so 400-stud signage is crisp
	local legacy = adornee:FindFirstChild("WhiteboxLabel")
	if legacy ~= nil and legacy:IsA("BillboardGui") then
		legacy.Enabled = false
	end

	local bb = Instance.new("BillboardGui")
	bb.Name = "FragileWallSignage"
	bb.Adornee = adornee
	bb.Size = UDim2.fromScale(16, 4.5)
	bb.StudsOffset = Vector3.new(0, adornee.Size.Y * 0.5 + 4.5, 0)
	bb.MaxDistance = WorldSignageController.FRAGILE_WALL_MAX_DISTANCE
	bb.AlwaysOnTop = false
	bb.ResetOnSpawn = false
	bb.Parent = adornee
	ToyBoxStyleSheet.ApplyStyleLink(bb)

	local card = Instance.new("Frame")
	card.Name = "SignCard"
	card.Size = UDim2.fromScale(1, 1)
	card.BackgroundColor3 = TOKENS.SURFACE_ROSE
	card.BorderSizePixel = 0
	card.Parent = bb
	card:AddTag("ToyBoxSignageCard")

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 14)
	corner.Parent = card

	local stroke = Instance.new("UIStroke")
	stroke.Color = TOKENS.INK_ROSE
	stroke.Thickness = 3
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = card

	local title = Instance.new("TextLabel")
	title.Name = "Title"
	title.Size = UDim2.new(1, -12, 0.62, 0)
	title.Position = UDim2.fromOffset(6, 4)
	title.BackgroundTransparency = 1
	title.FontFace = TOKENS.FONT_BODY
	title.TextScaled = true
	title.TextColor3 = TOKENS.INK_ROSE
	title.Text = ""
	title.Parent = card

	local sub = Instance.new("TextLabel")
	sub.Name = "Subtitle"
	sub.Size = UDim2.new(1, -12, 0.3, 0)
	sub.Position = UDim2.new(0, 6, 0.66, 0)
	sub.BackgroundTransparency = 1
	sub.FontFace = TOKENS.FONT_DISPLAY
	sub.TextScaled = true
	sub.TextColor3 = TOKENS.INK_SLATE
	sub.Text = ""
	sub.Parent = card

	local entry: FragileWallSign = {
		instance = wallInst,
		thresholdStuds = extractThresholdStuds(wallInst),
		card = card,
		stroke = stroke,
		titleLabel = title,
		subLabel = sub,
		lastPassable = nil,
	}
	_fragileWallSigns[wallInst] = entry

	local localPlayer = Players.LocalPlayer
	local curDiam = if localPlayer ~= nil
		then (localPlayer:GetAttribute("SnowballDiameterStuds") :: number?) or 4.8
		else 4.8
	updateFragileWallVisual(entry, curDiam)
end

local function detachFragileWallSign(wallInst: Instance): ()
	local entry = _fragileWallSigns[wallInst]
	if entry == nil then
		return
	end
	if entry.card.Parent ~= nil then
		entry.card.Parent:Destroy()
	end
	_fragileWallSigns[wallInst] = nil
end

local function resolveStartArchBannerPart(archInst: Instance): BasePart?
	if archInst:IsA("BasePart") then
		return archInst
	end
	if archInst:IsA("Model") then
		local bestPart: BasePart? = nil
		local bestScore = -1
		for _, desc in ipairs(archInst:GetDescendants()) do
			if desc:IsA("BasePart") then
				-- Prefer top horizontal banner / crossbeam (wide X and high Y)
				local score = desc.Size.X * 2 + desc.Position.Y
				if score > bestScore then
					bestScore = score
					bestPart = desc
				end
			end
		end
		if bestPart ~= nil then
			return bestPart
		end
		if archInst.PrimaryPart ~= nil then
			return archInst.PrimaryPart
		end
		return archInst:FindFirstChildWhichIsA("BasePart", true)
	end
	return nil
end

local function updateStartArchColors(worldId: string): ()
	_currentWorldId = worldId
	local worldDef = WorldConfig.WORLDS[worldId]
	local badgeMeta = ToyBoxFormatters.getWorldBadgeMeta(worldId)
	local accentColor = if worldDef ~= nil and typeof(worldDef.accentColorHex) == "string"
		then Color3.fromHex(worldDef.accentColorHex)
		else badgeMeta.borderColor

	for idx = #_startArchSigns, 1, -1 do
		local arch = _startArchSigns[idx]
		if arch.surfaceGui.Parent == nil then
			table.remove(_startArchSigns, idx)
		else
			arch.stroke.Color = accentColor
			arch.accentStrip.BackgroundColor3 = accentColor
			arch.titleLabel.TextColor3 = badgeMeta.inkColor
			arch.titleLabel.Text = badgeMeta.signTitle
			arch.subLabel.Text = string.format("START GATE | %s", string.upper(worldId))
			if arch.bbStroke ~= nil then
				arch.bbStroke.Color = accentColor
			end
			if arch.bbTitleLabel ~= nil then
				arch.bbTitleLabel.TextColor3 = badgeMeta.inkColor
				arch.bbTitleLabel.Text = string.format("%s | START", badgeMeta.signTitle)
			end
		end
	end
end

local function isStartArchInstance(inst: Instance): boolean
	if inst:GetAttribute("IsStartArch") == true then
		return true
	end
	local lowerName = string.lower(inst.Name)
	return string.find(lowerName, "start_arch", 1, true) ~= nil
		or string.find(lowerName, "startarch", 1, true) ~= nil
		or string.find(lowerName, "startgate", 1, true) ~= nil
end

local function attachStartArchSurfaceGui(archInst: Instance): ()
	local adornee = resolveStartArchBannerPart(archInst)
	if adornee == nil then
		return
	end
	if adornee:FindFirstChild("StartArchWorldSign") ~= nil then
		return
	end

	local sg = Instance.new("SurfaceGui")
	sg.Name = "StartArchWorldSign"
	sg.Adornee = adornee
	sg.Face = Enum.NormalId.Back
	sg.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	sg.PixelsPerStud = 32
	sg.AlwaysOnTop = false
	sg.ResetOnSpawn = false
	sg.Parent = adornee
	ToyBoxStyleSheet.ApplyStyleLink(sg)

	local card = Instance.new("Frame")
	card.Name = "CreamArchPlate"
	card.Size = UDim2.fromScale(1, 1)
	card.BackgroundColor3 = TOKENS.SURFACE_CREAM
	card.BorderSizePixel = 0
	card.Parent = sg
	card:AddTag("ToyBoxSignageCard")

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 16)
	corner.Parent = card

	local stroke = Instance.new("UIStroke")
	stroke.Color = TOKENS.INK_SKY
	stroke.Thickness = 4
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = card

	local accentStrip = Instance.new("Frame")
	accentStrip.Name = "WorldAccentStrip"
	accentStrip.Size = UDim2.new(1, 0, 0, 14)
	accentStrip.Position = UDim2.fromOffset(0, 0)
	accentStrip.BackgroundColor3 = TOKENS.GRAD_BLUE_BOT
	accentStrip.BorderSizePixel = 0
	accentStrip.Parent = card

	local title = Instance.new("TextLabel")
	title.Name = "WorldTitle"
	title.Size = UDim2.new(1, -24, 0.52, 0)
	title.Position = UDim2.new(0, 12, 0.16, 0)
	title.BackgroundTransparency = 1
	title.FontFace = TOKENS.FONT_DISPLAY
	title.TextScaled = true
	title.TextColor3 = TOKENS.INK_SKY
	title.Text = "W1 ARCTIC SLOPES"
	title.Parent = card

	local sub = Instance.new("TextLabel")
	sub.Name = "WorldSub"
	sub.Size = UDim2.new(1, -24, 0.24, 0)
	sub.Position = UDim2.new(0, 12, 0.7, 0)
	sub.BackgroundTransparency = 1
	sub.FontFace = TOKENS.FONT_BODY
	sub.TextScaled = true
	sub.TextColor3 = TOKENS.INK_AMBER
	sub.Text = "START GATE | W1"
	sub.Parent = card

	-- Overhead world-scaled BillboardGui ensures crisp legibility without overlapping HUD at spawn
	local bb = Instance.new("BillboardGui")
	bb.Name = "StartArchBillboard"
	bb.Adornee = adornee
	bb.Size = UDim2.fromScale(20, 4.5)
	bb.StudsOffset = Vector3.new(0, 14, 0)
	bb.MaxDistance = 150
	bb.AlwaysOnTop = false
	bb.ResetOnSpawn = false
	bb.Parent = adornee
	ToyBoxStyleSheet.ApplyStyleLink(bb)

	local bbCard = Instance.new("Frame")
	bbCard.Size = UDim2.fromScale(1, 1)
	bbCard.BackgroundColor3 = TOKENS.SURFACE_CREAM
	bbCard.BorderSizePixel = 0
	bbCard.Parent = bb
	bbCard:AddTag("ToyBoxSignageCard")
	local bbCorner = Instance.new("UICorner")
	bbCorner.CornerRadius = TOKENS.RADIUS_PILL
	bbCorner.Parent = bbCard
	local bbStroke = Instance.new("UIStroke")
	bbStroke.Color = TOKENS.INK_SKY
	bbStroke.Thickness = 3
	bbStroke.Parent = bbCard
	local bbTitle = Instance.new("TextLabel")
	bbTitle.Size = UDim2.new(1, -20, 1, -8)
	bbTitle.Position = UDim2.fromOffset(10, 4)
	bbTitle.BackgroundTransparency = 1
	bbTitle.FontFace = TOKENS.FONT_DISPLAY
	bbTitle.TextScaled = true
	bbTitle.TextColor3 = TOKENS.INK_SKY
	bbTitle.Text = "W1 ARCTIC SLOPES | START"
	bbTitle.Parent = bbCard

	table.insert(_startArchSigns, {
		surfaceGui = sg,
		billboardGui = bb,
		card = card,
		stroke = stroke,
		titleLabel = title,
		subLabel = sub,
		accentStrip = accentStrip,
		bbCard = bbCard,
		bbStroke = bbStroke,
		bbTitleLabel = bbTitle,
	})
	updateStartArchColors(_currentWorldId)
end

local function createCapsuleBillboard(
	adornee: BasePart,
	heightOffset: number,
	labelText: string,
	strokeColor: Color3,
	maxDistance: number,
	policyZone: string?
): ()
	if adornee:FindFirstChild("ToyBoxCapsuleSign") ~= nil then
		return
	end

	local bb = Instance.new("BillboardGui")
	bb.Name = "ToyBoxCapsuleSign"
	bb.Adornee = adornee
	bb.Size = UDim2.fromScale(9.5, 2.6)
	bb.StudsOffset = Vector3.new(0, heightOffset, 0)
	bb.MaxDistance = maxDistance
	bb.AlwaysOnTop = false
	bb.ResetOnSpawn = false
	bb.Parent = adornee
	ToyBoxStyleSheet.ApplyStyleLink(bb)

	local card = Instance.new("Frame")
	card.Size = UDim2.fromScale(1, 1)
	card.BackgroundColor3 = TOKENS.SURFACE_CREAM
	card.BorderSizePixel = 0
	card.Parent = bb
	card:AddTag("ToyBoxSignageCard")

	local corner = Instance.new("UICorner")
	corner.CornerRadius = TOKENS.RADIUS_PILL
	corner.Parent = card

	local stroke = Instance.new("UIStroke")
	stroke.Color = strokeColor
	stroke.Thickness = 2.5
	stroke.Parent = card

	local textLabel = Instance.new("TextLabel")
	textLabel.Size = UDim2.new(1, -14, 1, -6)
	textLabel.Position = UDim2.fromOffset(7, 3)
	textLabel.BackgroundTransparency = 1
	textLabel.FontFace = TOKENS.FONT_DISPLAY
	textLabel.TextScaled = true
	textLabel.TextColor3 = strokeColor
	textLabel.Text = labelText
	textLabel.Parent = card

	-- Route NW-A / NW-B policy-sensitive stalls through PolicyVisualGate
	if
		policyZone == "NW-A"
		or policyZone == "NW-B"
		or policyZone == "NW_A"
		or policyZone == "NW_B"
	then
		PolicyVisualGate.RegisterSignageLabel(textLabel, "FREE TICKETS", labelText)
	end
end

local function ensureStallCapsuleSign(stallInst: Instance): ()
	local adornee = resolveTargetAdornee(stallInst)
	if adornee == nil then
		return
	end

	local meta = STALL_SIGN_META[stallInst.Name]
	local signWordAttr = stallInst:GetAttribute("SignWord")
	local rawWord = if typeof(signWordAttr) == "string" and #signWordAttr > 0
		then signWordAttr
		elseif meta ~= nil then meta.signWord
		else nil
	if rawWord == nil then
		return
	end

	local labelText = string.upper(rawWord)
	local policyZoneAttr = stallInst:GetAttribute("PolicyZone")
	local policyZone: string? = if typeof(policyZoneAttr) == "string"
		then policyZoneAttr
		elseif meta ~= nil then meta.policyZone
		else nil
	local strokeColor = if meta ~= nil then meta.accentColor else TOKENS.INK_AMBER

	local topOffset = adornee.Size.Y * 0.5 + 3.6
	if stallInst:IsA("Model") then
		local cf, size = stallInst:GetBoundingBox()
		local modelTopY = cf.Position.Y + size.Y * 0.5
		topOffset = math.max(3.6, (modelTopY - adornee.Position.Y) + 2.6)
	end

	createCapsuleBillboard(adornee, topOffset, labelText, strokeColor, 96, policyZone)
end

local function resolvePadActionSpec(padInst: Instance): PadActionSpec?
	local modalAttr = padInst:GetAttribute("ModalId")
	if typeof(modalAttr) == "string" and #modalAttr > 0 then
		return {
			modal = modalAttr,
			focusId = padInst:GetAttribute("FocusId") :: string?,
		}
	end
	local known = PAD_ACTION_META[padInst.Name]
	if known ~= nil then
		return known
	end
	local upper = string.upper(padInst.Name)
	if string.find(upper, "NW_A", 1, true) ~= nil then
		return PAD_ACTION_META.HUB_STEP_NW_A
	elseif string.find(upper, "NW_B", 1, true) ~= nil then
		return PAD_ACTION_META.HUB_STEP_NW_B
	elseif string.find(upper, "STEP_L1", 1, true) ~= nil then
		return PAD_ACTION_META.YARD_ARM0_STEP_L1
	elseif string.find(upper, "STEP_L2", 1, true) ~= nil then
		return PAD_ACTION_META.YARD_ARM0_STEP_L2
	elseif string.find(upper, "STEP_L3", 1, true) ~= nil then
		return PAD_ACTION_META.YARD_ARM0_STEP_L3
	elseif string.find(upper, "STEP_L4", 1, true) ~= nil then
		return PAD_ACTION_META.YARD_ARM0_STEP_L4
	elseif string.find(upper, "STEP_R1", 1, true) ~= nil then
		return PAD_ACTION_META.YARD_ARM0_STEP_R1
	elseif string.find(upper, "STEP_R2", 1, true) ~= nil then
		return PAD_ACTION_META.YARD_ARM0_STEP_R2
	elseif string.find(upper, "STEP_R3", 1, true) ~= nil then
		return PAD_ACTION_META.YARD_ARM0_STEP_R3
	end
	return nil
end

local function attachStepPad(padInst: Instance): ()
	if _stepPads[padInst] ~= nil then
		return
	end
	local part = resolveTargetAdornee(padInst)
	if part == nil then
		return
	end
	local spec = resolvePadActionSpec(padInst)
	if spec == nil then
		return
	end

	local enterRadius = math.max(3.6, math.min(part.Size.X, part.Size.Z) * 0.55)
	_stepPads[padInst] = {
		instance = padInst,
		part = part,
		enterRadius = enterRadius,
		exitRadius = enterRadius + 4.5,
		spec = spec,
	}

	if spec.padSignWord ~= nil then
		createCapsuleBillboard(
			part,
			3.6,
			spec.padSignWord,
			spec.accentColor or TOKENS.INK_SKY,
			96,
			spec.policyZone
		)
	end
end

local function detachStepPad(padInst: Instance): ()
	if _activePad == padInst then
		_activePad = nil
	end
	_stepPads[padInst] = nil
	_padCooldownUntil[padInst] = nil
end

local function pollStepPads(now: number): ()
	local lp = Players.LocalPlayer
	if lp == nil then
		return
	end
	local character = lp.Character
	local root = if character ~= nil
		then (character:FindFirstChild("HumanoidRootPart") or character.PrimaryPart)
		else nil
	if root == nil or not root:IsA("BasePart") then
		_activePad = nil
		return
	end
	local rootPos = root.Position

	if _activePad ~= nil then
		local activeEntry = _stepPads[_activePad]
		if activeEntry == nil or activeEntry.part.Parent == nil then
			_activePad = nil
		else
			local padPos = activeEntry.part.Position
			local dx = rootPos.X - padPos.X
			local dz = rootPos.Z - padPos.Z
			local dy = math.abs(rootPos.Y - padPos.Y)
			if
				(dx * dx + dz * dz) > (activeEntry.exitRadius * activeEntry.exitRadius)
				or dy > 10.0
			then
				_padCooldownUntil[_activePad] = now + 0.8
				_activePad = nil
			end
		end
		return
	end

	if lp:GetAttribute("LocomotionMode") == "rolling" then
		return
	end

	for padInst, entry in pairs(_stepPads) do
		if entry.part.Parent ~= nil and now >= (_padCooldownUntil[padInst] or 0) then
			local padPos = entry.part.Position
			local dx = rootPos.X - padPos.X
			local dz = rootPos.Z - padPos.Z
			local dy = math.abs(rootPos.Y - padPos.Y)
			if (dx * dx + dz * dz) <= (entry.enterRadius * entry.enterRadius) and dy <= 10.0 then
				_activePad = padInst
				_padCooldownUntil[padInst] = now + 1.5
				if entry.spec.cashoutOrPets then
					HudController.TriggerCashoutOrPets()
				else
					HudController.OpenModal(entry.spec.modal, entry.spec.focusId)
				end
				break
			end
		end
	end
end

local function attachLandmarkSigns(): ()
	local hub = Workspace:FindFirstChild("Hub")
	if hub ~= nil then
		local fountain = hub:FindFirstChild("HUB_FOUNTAIN_CENTER", true)
		if fountain ~= nil then
			local adornee = resolveTargetAdornee(fountain)
			if adornee ~= nil then
				createCapsuleBillboard(adornee, 16, "CANDY FOUNTAIN", TOKENS.INK_SKY, 180, nil)
			end
		end
	end

	for _, portal in ipairs(CollectionService:GetTagged(AssetContract.TAGS.TELEPORT_PORTAL)) do
		local adornee = resolveTargetAdornee(portal)
		if adornee ~= nil then
			createCapsuleBillboard(adornee, 12, "NEXT WORLD", TOKENS.INK_PURPLE, 260, nil)
		end
	end

	local armsFolder = Workspace:FindFirstChild("ArmsFolder")
	if armsFolder ~= nil then
		for _, desc in ipairs(armsFolder:GetDescendants()) do
			if desc.Name == "YARD_ARM0_WISH_TREE" then
				local adornee = resolveTargetAdornee(desc)
				if adornee ~= nil then
					createCapsuleBillboard(adornee, 14, "WISH TREE", TOKENS.INK_GREEN, 140, nil)
				end
			end
		end
	end
end

local function scanExistingWorldSignage(): ()
	for _, wall in ipairs(CollectionService:GetTagged(AssetContract.TAGS.FRAGILE_WALL)) do
		attachFragileWallSign(wall)
	end

	for _, stall in ipairs(CollectionService:GetTagged(AssetContract.TAGS.STREET_STALL)) do
		ensureStallCapsuleSign(stall)
	end

	for _, pad in ipairs(CollectionService:GetTagged(AssetContract.TAGS.STEP_ON_PAD)) do
		attachStepPad(pad)
	end

	local armsFolder = Workspace:FindFirstChild("ArmsFolder")
	if armsFolder ~= nil then
		for _, desc in ipairs(armsFolder:GetDescendants()) do
			if isStartArchInstance(desc) then
				attachStartArchSurfaceGui(desc)
			end
		end
	end

	attachLandmarkSigns()
end

function WorldSignageController.SetActiveWorld(worldId: string): ()
	if worldId == _currentWorldId then
		return
	end
	updateStartArchColors(worldId)
end

function WorldSignageController.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
end

function WorldSignageController.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		WorldSignageController.Init()
	end
	_started = true

	scanExistingWorldSignage()

	_janitor:Add(
		CollectionService:GetInstanceAddedSignal(AssetContract.TAGS.FRAGILE_WALL)
			:Connect(attachFragileWallSign),
		"Disconnect",
		"FragileWallAdded"
	)
	_janitor:Add(
		CollectionService:GetInstanceRemovedSignal(AssetContract.TAGS.FRAGILE_WALL)
			:Connect(detachFragileWallSign),
		"Disconnect",
		"FragileWallRemoved"
	)
	_janitor:Add(
		CollectionService:GetInstanceAddedSignal(AssetContract.TAGS.STREET_STALL)
			:Connect(ensureStallCapsuleSign),
		"Disconnect",
		"StallAdded"
	)
	_janitor:Add(
		CollectionService:GetInstanceAddedSignal(AssetContract.TAGS.STEP_ON_PAD)
			:Connect(attachStepPad),
		"Disconnect",
		"StepPadAdded"
	)
	_janitor:Add(
		CollectionService:GetInstanceRemovedSignal(AssetContract.TAGS.STEP_ON_PAD)
			:Connect(detachStepPad),
		"Disconnect",
		"StepPadRemoved"
	)

	local armsFolder = Workspace:FindFirstChild("ArmsFolder")
	if armsFolder ~= nil then
		_janitor:Add(
			armsFolder.DescendantAdded:Connect(function(desc: Instance)
				if isStartArchInstance(desc) then
					attachStartArchSurfaceGui(desc)
				elseif desc.Name == "YARD_ARM0_WISH_TREE" then
					local adornee = resolveTargetAdornee(desc)
					if adornee ~= nil then
						createCapsuleBillboard(adornee, 14, "WISH TREE", TOKENS.INK_GREEN, 140, nil)
					end
				end
			end),
			"Disconnect",
			"ArmsArchAdded"
		)
	end

	local localPlayer = Players.LocalPlayer
	if localPlayer ~= nil then
		local initialWorld = localPlayer:GetAttribute("ActiveWorldId")
			or localPlayer:GetAttribute("CurrentWorld")
		if typeof(initialWorld) == "string" then
			updateStartArchColors(initialWorld)
		end
		_janitor:Add(
			localPlayer:GetAttributeChangedSignal("CurrentWorld"):Connect(function()
				local w = localPlayer:GetAttribute("CurrentWorld")
				if typeof(w) == "string" then
					WorldSignageController.SetActiveWorld(w)
				end
			end),
			"Disconnect",
			"WorldAttrConn"
		)
		_janitor:Add(
			localPlayer:GetAttributeChangedSignal("ActiveWorldId"):Connect(function()
				local w = localPlayer:GetAttribute("ActiveWorldId")
				if typeof(w) == "string" then
					WorldSignageController.SetActiveWorld(w)
				end
			end),
			"Disconnect",
			"ActiveWorldAttrConn"
		)
	end

	-- Poll snowball diameter & StepOnPad proximity at 10 Hz
	_janitor:Add(
		RunService.Heartbeat:Connect(function()
			local now = os.clock()
			if now - _lastPollClock < 0.1 then
				return
			end
			_lastPollClock = now
			local lp = Players.LocalPlayer
			local diamStuds = 4.8
			if lp ~= nil then
				local sAttr = lp:GetAttribute("SnowballDiameterStuds")
				local mAttr = lp:GetAttribute("SnowballDiameterMeters")
				if typeof(sAttr) == "number" then
					diamStuds = sAttr
				elseif typeof(mAttr) == "number" then
					diamStuds = mAttr * 4
				end
			end
			for _, entry in pairs(_fragileWallSigns) do
				updateFragileWallVisual(entry, diamStuds)
			end
			pollStepPads(now)
		end),
		"Disconnect",
		"WallSignPollConn"
	)
end

function WorldSignageController.Destroy(): ()
	_janitor:Cleanup()
	_fragileWallSigns = {}
	_startArchSigns = {}
	_stepPads = {}
	_activePad = nil
	_padCooldownUntil = {}
	_initialized = false
	_started = false
end

return WorldSignageController
