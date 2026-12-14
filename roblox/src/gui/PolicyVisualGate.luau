--!strict
-- Fail-Safe 2D/3D PolicyService Compliance Gate (V6.6)
-- Hard invariant: Defaults to RESTRICTED (arePaidRandomItemsRestricted = true) until server
-- sends NetContract.S2C.PolicySnapshot. Hides 29/249 R$ wheel & limited-crate odds in 2D UI
-- and swaps 3D Hub NW-A / NW-B signage to "FREE TICKETS" when restricted.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local dynamicRequire: (any) -> any = require
local Packages = ReplicatedStorage:WaitForChild("Packages")
local Janitor = dynamicRequire(Packages:WaitForChild("Janitor"))
local NetContract =
	dynamicRequire(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("NetContract"))

type JanitorLike = {
	Add: <T>(self: JanitorLike, object: T, methodName: (boolean | string)?, index: any?) -> T,
	Cleanup: (self: JanitorLike) -> (),
	Destroy: (self: JanitorLike) -> (),
}

export type PolicySnapshotPayload = {
	arePaidRandomItemsRestricted: boolean,
	isSubjectToChinaPolicies: boolean?,
	allowedExternalLinkReferences: { string }?,
	isFallbackRestricted: boolean?,
}

type SignageBinding = {
	label: TextLabel,
	restrictedText: string,
	unrestrictedText: string,
}

type GuiVisibilityBinding = {
	target: GuiObject,
	showWhenRestricted: boolean,
}

local PolicyVisualGate = {}

PolicyVisualGate.Name = "PolicyVisualGate"

local _initialized = false
local _started = false
local _janitor: JanitorLike = Janitor.new()

-- Fail-safe restricted default: never flash paid-random UI before PolicySnapshot arrives
local _isPaidRandomRestricted = true
local _isSubjectToChinaPolicies = false
local _hasServerSnapshot = false

local _visibilityBindings: { GuiVisibilityBinding } = {}
local _signageBindings: { SignageBinding } = {}
local _policyListeners: { (restricted: boolean) -> () } = {}

local function isRestrictedSignNode(inst: Instance): (boolean, string)
	local zoneTag = inst:GetAttribute("PolicyZone")
	if zoneTag == "NW-A" or zoneTag == "NW_A" then
		return true, "LIMITED"
	end
	if zoneTag == "NW-B" or zoneTag == "NW_B" then
		return true, "29 R$ WHEEL"
	end

	local upperName = string.upper(inst.Name)
	if
		string.find(upperName, "NW%-A", 1, false) ~= nil
		or string.find(upperName, "NW_A", 1, true) ~= nil
		or string.find(upperName, "LIMITED", 1, true) ~= nil
	then
		return true, "LIMITED"
	end
	if
		string.find(upperName, "NW%-B", 1, false) ~= nil
		or string.find(upperName, "NW_B", 1, true) ~= nil
		or string.find(upperName, "WHEEL", 1, true) ~= nil
	then
		return true, "29 R$ WHEEL"
	end
	return false, ""
end

local function applyAllGates(): ()
	local restricted = _isPaidRandomRestricted

	for idx = #_visibilityBindings, 1, -1 do
		local binding = _visibilityBindings[idx]
		if binding.target.Parent == nil then
			table.remove(_visibilityBindings, idx)
		else
			binding.target.Visible = if binding.showWhenRestricted
				then restricted
				else not restricted
		end
	end

	for idx = #_signageBindings, 1, -1 do
		local binding = _signageBindings[idx]
		if binding.label.Parent == nil then
			table.remove(_signageBindings, idx)
		else
			binding.label.Text = if restricted
				then binding.restrictedText
				else binding.unrestrictedText
		end
	end

	for _, listener in ipairs(_policyListeners) do
		task.spawn(listener, restricted)
	end
end

local function scanHubPolicySignage(hubFolder: Instance): ()
	for _, desc in ipairs(hubFolder:GetDescendants()) do
		if desc:IsA("TextLabel") then
			local ancestorModel = desc:FindFirstAncestorWhichIsA("Model")
			local checkTarget: Instance = ancestorModel or desc
			local matched, defaultUnrestricted = isRestrictedSignNode(checkTarget)
			if matched then
				local customUnrestricted = checkTarget:GetAttribute("UnrestrictedSignText")
				local unrestrictedText = if typeof(customUnrestricted) == "string"
						and #customUnrestricted > 0
					then customUnrestricted
					else defaultUnrestricted
				PolicyVisualGate.RegisterSignageLabel(desc, "FREE TICKETS", unrestrictedText)
			end
		end
	end
end

function PolicyVisualGate.IsPaidRandomRestricted(): boolean
	return _isPaidRandomRestricted
end

function PolicyVisualGate.IsSubjectToChinaPolicies(): boolean
	return _isSubjectToChinaPolicies
end

function PolicyVisualGate.HasServerSnapshot(): boolean
	return _hasServerSnapshot
end

function PolicyVisualGate.RegisterPaidRandomGui(target: GuiObject, showWhenRestricted: boolean?): ()
	local entry: GuiVisibilityBinding = {
		target = target,
		showWhenRestricted = showWhenRestricted == true,
	}
	table.insert(_visibilityBindings, entry)
	target.Visible = if entry.showWhenRestricted
		then _isPaidRandomRestricted
		else not _isPaidRandomRestricted
end

function PolicyVisualGate.RegisterSignageLabel(
	label: TextLabel,
	restrictedText: string?,
	unrestrictedText: string?
): ()
	local rText = restrictedText or "FREE TICKETS"
	local uText = unrestrictedText or label.Text

	for _, existing in ipairs(_signageBindings) do
		if existing.label == label then
			existing.restrictedText = rText
			existing.unrestrictedText = uText
			label.Text = if _isPaidRandomRestricted then rText else uText
			return
		end
	end

	table.insert(_signageBindings, {
		label = label,
		restrictedText = rText,
		unrestrictedText = uText,
	})
	label.Text = if _isPaidRandomRestricted then rText else uText
end

function PolicyVisualGate.OnPolicyChanged(callback: (restricted: boolean) -> ()): () -> ()
	table.insert(_policyListeners, callback)
	return function()
		local idx = table.find(_policyListeners, callback)
		if idx ~= nil then
			table.remove(_policyListeners, idx)
		end
	end
end

function PolicyVisualGate.ApplyServerSnapshot(payload: any): ()
	if typeof(payload) ~= "table" then
		-- Fail-safe restricted on malformed payload
		_isPaidRandomRestricted = true
		_hasServerSnapshot = false
		applyAllGates()
		return
	end

	local restrictedFlag = payload.arePaidRandomItemsRestricted
	if typeof(restrictedFlag) ~= "boolean" then
		_isPaidRandomRestricted = true
	else
		_isPaidRandomRestricted = restrictedFlag
	end

	_isSubjectToChinaPolicies = payload.isSubjectToChinaPolicies == true
	_hasServerSnapshot = true
	applyAllGates()
end

local function bindPolicyRemote(remote: Instance): ()
	if not remote:IsA("RemoteEvent") then
		return
	end
	_janitor:Add(
		remote.OnClientEvent:Connect(function(payload: any)
			PolicyVisualGate.ApplyServerSnapshot(payload)
		end),
		"Disconnect",
		"PolicySnapshotConn"
	)
end

function PolicyVisualGate.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	_isPaidRandomRestricted = true
	_hasServerSnapshot = false
end

function PolicyVisualGate.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		PolicyVisualGate.Init()
	end
	_started = true

	-- Bind S2C.PolicySnapshot RemoteEvent when available (non-blocking WaitForChild)
	local remotesFolder = ReplicatedStorage:FindFirstChild("Remotes")
	if remotesFolder ~= nil then
		local existing = remotesFolder:FindFirstChild(NetContract.S2C.PolicySnapshot)
		if existing ~= nil then
			bindPolicyRemote(existing)
		end
		_janitor:Add(
			remotesFolder.ChildAdded:Connect(function(child: Instance)
				if child.Name == NetContract.S2C.PolicySnapshot then
					bindPolicyRemote(child)
				end
			end),
			"Disconnect",
			"RemotesChildConn"
		)
	end

	task.spawn(function()
		local remotes = ReplicatedStorage:WaitForChild("Remotes", 15)
		if remotes == nil or not _started then
			return
		end
		local policyRemote = remotes:WaitForChild(NetContract.S2C.PolicySnapshot, 10)
		if policyRemote ~= nil and _started then
			bindPolicyRemote(policyRemote)
		end
	end)

	-- Auto-watch Workspace.Hub for 3D NW-A / NW-B stall signage
	local hubFolder = Workspace:FindFirstChild("Hub")
	if hubFolder ~= nil then
		scanHubPolicySignage(hubFolder)
		_janitor:Add(
			hubFolder.DescendantAdded:Connect(function(desc: Instance)
				if desc:IsA("TextLabel") then
					task.defer(function()
						if desc.Parent ~= nil then
							scanHubPolicySignage(hubFolder)
						end
					end)
				end
			end),
			"Disconnect",
			"HubDescConn"
		)
	end

	applyAllGates()
end

function PolicyVisualGate.Destroy(): ()
	_janitor:Cleanup()
	_visibilityBindings = {}
	_signageBindings = {}
	_policyListeners = {}
	_isPaidRandomRestricted = true
	_hasServerSnapshot = false
	_initialized = false
	_started = false
end

return PolicyVisualGate
