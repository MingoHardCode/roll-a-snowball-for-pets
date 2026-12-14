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

export type SignalConnection = {
	Disconnect: (self: SignalConnection) -> (),
}

export type SimpleSignal = {
	Connect: (self: SimpleSignal, fn: (...any) -> ()) -> SignalConnection,
	Fire: (self: SimpleSignal, ...any) -> (),
	DisconnectAll: (self: SimpleSignal) -> (),
}

export type DataServiceOptions = {
	adapter: StoreAdapter?,
	isStudio: boolean?,
	clockFn: (() -> number)?,
	kickFn: ((player: PlayerLike, reason: string) -> ())?,
	saveTimeoutSec: number?,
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

local function isLocalUnpublishedStudio(): boolean
	if not isRoblox then
		return false
	end
	local RunService = game:GetService("RunService")
	return RunService:IsStudio() and game.GameId == 0
end

local function createSignal(): SimpleSignal
	if isRoblox then
		local ReplicatedStorage = game:GetService("ReplicatedStorage")
		local packages = ReplicatedStorage:FindFirstChild("Packages")
		local goodSignalMod = if packages ~= nil then packages:FindFirstChild("GoodSignal") else nil
		if goodSignalMod ~= nil and goodSignalMod:IsA("ModuleScript") then
			local GoodSignal = dynamicRequire(goodSignalMod)
			return GoodSignal.new() :: SimpleSignal
		end
	end

	local listeners: { (...any) -> () } = {}
	local sig = {} :: any
	function sig:Connect(fn: (...any) -> ()): SignalConnection
		table.insert(listeners, fn)
		local connected = true
		return {
			Disconnect = function()
				if not connected then
					return
				end
				connected = false
				local idx = table.find(listeners, fn)
				if idx ~= nil then
					table.remove(listeners, idx)
				end
			end,
		}
	end
	function sig:Fire(...: any): ()
		local snapshot = table.clone(listeners)
		for _, fn in ipairs(snapshot) do
			fn(...)
		end
	end
	function sig:DisconnectAll(): ()
		table.clear(listeners)
	end
	return sig :: SimpleSignal
end

local DataService = {}

DataService.STORE_NAMES = table.freeze({
	STUDIO = "RollASnowball_Studio_Dev",
	PROD = "RollASnowball_Prod_V1",
})

DataService.LOAD_FAIL_KICK_MESSAGE =
	"Your save data could not be loaded safely right now. Please rejoin — your progress has been protected."
DataService.SESSION_END_KICK_MESSAGE =
	"Your session ended because it was opened on another server. Please rejoin."

DataService.OnPlayerLoaded = createSignal()
DataService.OnPlayerRemoving = createSignal()

local _initialized = false
local _started = false
local _storeName = DataService.STORE_NAMES.STUDIO
local _adapter: StoreAdapter? = nil
local _saveTimeoutSec = 8.0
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

	-- Local unpublished Studio (GameId == 0) in-memory fallback table, ONLY used when DataStore API is unreachable
	local localStudioMockBacking: { [string]: { [string]: PlayerSaveData } } = {}

	local function createLocalStudioSession(storeName: string, key: string): SessionHandle
		local storeMap = localStudioMockBacking[storeName]
		if storeMap == nil then
			storeMap = {}
			localStudioMockBacking[storeName] = storeMap
		end
		local existing = storeMap[key]
		local initialData = if existing ~= nil
			then SaveCompat.deepClone(existing)
			else SaveCompat.createDefaultSave(_clockFn())
		local migrated = SaveCompat.migrate(initialData, _clockFn())
		local active = true
		local handle: SessionHandle = {
			Data = migrated,
			IsActive = function(_self: SessionHandle)
				return active
			end,
			Save = function(self: SessionHandle)
				if not active then
					return false, "session_inactive"
				end
				storeMap[key] = SaveCompat.deepClone(self.Data)
				return true, nil
			end,
			EndSession = function(self: SessionHandle)
				if active then
					storeMap[key] = SaveCompat.deepClone(self.Data)
					active = false
				end
			end,
			OnSessionEnd = nil,
		}
		return handle
	end

	if profileStoreModule ~= nil and profileStoreModule:IsA("ModuleScript") then
		local reqOk, ProfileStoreLib = pcall(dynamicRequire, profileStoreModule)
		if reqOk and typeof(ProfileStoreLib) == "table" then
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
					local storeOk, store = pcall(getStore, storeName)
					local dsState = ProfileStoreLib.DataStoreState
					local unpublishedStudio = isLocalUnpublishedStudio()
					local ok = false
					local profile: any = nil

					if storeOk and store ~= nil then
						local apiUnavailable = dsState == "NoAccess" or dsState == "NoInternet"
						if unpublishedStudio and apiUnavailable and store.Mock ~= nil then
							ok, profile = pcall(function()
								return store.Mock:StartSessionAsync(key)
							end)
						else
							ok, profile = pcall(function()
								return store:StartSessionAsync(key, {
									Cancel = function()
										if cancelFn ~= nil then
											return cancelFn()
										end
										return false
									end,
								})
							end)
							if
								(not ok or profile == nil)
								and unpublishedStudio
								and ProfileStoreLib.DataStoreState ~= "Access"
								and not (cancelFn ~= nil and cancelFn())
								and store.Mock ~= nil
							then
								ok, profile = pcall(function()
									return store.Mock:StartSessionAsync(key)
								end)
							end
						end
					end

					if not ok or profile == nil then
						if
							unpublishedStudio
							and not (cancelFn ~= nil and cancelFn())
							and ProfileStoreLib.DataStoreState ~= "Access"
						then
							return createLocalStudioSession(storeName, key), nil
						end
						return nil, tostring(profile or "load_failed")
					end
					profile:Reconcile()
					local migrated = SaveCompat.migrate(profile.Data, _clockFn())
					-- Immediately bind migrated table back to profile.Data so AutoSave never writes un-migrated data
					profile.Data = migrated

					local isSaving = false
					local handle: SessionHandle = {
						Data = migrated,
						IsActive = function(_self: SessionHandle)
							return profile:IsActive() == true
						end,
						Save = function(self: SessionHandle)
							while isSaving do
								task.wait()
							end
							if not profile:IsActive() then
								return false, "session_inactive"
							end

							isSaving = true
							profile.Data = self.Data

							local waitingThread = coroutine.running()
							local settled = false
							local resultOk = false
							local resultErr: string? = nil

							local afterConn: any = nil
							local endConn: any = nil
							local errConn: any = nil
							local saveConn: any = nil
							local timeoutThread: thread? = nil

							local function finish(saveSucceeded: boolean, errMsg: string?): ()
								if settled then
									return
								end
								settled = true
								if afterConn ~= nil then
									afterConn:Disconnect()
									afterConn = nil
								end
								if endConn ~= nil then
									endConn:Disconnect()
									endConn = nil
								end
								if errConn ~= nil then
									errConn:Disconnect()
									errConn = nil
								end
								if saveConn ~= nil then
									saveConn:Disconnect()
									saveConn = nil
								end
								if
									timeoutThread ~= nil
									and coroutine.running() ~= timeoutThread
								then
									pcall(task.cancel, timeoutThread)
									timeoutThread = nil
								end
								resultOk = saveSucceeded
								resultErr = errMsg
								isSaving = false
								if coroutine.status(waitingThread) == "suspended" then
									task.spawn(waitingThread)
								end
							end

							local saveStarted = false
							saveConn = profile.OnSave:Connect(function()
								saveStarted = true
							end)
							afterConn = profile.OnAfterSave:Connect(function()
								finish(true, nil)
							end)
							if profile.OnSessionEnd ~= nil then
								endConn = profile.OnSessionEnd:Connect(function()
									finish(false, "session_ended_during_save")
								end)
							end
							if ProfileStoreLib.OnError ~= nil then
								errConn = ProfileStoreLib.OnError:Connect(
									function(msg: string, errStore: string, errKey: string)
										if errStore == storeName and errKey == key then
											finish(false, tostring(msg))
										end
									end
								)
							end
							timeoutThread = task.delay(_saveTimeoutSec, function()
								finish(false, "save_timeout")
							end)

							local callOk, callErr = pcall(function()
								profile:Save()
							end)
							if not callOk then
								finish(false, tostring(callErr))
							elseif not saveStarted then
								finish(false, "profile_save_rejected")
							elseif not settled then
								coroutine.yield()
							end

							return resultOk, resultErr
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
					local store = getStore(storeName)
					local ok, viewProfile = pcall(function()
						return store:GetAsync(key, versionId)
					end)
					if ok and viewProfile ~= nil and typeof(viewProfile.Data) == "table" then
						return viewProfile.Data, nil
					end
					-- Fallback to raw DataStore version lookup (unwrapping ProfileStore envelope if present)
					local ds = DataStoreService:GetDataStore(storeName)
					local rawOk, val = pcall(function()
						return ds:GetVersionAsync(key, versionId)
					end)
					if not rawOk or val == nil then
						return nil, if not rawOk then tostring(val) else "snapshot_not_found"
					end
					if typeof(val) == "table" and typeof((val :: any).Data) == "table" then
						return (val :: any).Data, nil
					end
					return val, nil
				end,
				WriteSnapshotAsync = function(storeName: string, key: string, data: PlayerSaveData)
					local store = getStore(storeName)
					local viewOk, viewProfile = pcall(function()
						return store:GetAsync(key)
					end)
					if viewOk and viewProfile ~= nil then
						local setOk, setErr = pcall(function()
							viewProfile.Data = data
							viewProfile:SetAsync()
						end)
						return setOk, if setOk then nil else tostring(setErr)
					end
					-- New/empty key fallback: write ProfileStore-compatible envelope
					local ds = DataStoreService:GetDataStore(storeName)
					local nowSec = math.floor(_clockFn())
					local globalUpdates: { any } = { 0, {} }
					local envelope = {
						Data = data,
						MetaData = {
							ProfileCreateTime = nowSec,
							SessionLoadCount = 0,
							ActiveSession = nil,
							ForceLoadSession = nil,
							MetaTags = {},
						},
						GlobalUpdates = globalUpdates,
					}
					local ok, err = pcall(function()
						ds:SetAsync(key, envelope)
					end)
					return ok, if ok then nil else tostring(err)
				end,
			}
		end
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
				if isLocalUnpublishedStudio() then
					return createLocalStudioSession(storeName, key), nil
				end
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
	_saveTimeoutSec = opts.saveTimeoutSec or 8.0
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
			DataService.OnPlayerRemoving:Fire(player, session.Data)
			_kickFn(player, DataService.SESSION_END_KICK_MESSAGE)
		end)
	end

	DataService.OnPlayerLoaded:Fire(player, session.Data)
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
	local nowSec = math.floor(_clockFn())
	record.session.Data.Meta.LastSavedAt = nowSec
	record.session.Data.lastSeenAt = nowSec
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
		local nowSec = math.floor(_clockFn())
		record.session.Data.Meta.LastSavedAt = nowSec
		record.session.Data.lastSeenAt = nowSec
		DataService.OnPlayerRemoving:Fire(record.player, record.session.Data)
		pcall(function()
			record.session:EndSession()
		end)
	else
		DataService.OnPlayerRemoving:Fire(record.player, nil)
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

	-- Safely unwrap ProfileStore { Data, MetaData } envelope if raw adapter returned full envelope
	local unwrappedData: any = rawData
	if
		typeof(rawData) == "table"
		and typeof((rawData :: any).Data) == "table"
		and typeof((rawData :: any).MetaData) == "table"
	then
		unwrappedData = (rawData :: any).Data
	end

	local migrated = SaveCompat.migrate(unwrappedData, _clockFn())
	migrated.Meta.LastSavedAt = math.floor(_clockFn())

	local activeRecord = _records[userId]
	if activeRecord ~= nil and not activeRecord.isFrozen and activeRecord.session:IsActive() then
		activeRecord.session.Data = SaveCompat.deepClone(migrated)
		local saveOk, saveErr = DataService.SaveNow(userId)
		if not saveOk then
			return false, nil, tostring(saveErr or "snapshot_active_save_failed")
		end
		return true, migrated, nil
	end

	local writeOk, writeErr = adapter.WriteSnapshotAsync(_storeName, key, migrated)
	if not writeOk then
		return false, nil, tostring(writeErr or "snapshot_write_failed")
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
	local handledPlayers: { [Player]: boolean } = {}
	local function loadOnce(player: Player): ()
		if handledPlayers[player] then
			return
		end
		handledPlayers[player] = true
		DataService.LoadPlayer(player :: any)
	end

	Players.PlayerAdded:Connect(loadOnce)
	Players.PlayerRemoving:Connect(function(player)
		handledPlayers[player] = nil
		DataService.ReleasePlayer(player :: any)
	end)
	for _, player in ipairs(Players:GetPlayers()) do
		task.spawn(loadOnce, player)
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
	_saveTimeoutSec = 8.0
	DataService.OnPlayerLoaded:DisconnectAll()
	DataService.OnPlayerRemoving:DisconnectAll()
end

return DataService
