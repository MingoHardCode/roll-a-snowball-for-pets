--!strict
-- Modern Toy-Box shared color tokens, compact number formatters, and world/rarity metadata.
-- Zero Instance side effects; safe to share across HUD, Drawer, PolicyVisualGate, and 3D Signage.

export type WorldBadgeMeta = {
	shortLabel: string,
	hudLabel: string,
	signTitle: string,
	bgColor: Color3,
	borderColor: Color3,
	inkColor: Color3,
	isFloatingIsland: boolean,
}

export type RarityStyle = {
	label: string,
	bgColor: Color3,
	inkColor: Color3,
}

local ToyBoxFormatters = {}

ToyBoxFormatters.TOKENS = table.freeze({
	-- Light Ice-White / Cream Surfaces (Zero Dark Slate #0F172A/#1E293B card bodies)
	SURFACE_CARD = Color3.fromHex("#FFFFFF"),
	SURFACE_ICE = Color3.fromHex("#F0F9FF"),
	SURFACE_CREAM = Color3.fromHex("#FFFDF7"),
	SURFACE_GREEN = Color3.fromHex("#F0FDF4"),
	SURFACE_PURPLE = Color3.fromHex("#FAF5FF"),
	SURFACE_ROSE = Color3.fromHex("#FFF1F2"),
	SURFACE_AMBER = Color3.fromHex("#FFFBEB"),

	-- Hue-Matched Deep Ink Strokes & Typography
	INK_SKY = Color3.fromHex("#075985"),
	INK_GREEN = Color3.fromHex("#166534"),
	INK_AMBER = Color3.fromHex("#92400E"),
	INK_ROSE = Color3.fromHex("#9F1239"),
	INK_PURPLE = Color3.fromHex("#581C87"),
	INK_NAVY = Color3.fromHex("#1E3A8A"),
	INK_SLATE = Color3.fromHex("#334155"),
	INK_MUTED = Color3.fromHex("#64748B"),
	INK_WHITE = Color3.fromHex("#FFFFFF"),

	-- Candy Vivid Header / Button Gradients & Extruded Bottom Lips
	GRAD_GREEN_TOP = Color3.fromHex("#4ADE80"),
	GRAD_GREEN_BOT = Color3.fromHex("#16A34A"),
	LIP_GREEN = Color3.fromHex("#15803D"),

	GRAD_BLUE_TOP = Color3.fromHex("#38BDF8"),
	GRAD_BLUE_BOT = Color3.fromHex("#0284C7"),
	LIP_SKY = Color3.fromHex("#0369A1"),

	GRAD_GOLD_TOP = Color3.fromHex("#FDE047"),
	GRAD_GOLD_BOT = Color3.fromHex("#F59E0B"),
	LIP_AMBER = Color3.fromHex("#B45309"),

	GRAD_PURPLE_TOP = Color3.fromHex("#C084FC"),
	GRAD_PURPLE_BOT = Color3.fromHex("#9333EA"),
	LIP_PURPLE = Color3.fromHex("#6B21A8"),

	GRAD_ROSE_TOP = Color3.fromHex("#FB7185"),
	GRAD_ROSE_BOT = Color3.fromHex("#E11D48"),
	LIP_ROSE = Color3.fromHex("#BE123C"),

	LIP_NEUTRAL = Color3.fromHex("#94A3B8"),

	-- Typography & Radii
	FONT_DISPLAY = Font.fromEnum(Enum.Font.FredokaOne),
	FONT_BODY = Font.fromEnum(Enum.Font.SourceSansBold),
	RADIUS_CARD = UDim.new(0, 18),
	RADIUS_BTN = UDim.new(0, 14),
	RADIUS_PILL = UDim.new(0, 999),
	RADIUS_TAG = UDim.new(0, 8),
})

ToyBoxFormatters.RARITY_STYLES = table.freeze({
	common = table.freeze({
		label = "普通",
		bgColor = Color3.fromHex("#E2E8F0"),
		inkColor = Color3.fromHex("#334155"),
	}),
	uncommon = table.freeze({
		label = "优秀",
		bgColor = Color3.fromHex("#86EFAC"),
		inkColor = Color3.fromHex("#166534"),
	}),
	rare = table.freeze({
		label = "稀有",
		bgColor = Color3.fromHex("#7DD3FC"),
		inkColor = Color3.fromHex("#075985"),
	}),
	epic = table.freeze({
		label = "史诗",
		bgColor = Color3.fromHex("#E9D5FF"),
		inkColor = Color3.fromHex("#581C87"),
	}),
	legendary = table.freeze({
		label = "传说",
		bgColor = Color3.fromHex("#FDE68A"),
		inkColor = Color3.fromHex("#92400E"),
	}),
	mythic = table.freeze({
		label = "神话",
		bgColor = Color3.fromHex("#FECDD3"),
		inkColor = Color3.fromHex("#9F1239"),
	}),
})

local WORLD_BADGE_MAP: { [string]: WorldBadgeMeta } = table.freeze({
	w1 = table.freeze({
		shortLabel = "W1 雪坡",
		hudLabel = "W1 极地雪国",
		signTitle = "W1 ARCTIC SLOPES",
		bgColor = Color3.fromHex("#E0F2FE"),
		borderColor = Color3.fromHex("#0284C7"),
		inkColor = Color3.fromHex("#075985"),
		isFloatingIsland = false,
	}),
	w2 = table.freeze({
		shortLabel = "W2 海滩",
		hudLabel = "W2 珊瑚海滩",
		signTitle = "W2 CORAL BEACH",
		bgColor = Color3.fromHex("#FEF3C7"),
		borderColor = Color3.fromHex("#D97706"),
		inkColor = Color3.fromHex("#92400E"),
		isFloatingIsland = true,
	}),
	w3 = table.freeze({
		shortLabel = "W3 赛博",
		hudLabel = "W3 粉彩赛博",
		signTitle = "W3 PASTEL CYBER",
		bgColor = Color3.fromHex("#F3E8FF"),
		borderColor = Color3.fromHex("#9333EA"),
		inkColor = Color3.fromHex("#581C87"),
		isFloatingIsland = true,
	}),
	w4 = table.freeze({
		shortLabel = "W4 新年",
		hudLabel = "W4 庆典新年",
		signTitle = "W4 FESTIVE NEW YEAR",
		bgColor = Color3.fromHex("#FFE4E6"),
		borderColor = Color3.fromHex("#E11D48"),
		inkColor = Color3.fromHex("#9F1239"),
		isFloatingIsland = true,
	}),
	plaza = table.freeze({
		shortLabel = "广场",
		hudLabel = "大厅 · 狂欢广场",
		signTitle = "CENTRAL HUB",
		bgColor = Color3.fromHex("#DCFCE7"),
		borderColor = Color3.fromHex("#16A34A"),
		inkColor = Color3.fromHex("#166534"),
		isFloatingIsland = false,
	}),
})

local COMPACT_UNITS = { "K", "M", "B", "T", "Qa", "Qi" }

local function formatIntegerWithCommas(intVal: number): string
	local raw = string.format("%d", math.floor(intVal))
	local formatted = raw
	while true do
		local nextStr, count = string.gsub(formatted, "^(-?%d+)(%d%d%d)", "%1,%2")
		formatted = nextStr
		if count == 0 then
			break
		end
	end
	return formatted
end

function ToyBoxFormatters.formatCompactNumber(num: number): string
	if num ~= num or num == math.huge or num == -math.huge then
		return "MAX"
	end
	local absVal = math.abs(num)
	if absVal < 1000 then
		if num < 0 then
			return "-" .. formatIntegerWithCommas(math.floor(absVal))
		end
		return formatIntegerWithCommas(math.floor(absVal))
	end

	local unitIdx = 0
	local val = absVal
	while val >= 1000 and unitIdx < #COMPACT_UNITS do
		val /= 1000
		unitIdx += 1
	end

	local sign = if num < 0 then "-" else ""
	local decimals = if val >= 100 then 0 elseif val >= 10 then 1 else 2
	local str = string.format("%." .. tostring(decimals) .. "f", val)
	if decimals > 0 then
		str = string.gsub(str, "%.0+$", "")
		str = string.gsub(str, "(%.%d)0$", "%1")
	end
	return sign .. str .. COMPACT_UNITS[unitIdx]
end

function ToyBoxFormatters.formatMmSs(totalSec: number): string
	local sec = math.max(0, math.ceil(totalSec))
	local m = math.floor(sec / 60)
	local s = sec % 60
	return string.format("%02d:%02d", m, s)
end

function ToyBoxFormatters.formatCountdown(totalSec: number): string
	local sec = math.max(0, math.ceil(totalSec))
	local h = math.floor(sec / 3600)
	local m = math.floor((sec % 3600) / 60)
	local s = sec % 60
	if h > 0 then
		return string.format("%d:%02d:%02d", h, m, s)
	end
	if m > 0 then
		return string.format("%d:%02d", m, s)
	end
	return string.format("%ds", s)
end

function ToyBoxFormatters.getWorldBadgeMeta(worldId: string): WorldBadgeMeta
	local meta = WORLD_BADGE_MAP[worldId]
	if meta ~= nil then
		return meta
	end
	return WORLD_BADGE_MAP.w1
end

export type YardSkinMeta = {
	id: string,
	name: string,
	accentColor: Color3,
	productKey: string?,
}

local YARD_SKIN_MAP: { [string]: YardSkinMeta } = table.freeze({
	default = table.freeze({
		id = "default",
		name = "经典雪国原木",
		accentColor = Color3.fromHex("#0284C7"),
		productKey = nil :: string?,
	}) :: YardSkinMeta,
	arctic_xmas = table.freeze({
		id = "arctic_xmas",
		name = "极地圣诞庭院",
		accentColor = Color3.fromHex("#38BDF8"),
		productKey = "skin_arctic_xmas" :: string?,
	}) :: YardSkinMeta,
	tropical_resort = table.freeze({
		id = "tropical_resort",
		name = "热带度假村",
		accentColor = Color3.fromHex("#F59E0B"),
		productKey = "skin_tropical_resort" :: string?,
	}) :: YardSkinMeta,
	pastel_cyber = table.freeze({
		id = "pastel_cyber",
		name = "粉彩赛博风",
		accentColor = Color3.fromHex("#9333EA"),
		productKey = "skin_pastel_cyber" :: string?,
	}) :: YardSkinMeta,
	festive_newyear = table.freeze({
		id = "festive_newyear",
		name = "金红新春庆典",
		accentColor = Color3.fromHex("#E11D48"),
		productKey = "skin_festive_newyear" :: string?,
	}) :: YardSkinMeta,
})

function ToyBoxFormatters.getYardSkinMeta(skinId: string): YardSkinMeta
	local meta = YARD_SKIN_MAP[skinId]
	if meta ~= nil then
		return meta
	end
	return YARD_SKIN_MAP.default
end

return table.freeze(ToyBoxFormatters)
