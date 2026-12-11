--!strict
-- Zero-Data-Loss ProfileStore Wrapper & Session Manager
-- Hard invariants:
--   1. Studio_Dev vs Prod_V1 DataStore name isolation
--   2. Key format: "User_" .. tostring(UserId)
--   3. Session Locking + OnSessionEnd lock-freeze & Kick
--   4. NEVER-OVERWRITE-ON-LOAD-FAIL: load failure kicks player without touching DataStore
--   5. Active SaveNow(player) flush for atomic receipt commits + BindToClose drain
--   6. 30-day RestoreSnapshot admin rollback interface
--   7. Injectable StoreAdapter for deterministic headless Lune testing

local SaveCompat = require("./SaveCompat")

export type PlayerSaveData = SaveCompat.PlayerSaveData

export type PlayerLike = {
	UserId: number,
	Name: string?,
	Kick: ((self: any, message: string) -> ())?,
}

export type SessionHandle = {
	Data: PlayerSaveData,
	IsActive: (self: SessionHandle) -> boolean,
	Save: (self: SessionHandle) -> (boolean, string?),
	EndSession: (self: SessionHandle) -> (),
	OnSessionEnd: {
		Connect: (self: any, fn: () -> ()) -> any,
	}?,
}

export type StoreAdapter = {
	StartSessionAsync: (
		storeName: string,
		key: string,
		cancelFn: (() -> boolean)?
	) -> (SessionHandle?, string?),
	ReadSnapshotAsync: ((
		storeName: string,
		key: string,
		versionId: string
	) -> (any?, string?))?,
	WriteSnapshotAsync: ((
		storeName: string,
		key: string,
		data: PlayerSaveData
	) -> (boolean, string?))?,
}

export type DataServiceOptions = {
	adapter: StoreAdapter?,
	isStudio: boolean?,
	clockFn: (() -> number)?,
	kickFn: ((player: PlayerLike, reason: string) -> ())?,
}

type ActiveRecord = {
	player: PlayerLike,
	userId: number,
	key: string,
	storeName: string,
	session: SessionHandle,
	isFrozen: boolean,
}

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local DataService = {}

DataService.STORE_NAMES = table.freeze({
	STUDIO = "RollASnowball_Studio_Dev",
	PROD = "RollASnowball_Prod_V1",
})

DataService.LOAD_FAIL_KICK_MESSAGE =
	"Your save data could not be loaded safely right now. Please rejoin — your progress has been protected."
DataService.SESSION_END_KICK_MESSAGE =
	"Your session ended because it was opened on another server. Please rejoin."

local _initialized = false
local _started = false
local _storeName = DataService.STORE_NAMES.STUDIO
local _adapter: StoreAdapter? = nil
local function defaultKickFn(player: PlayerLike, reason: string): ()
	if typeof(player) == "table" or typeof(player) == "Instance" then
		local kickMethod = (player :: any).Kick
		if typeof(kickMethod) == "function" then
			pcall(function()
				(player :: any):Kick(reason)
			end)
		end
	end
end

local _clockFn: () -> number = os.time
local _kickFn: (player: PlayerLike, reason: string) -> () = defaultKickFn

local _records: { [number]: ActiveRecord } = {}

function DataService.getPlayerKey(userId: number): string
	return "User_" .. tostring(math.floor(userId))
end

function DataService.resolveStoreName(isStudioOverride: boolean?): string
	local inStudio: boolean
	if isStudioOverride ~= nil then
		inStudio = isStudioOverride
	elseif isRoblox then
		local RunService = game:GetService("RunService")
		inStudio = RunService:IsStudio()
	else
		inStudio = true
	end
	if inStudio then
		return DataService.STORE_NAMES.STUDIO
	end
	return DataService.STORE_NAMES.PROD
end

function DataService.GetActiveStoreName(): string
	return _storeName
end

-- Creates default Roblox ProfileStore (or DataStoreService fallback) adapter at runtime
local function createRobloxStoreAdapter(): StoreAdapter
	local ServerScriptService = game:GetService("ServerScriptService")
	local DataStoreService = game:GetService("DataStoreService")
	local serverPackages = ServerScriptService:FindFirstChild("ServerPackages")
	local profileStoreModule = if serverPackages ~= nil
		then serverPackages:FindFirstChild("ProfileStore")
		else nil

	if profileStoreModule ~= nil and profileStoreModule:IsA("ModuleScript") then
		local ProfileStoreLib = dynamicRequire(profileStoreModule)
		local storesCache: { [string]: any } = {}

		local function getStore(storeName: string): any
			if storesCache[storeName] == nil then
				storesCache[storeName] =
					ProfileStoreLib.New(storeName, SaveCompat.createDefaultSave())
			end
			return storesCache[storeName]
		end

		return {
			StartSessionAsync = function(
				storeName: string,
				key: string,
				cancelFn: (() -> boolean)?
			): (SessionHandle?, string?)
				local store = getStore(storeName)
				local ok, profile = pcall(function()
					return store:StartSessionAsync(key, {
						Cancel = function()
							if cancelFn ~= nil then
								return cancelFn()
							end
							return false
						end,
					})
				end)
				if not ok or profile == nil then
					return nil, tostring(profile)
				end
				profile:Reconcile()
				local handle: SessionHandle = {
					Data = SaveCompat.migrate(profile.Data, _clockFn()),
					IsActive = function(_self: SessionHandle)
						return profile:IsActive() == true
					end,
					Save = function(self: SessionHandle)
						local saveOk, saveErr = pcall(function()
							profile.Data = self.Data
							profile:Save()
						end)
						return saveOk, if saveOk then nil else tostring(saveErr)
					end,
					EndSession = function(self: SessionHandle)
						pcall(function()
							profile.Data = self.Data
							profile:EndSession()
						end)
					end,
					OnSessionEnd = profile.OnSessionEnd,
				}
				return handle, nil
			end,
			ReadSnapshotAsync = function(storeName: string, key: string, versionId: string)
				local ds = DataStoreService:GetDataStore(storeName)
				local ok, val = pcall(function()
					return ds:GetVersionAsync(key, versionId)
				end)
				if not ok then
					return nil, tostring(val)
				end
				return val, nil
			end,
			WriteSnapshotAsync = function(storeName: string, key: string, data: PlayerSaveData)
				local ds = DataStoreService:GetDataStore(storeName)
				local ok, err = pcall(function()
					ds:SetAsync(key, data)
				end)
				return ok, if ok then nil else tostring(err)
			end,
		}
	end

	-- Safe DataStoreService fallback if Wally ServerPackages/ProfileStore is not yet installed
	return {
		StartSessionAsync = function(
			storeName: string,
			key: string,
			cancelFn: (() -> boolean)?
		): (SessionHandle?, string?)
			if cancelFn ~= nil and cancelFn() then
				return nil, "session_cancelled"
			end
			local ds = DataStoreService:GetDataStore(storeName)
			local ok, raw = pcall(function()
				return ds:GetAsync(key)
			end)
			if not ok then
				return nil, tostring(raw)
			end
			if cancelFn ~= nil and cancelFn() then
				return nil, "session_cancelled"
			end
			local active = true
			local migrated = SaveCompat.migrate(raw, _clockFn())
			local handle: SessionHandle = {
				Data = migrated,
				IsActive = function(_self: SessionHandle)
					return active
				end,
				Save = function(self: SessionHandle)
					if not active then
						return false, "session_inactive"
					end
					local writeOk, writeErr = pcall(function()
						ds:SetAsync(key, self.Data)
					end)
					return writeOk, if writeOk then nil else tostring(writeErr)
				end,
				EndSession = function(self: SessionHandle)
					if active then
						pcall(function()
							ds:SetAsync(key, self.Data)
						end)
						active = false
					end
				end,
				OnSessionEnd = nil,
			}
			return handle, nil
		end,
		ReadSnapshotAsync = function(storeName: string, key: string, versionId: string)
			local ds = DataStoreService:GetDataStore(storeName)
			local ok, val = pcall(function()
				return ds:GetVersionAsync(key, versionId)
			end)
			if not ok then
				return nil, tostring(val)
			end
			return val, nil
		end,
		WriteSnapshotAsync = function(storeName: string, key: string, data: PlayerSaveData)
			local ds = DataStoreService:GetDataStore(storeName)
			local ok, err = pcall(function()
				ds:SetAsync(key, data)
			end)
			return ok, if ok then nil else tostring(err)
		end,
	}
end

local function extractUserId(playerOrId: PlayerLike | number): number
	if typeof(playerOrId) == "number" then
		return math.floor(playerOrId)
	end
	return math.floor((playerOrId :: PlayerLike).UserId)
end

function DataService.Init(options: DataServiceOptions?): ()
	local opts: DataServiceOptions = options or ({} :: DataServiceOptions)
	_storeName = DataService.resolveStoreName(opts.isStudio)
	_clockFn = opts.clockFn or os.time
	if opts.kickFn ~= nil then
		_kickFn = opts.kickFn
	end
	if opts.adapter ~= nil then
		_adapter = opts.adapter
	elseif isRoblox then
		_adapter = createRobloxStoreAdapter()
	end
	_initialized = true
end

function DataService.LoadPlayer(player: PlayerLike): (boolean, PlayerSaveData?, string?)
	assert(_initialized, "DataService.Init() must be called before LoadPlayer()")
	local adapter = _adapter
	if adapter == nil then
		_kickFn(player, DataService.LOAD_FAIL_KICK_MESSAGE)
		return false, nil, "no_store_adapter"
	end

	local userId = extractUserId(player)
	local key = DataService.getPlayerKey(userId)

	local cancelFn: (() -> boolean)? = nil
	if isRoblox and typeof(player) == "Instance" then
		local Players = game:GetService("Players")
		cancelFn = function(): boolean
			return not (player :: any):IsDescendantOf(Players)
		end
	end

	local callOk, sessionOrErr, adapterErr = pcall(function()
		return adapter.StartSessionAsync(_storeName, key, cancelFn)
	end)

	if not callOk or sessionOrErr == nil then
		-- NEVER overwrite on load failure! Kick player to protect veteran data.
		_records[userId] = nil
		_kickFn(player, DataService.LOAD_FAIL_KICK_MESSAGE)
		local reason = if not callOk
			then tostring(sessionOrErr)
			else tostring(adapterErr or "load_failed")
		return false, nil, reason
	end

	local session = sessionOrErr :: SessionHandle
	session.Data = SaveCompat.migrate(session.Data, _clockFn())

	local record: ActiveRecord = {
		player = player,
		userId = userId,
		key = key,
		storeName = _storeName,
		session = session,
		isFrozen = false,
	}
	_records[userId] = record

	if session.OnSessionEnd ~= nil then
		session.OnSessionEnd:Connect(function()
			record.isFrozen = true
			if _records[userId] == record then
				_records[userId] = nil
			end
			_kickFn(player, DataService.SESSION_END_KICK_MESSAGE)
		end)
	end

	return true, session.Data, nil
end

function DataService.IsSessionActive(playerOrId: PlayerLike | number): boolean
	local userId = extractUserId(playerOrId)
	local record = _records[userId]
	if record == nil or record.isFrozen then
		return false
	end
	return record.session:IsActive() == true
end

function DataService.GetData(playerOrId: PlayerLike | number): PlayerSaveData?
	local userId = extractUserId(playerOrId)
	local record = _records[userId]
	if record == nil or record.isFrozen or not record.session:IsActive() then
		return nil
	end
	return record.session.Data
end

function DataService.SaveNow(playerOrId: PlayerLike | number): (boolean, string?)
	local userId = extractUserId(playerOrId)
	local record = _records[userId]
	if record == nil or record.isFrozen or not record.session:IsActive() then
		return false, "session_not_active"
	end
	record.session.Data.Meta.LastSavedAt = math.floor(_clockFn())
	local callOk, saveOk, saveErr = pcall(function()
		return record.session:Save()
	end)
	if not callOk then
		return false, tostring(saveOk)
	end
	if saveOk ~= true then
		return false, tostring(saveErr or "save_failed")
	end
	return true, nil
end

function DataService.ReleasePlayer(playerOrId: PlayerLike | number): boolean
	local userId = extractUserId(playerOrId)
	local record = _records[userId]
	if record == nil then
		return false
	end
	_records[userId] = nil
	if not record.isFrozen and record.session:IsActive() then
		record.session.Data.Meta.LastSavedAt = math.floor(_clockFn())
		pcall(function()
			record.session:EndSession()
		end)
	end
	record.isFrozen = true
	return true
end

function DataService.BindToCloseDrain(): number
	local drained = 0
	local userIds: { number } = {}
	for userId in pairs(_records) do
		table.insert(userIds, userId)
	end
	for _, userId in ipairs(userIds) do
		if DataService.ReleasePlayer(userId) then
			drained += 1
		end
	end
	return drained
end

-- 30-day admin rollback interface (restores historical snapshot cleanly without overwriting on read failure)
function DataService.RestoreSnapshot(
	userId: number,
	versionId: string
): (boolean, PlayerSaveData?, string?)
	assert(_initialized, "DataService.Init() must be called before RestoreSnapshot()")
	local adapter = _adapter
	if adapter == nil or adapter.ReadSnapshotAsync == nil or adapter.WriteSnapshotAsync == nil then
		return false, nil, "snapshot_adapter_unavailable"
	end

	local key = DataService.getPlayerKey(userId)
	local rawData, readErr = adapter.ReadSnapshotAsync(_storeName, key, versionId)
	if rawData == nil then
		return false, nil, tostring(readErr or "snapshot_not_found")
	end

	local migrated = SaveCompat.migrate(rawData, _clockFn())
	migrated.Meta.LastSavedAt = math.floor(_clockFn())

	local writeOk, writeErr = adapter.WriteSnapshotAsync(_storeName, key, migrated)
	if not writeOk then
		return false, nil, tostring(writeErr or "snapshot_write_failed")
	end

	local activeRecord = _records[userId]
	if activeRecord ~= nil and not activeRecord.isFrozen then
		activeRecord.session.Data = SaveCompat.deepClone(migrated)
	end

	return true, migrated, nil
end

function DataService.Start(): ()
	if _started then
		return
	end
	_started = true
	if not isRoblox then
		return
	end

	local Players = game:GetService("Players")
	Players.PlayerAdded:Connect(function(player)
		DataService.LoadPlayer(player :: any)
	end)
	Players.PlayerRemoving:Connect(function(player)
		DataService.ReleasePlayer(player :: any)
	end)
	for _, player in ipairs(Players:GetPlayers()) do
		task.spawn(function()
			DataService.LoadPlayer(player :: any)
		end)
	end
	game:BindToClose(function()
		DataService.BindToCloseDrain()
	end)
end

function DataService.ResetForTests(): ()
	_records = {}
	_adapter = nil
	_initialized = false
	_started = false
	_storeName = DataService.STORE_NAMES.STUDIO
	_clockFn = os.time
	_kickFn = defaultKickFn
end

return DataService
