--!strict
-- V6.6 Zone A Yard Pet Showcase Controller
-- Renders equipped 0-Humanoid Toy-Box pets on PROP_YARD_01_pet_pedestal slots inside Yard_<armIndex>
-- reading from StateSnapshot / PetsUpdate and Yard_<armIndex>:GetAttribute("EquippedPetIds"),
-- animated at 60 FPS via PetAnimator ("idle" bobbing).

local CollectionService = game:GetService("CollectionService")
local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local dynamicRequire: (any) -> any = require

local Packages = ReplicatedStorage:WaitForChild("Packages")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local ConfigFolder = ReplicatedStorage:WaitForChild("Config")

local JanitorModule = dynamicRequire(Packages:WaitForChild("Janitor"))
local ArmCoordinateUtil = dynamicRequire(Shared:WaitForChild("ArmCoordinateUtil"))
local AssetContract = dynamicRequire(Shared:WaitForChild("AssetContract"))
local NetContract = dynamicRequire(Shared:WaitForChild("NetContract"))

local AssetResolver = require("./AssetResolver")
local PetAnimator = require("./PetAnimator")

type ShowcasePetSpec = {
	speciesId: string,
	mutation: string,
	sizeTier: string,
}

type PedestalEntry = {
	instance: BasePart | Model,
	cframe: CFrame,
	size: Vector3,
	sortY: number,
	sortLat: number,
	sortFwd: number,
	name: string,
}

local STUDS_PER_METER = ArmCoordinateUtil.STUDS_PER_METER

local SIZE_TIER_SCALES: { [string]: number } = table.freeze({
	S = 1.0,
	L = 1.18,
	XL = 1.38,
	Mega = 1.65,
	Titan = 1.95,
})

local YardShowcaseController = {}
YardShowcaseController.Name = "YardShowcaseController"

local _janitor: any = nil
local _initialized = false
local _started = false
local _petConfigMod: any = nil

local _localArmIndex = 0
local _localSnapshotPets: { ShowcasePetSpec } = {}
local _hasSnapshotPets = false

local _showcaseRoot: Folder? = nil
local _renderedModelsByArm: { [number]: { Model } } = {}
local _armWatchJanitors: { [number]: any } = {}
local _pendingRefreshByArm: { [number]: boolean } = {}

local function getOrCreateShowcaseRoot(): Folder
	if _showcaseRoot ~= nil and _showcaseRoot.Parent ~= nil then
		return _showcaseRoot
	end
	local existing = workspace:FindFirstChild("ClientYardShowcase")
	if existing ~= nil and existing:IsA("Folder") then
		_showcaseRoot = existing
		return existing
	end
	local folder = Instance.new("Folder")
	folder.Name = "ClientYardShowcase"
	folder.Parent = workspace
	if _janitor ~= nil then
		_janitor:Add(folder, "Destroy")
	end
	_showcaseRoot = folder
	return folder
end

local function clearArmShowcase(armIndex: number): ()
	local list = _renderedModelsByArm[armIndex]
	if list == nil then
		return
	end
	for i = #list, 1, -1 do
		local model = list[i]
		PetAnimator.Unregister(model)
		model:Destroy()
		list[i] = nil
	end
end

local function parseEquippedPetAttr(rawIdsAttr: any, rawMutsAttr: any): { ShowcasePetSpec }
	local result: { ShowcasePetSpec } = {}
	if typeof(rawIdsAttr) ~= "string" or rawIdsAttr == "" then
		return result
	end

	local muts: { string } = {}
	if typeof(rawMutsAttr) == "string" and rawMutsAttr ~= "" then
		for _, m in ipairs(string.split(rawMutsAttr, ",")) do
			local trimmedMut = string.match(m, "^%s*(.-)%s*$") or "normal"
			table.insert(muts, if trimmedMut ~= "" then trimmedMut else "normal")
		end
	end

	local tokens: { string } = {}
	if string.sub(rawIdsAttr, 1, 1) == "[" then
		local ok, decoded = pcall(HttpService.JSONDecode, HttpService, rawIdsAttr)
		if ok and typeof(decoded) == "table" then
			for _, item in ipairs(decoded :: { any }) do
				if typeof(item) == "string" and item ~= "" then
					table.insert(tokens, item)
				elseif typeof(item) == "table" and typeof(item.speciesId) == "string" then
					table.insert(result, {
						speciesId = item.speciesId,
						mutation = if typeof(item.mutation) == "string"
							then item.mutation
							else "normal",
						sizeTier = if typeof(item.sizeTier) == "string" then item.sizeTier else "S",
					})
				end
			end
		end
	else
		for _, part in ipairs(string.split(rawIdsAttr, ",")) do
			local trimmed = string.match(part, "^%s*(.-)%s*$") or ""
			if trimmed ~= "" then
				table.insert(tokens, trimmed)
			end
		end
	end

	for idx, tok in ipairs(tokens) do
		local fallbackMut = muts[idx] or "normal"
		local colonPos = string.find(tok, ":", 1, true)
		if colonPos ~= nil then
			local spId = string.sub(tok, 1, colonPos - 1)
			local mut = string.sub(tok, colonPos + 1)
			if spId ~= "" then
				table.insert(result, {
					speciesId = spId,
					mutation = if mut ~= "" then mut else fallbackMut,
					sizeTier = "S",
				})
			end
		else
			table.insert(result, {
				speciesId = tok,
				mutation = fallbackMut,
				sizeTier = "S",
			})
		end
	end

	return result
end

local function getYardContainer(armIndex: number): Instance?
	local armsFolder = workspace:FindFirstChild("ArmsFolder")
	if armsFolder == nil then
		return nil
	end
	local armFolder = armsFolder:FindFirstChild("Arm_" .. tostring(armIndex))
	if armFolder == nil then
		return nil
	end
	return armFolder:FindFirstChild("Yard_" .. tostring(armIndex))
end

local function collectSortedPedestals(yardInst: Instance, armIndex: number): { PedestalEntry }
	local entries: { PedestalEntry } = {}
	local descendants = yardInst:GetDescendants()

	for i = 1, #descendants do
		local inst = descendants[i]
		if inst:GetAttribute("ClientShowcasePet") == true then
			continue
		end

		local isPedestal = CollectionService:HasTag(inst, AssetContract.TAGS.SHOWCASE_SLOT)
			or inst:GetAttribute("AssetId") == "PROP_YARD_01_pet_pedestal"
			or string.find(inst.Name, "YARD_ARM", 1, true) ~= nil
				and string.find(inst.Name, "_PED_", 1, true) ~= nil

		if isPedestal and (inst:IsA("Model") or inst:IsA("BasePart")) then
			local cf: CFrame
			local size: Vector3
			if inst:IsA("Model") then
				cf, size = inst:GetBoundingBox()
			else
				local bp = inst :: BasePart
				cf = bp.CFrame
				size = bp.Size
			end

			local _, _, pArm, pFwd, pLat = ArmCoordinateUtil.worldToArmLocalTuple(
				cf.Position.X / STUDS_PER_METER,
				cf.Position.Z / STUDS_PER_METER
			)
			if pArm == armIndex or pArm == nil then
				table.insert(entries, {
					instance = inst,
					cframe = cf,
					size = size,
					sortY = math.round(cf.Position.Y),
					sortLat = math.abs(pLat),
					sortFwd = pFwd,
					name = inst.Name,
				})
			end
		end
	end

	table.sort(entries, function(a: PedestalEntry, b: PedestalEntry): boolean
		if a.sortY ~= b.sortY then
			return a.sortY < b.sortY
		end
		if math.abs(a.sortLat - b.sortLat) > 0.25 then
			return a.sortLat < b.sortLat
		end
		if math.abs(a.sortFwd - b.sortFwd) > 0.25 then
			return a.sortFwd < b.sortFwd
		end
		return a.name < b.name
	end)

	return entries
end

local function resolvePetOptions(spec: ShowcasePetSpec): { [string]: any }
	local opts: { [string]: any } = {
		mutation = spec.mutation,
	}
	if _petConfigMod ~= nil and typeof(_petConfigMod.tryGetPetSpecies) == "function" then
		local ok, sp = pcall(_petConfigMod.tryGetPetSpecies, spec.speciesId)
		if ok and typeof(sp) == "table" then
			opts.skeleton = sp.skeleton
			if typeof(sp.colors) == "table" then
				opts.colorHex = sp.colors.primary
				opts.secondaryColorHex = sp.colors.secondary
				opts.accentColorHex = sp.colors.accent
				opts.emissiveColorHex = sp.colors.emissive
			end
		end
	end
	return opts
end

local function refreshArmShowcase(armIndex: number): ()
	clearArmShowcase(armIndex)

	local yardInst = getYardContainer(armIndex)
	if yardInst == nil then
		return
	end

	local petSpecs: { ShowcasePetSpec }
	if armIndex == _localArmIndex and _hasSnapshotPets then
		petSpecs = _localSnapshotPets
	else
		petSpecs = parseEquippedPetAttr(
			yardInst:GetAttribute("EquippedPetIds"),
			yardInst:GetAttribute("EquippedPetMutations")
		)
	end

	if #petSpecs == 0 then
		return
	end

	local pedestals = collectSortedPedestals(yardInst, armIndex)
	if #pedestals == 0 then
		return
	end

	local showcaseRoot = getOrCreateShowcaseRoot()
	local renderedList: { Model } = {}
	_renderedModelsByArm[armIndex] = renderedList

	local count = math.min(#petSpecs, #pedestals)
	for i = 1, count do
		local spec = petSpecs[i]
		local ped = pedestals[i]
		local petModel = AssetResolver.ResolveModel("pet", spec.speciesId, resolvePetOptions(spec))
		petModel.Name = string.format("YardPet_%d_%d_%s", armIndex, i, spec.speciesId)
		petModel:SetAttribute("ClientShowcasePet", true)
		CollectionService:RemoveTag(petModel, AssetContract.TAGS.WILD_PET)

		local scale = SIZE_TIER_SCALES[spec.sizeTier] or 1.0
		if math.abs(scale - 1.0) > 0.01 then
			petModel:ScaleTo(scale)
		end

		local extents = petModel:GetExtentsSize()
		local topY = ped.cframe.Position.Y + ped.size.Y * 0.5
		local posStuds =
			Vector3.new(ped.cframe.Position.X, topY + extents.Y * 0.5 + 0.35, ped.cframe.Position.Z)

		-- Face diagonally inward toward the center walkway & viewer
		local lookX, lookZ =
			ArmCoordinateUtil.armLocalToWorld(armIndex, math.max(28.0, ped.sortFwd - 5.0), 0.0)
		local lookTarget = Vector3.new(lookX * STUDS_PER_METER, posStuds.Y, lookZ * STUDS_PER_METER)
		local targetCF = if (lookTarget - posStuds).Magnitude > 0.1
			then CFrame.lookAt(posStuds, lookTarget)
			else CFrame.new(posStuds)

		petModel:PivotTo(targetCF)
		petModel.Parent = showcaseRoot
		PetAnimator.Register(petModel, "idle", false)
		PetAnimator.SetWorldOrigin(petModel, targetCF)
		table.insert(renderedList, petModel)
	end
end

local function scheduleArmRefresh(armIndex: number): ()
	if _pendingRefreshByArm[armIndex] then
		return
	end
	_pendingRefreshByArm[armIndex] = true
	task.defer(function()
		_pendingRefreshByArm[armIndex] = false
		if _started then
			refreshArmShowcase(armIndex)
		end
	end)
end

local function bindYardWatcher(armIndex: number): ()
	if _armWatchJanitors[armIndex] ~= nil then
		_armWatchJanitors[armIndex]:Cleanup()
	else
		_armWatchJanitors[armIndex] = JanitorModule.new()
	end
	local armJanitor = _armWatchJanitors[armIndex]

	local function attachToYard(yardInst: Instance): ()
		armJanitor:Add(
			yardInst:GetAttributeChangedSignal("EquippedPetIds"):Connect(function()
				scheduleArmRefresh(armIndex)
			end),
			"Disconnect"
		)
		armJanitor:Add(
			yardInst:GetAttributeChangedSignal("EquippedPetMutations"):Connect(function()
				scheduleArmRefresh(armIndex)
			end),
			"Disconnect"
		)
		armJanitor:Add(
			yardInst.ChildAdded:Connect(function()
				scheduleArmRefresh(armIndex)
			end),
			"Disconnect"
		)
		scheduleArmRefresh(armIndex)
	end

	local function attachToArm(armInst: Instance): ()
		local yardName = "Yard_" .. tostring(armIndex)
		local existingYard = armInst:FindFirstChild(yardName)
		if existingYard ~= nil then
			attachToYard(existingYard)
		end
		armJanitor:Add(
			armInst.ChildAdded:Connect(function(child: Instance)
				if child.Name == yardName then
					attachToYard(child)
				end
			end),
			"Disconnect"
		)
	end

	local function attachToArmsFolder(armsFolder: Instance): ()
		local armName = "Arm_" .. tostring(armIndex)
		local existingArm = armsFolder:FindFirstChild(armName)
		if existingArm ~= nil then
			attachToArm(existingArm)
		else
			armJanitor:Add(
				armsFolder.ChildAdded:Connect(function(child: Instance)
					if child.Name == armName then
						attachToArm(child)
					end
				end),
				"Disconnect"
			)
		end
	end

	local armsFolder = workspace:FindFirstChild("ArmsFolder")
	if armsFolder ~= nil then
		attachToArmsFolder(armsFolder)
	else
		armJanitor:Add(
			workspace.ChildAdded:Connect(function(child: Instance)
				if child.Name == "ArmsFolder" then
					attachToArmsFolder(child)
				end
			end),
			"Disconnect"
		)
	end
end

local function updateEquippedFromPetsList(petsList: any): ()
	if typeof(petsList) ~= "table" then
		return
	end
	type EquippedTemp = {
		spec: ShowcasePetSpec,
		slot: number,
		obtainedAt: number,
	}
	local equipped: { EquippedTemp } = {}
	for _, pet in ipairs(petsList :: { any }) do
		if
			typeof(pet) == "table"
			and pet.isEquipped == true
			and typeof(pet.speciesId) == "string"
		then
			table.insert(equipped, {
				spec = {
					speciesId = pet.speciesId,
					mutation = if typeof(pet.mutation) == "string" then pet.mutation else "normal",
					sizeTier = if typeof(pet.sizeTier) == "string" then pet.sizeTier else "S",
				},
				slot = if typeof(pet.equipSlotIndex) == "number" then pet.equipSlotIndex else 999,
				obtainedAt = if typeof(pet.obtainedAt) == "number" then pet.obtainedAt else 0,
			})
		end
	end

	table.sort(equipped, function(a: EquippedTemp, b: EquippedTemp): boolean
		if a.slot ~= b.slot then
			return a.slot < b.slot
		end
		return a.obtainedAt < b.obtainedAt
	end)

	local specs: { ShowcasePetSpec } = table.create(#equipped)
	for i = 1, #equipped do
		specs[i] = equipped[i].spec
	end
	_localSnapshotPets = specs
	_hasSnapshotPets = true
	scheduleArmRefresh(_localArmIndex)
end

local function bindRemotes(): ()
	task.spawn(function()
		local remotes = ReplicatedStorage:WaitForChild("Remotes", 15)
		if remotes == nil or _janitor == nil then
			return
		end

		local stateRemote = remotes:WaitForChild(NetContract.S2C.StateSnapshot, 15)
		if stateRemote ~= nil and stateRemote:IsA("RemoteEvent") then
			_janitor:Add(
				stateRemote.OnClientEvent:Connect(function(payload: any)
					if typeof(payload) ~= "table" then
						return
					end
					if typeof(payload.armIndex) == "number" then
						local nextArm = math.clamp(math.floor(payload.armIndex), 0, 3)
						if nextArm ~= _localArmIndex then
							clearArmShowcase(_localArmIndex)
							_localArmIndex = nextArm
						end
					end
					if typeof(payload.pets) == "table" then
						updateEquippedFromPetsList(payload.pets)
					elseif typeof(payload.equippedPetIds) == "table" then
						local specs: { ShowcasePetSpec } = {}
						for _, spId in ipairs(payload.equippedPetIds :: { any }) do
							if typeof(spId) == "string" and spId ~= "" then
								table.insert(specs, {
									speciesId = spId,
									mutation = "normal",
									sizeTier = "S",
								})
							end
						end
						_localSnapshotPets = specs
						_hasSnapshotPets = true
						scheduleArmRefresh(_localArmIndex)
					end
				end),
				"Disconnect"
			)
		end

		local petsRemote = remotes:WaitForChild(NetContract.S2C.PetsUpdate, 15)
		if petsRemote ~= nil and petsRemote:IsA("RemoteEvent") then
			_janitor:Add(
				petsRemote.OnClientEvent:Connect(function(payload: any)
					if typeof(payload) == "table" and typeof(payload.pets) == "table" then
						updateEquippedFromPetsList(payload.pets)
					end
				end),
				"Disconnect"
			)
		end
	end)
end

function YardShowcaseController.Init(): ()
	if _initialized then
		return
	end
	_initialized = true
	_janitor = JanitorModule.new()

	local petCfg = ConfigFolder:FindFirstChild("PetConfig")
	if petCfg ~= nil then
		local ok, mod = pcall(dynamicRequire, petCfg)
		if ok then
			_petConfigMod = mod
		end
	end
end

function YardShowcaseController.Start(): ()
	if _started then
		return
	end
	if not _initialized then
		YardShowcaseController.Init()
	end
	_started = true

	local localPlayer = Players.LocalPlayer
	if localPlayer ~= nil and _janitor ~= nil then
		local attrArm = localPlayer:GetAttribute("AssignedArm")
		if typeof(attrArm) == "number" then
			_localArmIndex = math.clamp(math.floor(attrArm), 0, 3)
		end
		_janitor:Add(
			localPlayer:GetAttributeChangedSignal("AssignedArm"):Connect(function()
				local armAttr = localPlayer:GetAttribute("AssignedArm")
				if typeof(armAttr) == "number" then
					local nextArm = math.clamp(math.floor(armAttr), 0, 3)
					if nextArm ~= _localArmIndex then
						clearArmShowcase(_localArmIndex)
						_localArmIndex = nextArm
						scheduleArmRefresh(_localArmIndex)
					end
				end
			end),
			"Disconnect"
		)
	end

	getOrCreateShowcaseRoot()
	for armIdx = 0, 3 do
		bindYardWatcher(armIdx)
	end
	bindRemotes()
end

function YardShowcaseController.Destroy(): ()
	for armIdx = 0, 3 do
		clearArmShowcase(armIdx)
		if _armWatchJanitors[armIdx] ~= nil then
			_armWatchJanitors[armIdx]:Cleanup()
			_armWatchJanitors[armIdx] = nil
		end
	end
	if _janitor ~= nil then
		_janitor:Cleanup()
		_janitor = nil
	end
	_showcaseRoot = nil
	_hasSnapshotPets = false
	table.clear(_localSnapshotPets)
	table.clear(_pendingRefreshByArm)
	_initialized = false
	_started = false
end

return YardShowcaseController
