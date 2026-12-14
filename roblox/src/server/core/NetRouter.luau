--!strict
-- Zero-Client-Trust Server Intent Router & Token-Bucket Rate Limiter
-- Hard invariants:
--   1. Validates every C2S payload via NetContract (NaN/Inf/type/oversize/allowlist)
--   2. Per-player per-channel token bucket rate limiting
--   3. Server-side PolicyGate enforcement on paid random intents
--   4. Fail-closed: unbound C2S channels ALWAYS return false, "UNBOUND_CHANNEL"
--   5. ZERO RemoteFunction / InvokeClient calls anywhere; unreliable S2C uses UnreliableRemoteEvent

local DataService = require("./DataService")
local PolicyGate = require("./PolicyGate")

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local NetContract: any
if isRoblox then
	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	NetContract =
		dynamicRequire(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("NetContract"))
else
	NetContract = require("../../shared/NetContract")
end

export type PlayerLike = {
	UserId: number,
}

export type IntentHandler = (player: PlayerLike, payload: any) -> (boolean, string?)

export type NetRouterOptions = {
	clockFn: (() -> number)?,
}

type TokenBucket = {
	tokens: number,
	lastRefill: number,
}

local NetRouter = {}

local _clockFn: () -> number = os.clock
local _handlers: { [string]: IntentHandler } = {}
local _buckets: { [number]: { [string]: TokenBucket } } = {}
local _remotes: { [string]: any } = {}
local _started = false

local function extractUserId(player: PlayerLike): number
	return math.floor(player.UserId)
end

local function consumeToken(userId: number, channelName: string): boolean
	local spec = NetContract.CHANNELS[channelName]
	if spec == nil then
		return false
	end

	local playerBuckets = _buckets[userId]
	if playerBuckets == nil then
		playerBuckets = {}
		_buckets[userId] = playerBuckets
	end

	local now = _clockFn()
	local bucket = playerBuckets[channelName]
	if bucket == nil then
		bucket = {
			tokens = spec.burstCapacity,
			lastRefill = now,
		}
		playerBuckets[channelName] = bucket
	else
		local elapsed = math.max(0, now - bucket.lastRefill)
		bucket.tokens = math.min(spec.burstCapacity, bucket.tokens + elapsed * spec.maxRatePerSec)
		bucket.lastRefill = now
	end

	if bucket.tokens < 1.0 then
		return false
	end

	bucket.tokens -= 1.0
	return true
end

function NetRouter.Init(options: NetRouterOptions?): ()
	local opts: NetRouterOptions = options or ({} :: NetRouterOptions)
	_clockFn = opts.clockFn or os.clock
end

function NetRouter.RegisterHandler(channelName: string, handler: IntentHandler): ()
	assert(
		NetContract.CHANNELS[channelName] ~= nil,
		"Cannot register handler for unknown channel: " .. tostring(channelName)
	)
	_handlers[channelName] = handler
end

function NetRouter.DispatchIntent(
	player: PlayerLike,
	channelName: string,
	payload: any
): (boolean, string?)
	if typeof(player) ~= "table" and typeof(player) ~= "Instance" then
		return false, "invalid_player"
	end
	if NetContract.CHANNELS[channelName] == nil then
		return false, "unknown_channel"
	end

	local userId = extractUserId(player)
	if not consumeToken(userId, channelName) then
		return false, "rate_limited"
	end

	local valid, reason = NetContract.validatePayload(channelName, payload)
	if not valid then
		return false, reason
	end

	if channelName == NetContract.C2S.RequestPaidSpin then
		if not PolicyGate.CanUsePaidRandom(userId) then
			return false, "paid_random_restricted"
		end
	end

	local handler = _handlers[channelName]
	if handler == nil then
		return false, "UNBOUND_CHANNEL"
	end

	local ok, resultOrErr, handlerReason = pcall(handler, player, payload)
	if not ok then
		return false, "handler_error"
	end
	return resultOrErr == true, handlerReason
end

function NetRouter.SendToClient(player: PlayerLike, s2cChannel: string, payload: any): boolean
	if not isRoblox then
		return true
	end
	local remote = _remotes[s2cChannel]
	if remote == nil then
		return false
	end
	remote:FireClient(player :: any, payload)
	return true
end

function NetRouter.Broadcast(s2cChannel: string, payload: any): number
	if not isRoblox then
		return 1
	end
	local remote = _remotes[s2cChannel]
	if remote == nil then
		return 0
	end
	remote:FireAllClients(payload)
	local Players = game:GetService("Players")
	return #Players:GetPlayers()
end

function NetRouter.FireNearby(
	s2cChannel: string,
	worldPos: Vector3,
	radiusStuds: number,
	payload: any
): number
	if not isRoblox then
		return 1
	end
	local remote = _remotes[s2cChannel]
	if remote == nil then
		return 0
	end
	local radiusSq = radiusStuds * radiusStuds
	local Players = game:GetService("Players")
	local sent = 0
	for _, player in ipairs(Players:GetPlayers()) do
		local character = player.Character
		local root = if character ~= nil
			then (character.PrimaryPart or character:FindFirstChild("HumanoidRootPart"))
			else nil
		if root ~= nil and root:IsA("BasePart") then
			local delta = root.Position - worldPos
			if delta:Dot(delta) <= radiusSq then
				remote:FireClient(player, payload)
				sent += 1
			end
		end
	end
	return sent
end

local function ensureRemote(remotesFolder: Instance, channelName: string, reliability: string?): any
	local wantUnreliable = (reliability == "unreliable")
	local expectedClass = if wantUnreliable then "UnreliableRemoteEvent" else "RemoteEvent"
	local existing = remotesFolder:FindFirstChild(channelName)
	if existing ~= nil then
		if existing.ClassName == expectedClass then
			return existing
		end
		existing:Destroy()
	end
	local remote = Instance.new(expectedClass) :: any
	remote.Name = channelName
	remote.Parent = remotesFolder
	return remote
end

function NetRouter.CleanupPlayer(playerOrId: PlayerLike | number): ()
	local userId = if typeof(playerOrId) == "number"
		then math.floor(playerOrId)
		else math.floor(playerOrId.UserId)
	_buckets[userId] = nil
end

function NetRouter.Start(): ()
	if _started then
		return
	end
	_started = true

	-- Push initial PolicySnapshot as soon as PolicyGate resolves for a loaded player
	PolicyGate.OnPolicyFetched:Connect(function(player: any, snapshot: any)
		NetRouter.SendToClient(player, NetContract.S2C.PolicySnapshot, snapshot)
	end)
	DataService.OnPlayerLoaded:Connect(function(player: any)
		-- Also push cached/fail-safe restricted policy immediately if not yet fetched
		NetRouter.SendToClient(
			player,
			NetContract.S2C.PolicySnapshot,
			PolicyGate.GetPolicySnapshot(player)
		)
	end)
	DataService.OnPlayerRemoving:Connect(function(player: any)
		NetRouter.CleanupPlayer(player)
	end)

	if not isRoblox then
		return
	end

	local ReplicatedStorage = game:GetService("ReplicatedStorage")
	local Players = game:GetService("Players")

	local remotesFolder = ReplicatedStorage:FindFirstChild("Remotes")
	if remotesFolder == nil then
		local folder = Instance.new("Folder")
		folder.Name = "Remotes"
		folder.Parent = ReplicatedStorage
		remotesFolder = folder
	end

	-- Create reliable/unreliable RemoteEvents for every registered C2S & S2C channel (ZERO RemoteFunctions)
	for channelName, spec in pairs(NetContract.CHANNELS) do
		local remote = ensureRemote(remotesFolder :: Instance, channelName, spec.reliability)
		_remotes[channelName] = remote
		remote.OnServerEvent:Connect(function(player: Player, payload: any)
			local ok, reason = NetRouter.DispatchIntent(player :: any, channelName, payload)
			if not ok and reason ~= nil then
				NetRouter.SendToClient(player :: any, NetContract.S2C.IntentRejected, {
					channel = channelName,
					reason = reason,
				})
			end
		end)
	end

	for _, channelName in pairs(NetContract.S2C) do
		local spec = NetContract.S2C_SPECS[channelName]
		local reliability = if spec ~= nil then spec.reliability else "reliable"
		local remote = ensureRemote(remotesFolder :: Instance, channelName, reliability)
		_remotes[channelName] = remote
	end

	Players.PlayerRemoving:Connect(function(player: Player)
		NetRouter.CleanupPlayer(player :: any)
	end)
end

function NetRouter.ResetForTests(): ()
	_handlers = {}
	_buckets = {}
	_remotes = {}
	_clockFn = os.clock
	_started = false
end

return NetRouter
