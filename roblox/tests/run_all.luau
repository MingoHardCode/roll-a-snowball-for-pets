--!strict
-- Roll A Snowball For Pets! (V6.6) Headless Unit, Financial Stress & Red-Team Fuzz Suite
-- Runs cleanly in Lune (`lune run tests/run_all.luau`) and passes Selene + StyLua + luau-lsp.

local ArmCoordinateUtil = require("../src/shared/ArmCoordinateUtil")
local NetContract = require("../src/shared/NetContract")
local AssetContract = require("../src/shared/AssetContract")
local AssetFallbackBuilder = require("../src/shared/AssetFallbackBuilder")
local WorldConfig = require("../src/config/WorldConfig")
local ShopConfig = require("../src/config/ShopConfig")
local PetConfig = require("../src/config/PetConfig")
local UpgradeConfig = require("../src/config/UpgradeConfig")
local LiveOpsConfig = require("../src/config/LiveOpsConfig")

local SaveCompat = require("../src/server/core/SaveCompat")
local DataService = require("../src/server/core/DataService")
local ReceiptProcessor = require("../src/server/core/ReceiptProcessor")
local PolicyGate = require("../src/server/core/PolicyGate")
local NetRouter = require("../src/server/core/NetRouter")
local ArmAllocator = require("../src/server/core/ArmAllocator")

local EconomyService = require("../src/server/services/EconomyService")
local PetService = require("../src/server/services/PetService")
local YardService = require("../src/server/services/YardService")
local TrackService = require("../src/server/services/TrackService")
local MonetizationService = require("../src/server/services/MonetizationService")

local passed = 0
local failed = 0
local failureMessages: { string } = {}

local function approxEqual(a: number, b: number, eps: number?): boolean
	local tolerance = eps or 1e-4
	return math.abs(a - b) <= tolerance
end

local function expect(condition: boolean, message: string): ()
	if not condition then
		error(message, 2)
	end
end

local function runTest(name: string, fn: () -> ()): ()
	local ok, err = pcall(fn :: () -> any)
	if ok then
		passed += 1
		print(string.format("[PASS] %s", name))
	else
		failed += 1
		local msg = string.format("[FAIL] %s -> %s", name, tostring(err))
		table.insert(failureMessages, msg)
		print(msg)
	end
end

type MockStoreState = {
	backing: { [string]: { [string]: any } },
	snapshots: { [string]: { [string]: any } },
	writeCount: number,
	failNextLoad: boolean,
	failNextSave: boolean,
	sessionEndCallbacks: { [string]: { () -> () } },
}

local function createMockStore(): (DataService.StoreAdapter, MockStoreState)
	local state: MockStoreState = {
		backing = {},
		snapshots = {},
		writeCount = 0,
		failNextLoad = false,
		failNextSave = false,
		sessionEndCallbacks = {},
	}

	local function getStoreMap(storeName: string): { [string]: any }
		local map = state.backing[storeName]
		if map == nil then
			map = {}
			state.backing[storeName] = map
		end
		return map
	end

	local adapter: DataService.StoreAdapter = {
		StartSessionAsync = function(
			storeName: string,
			key: string
		): (DataService.SessionHandle?, string?)
			if state.failNextLoad then
				state.failNextLoad = false
				return nil, "simulated_datastore_outage"
			end

			local storeMap = getStoreMap(storeName)
			local existing = storeMap[key]
			local data = if existing ~= nil
				then SaveCompat.deepClone(existing)
				else SaveCompat.createDefaultSave(1700000000)

			local active = true
			local cbKey = storeName .. ":" .. key
			local callbacks: { () -> () } = {}
			state.sessionEndCallbacks[cbKey] = callbacks

			local handle: DataService.SessionHandle
			handle = {
				Data = data,
				IsActive = function()
					return active
				end,
				Save = function()
					if not active then
						return false, "session_inactive"
					end
					if state.failNextSave then
						state.failNextSave = false
						return false, "simulated_write_error_502"
					end
					state.writeCount += 1
					storeMap[key] = SaveCompat.deepClone(handle.Data)
					return true, nil
				end,
				EndSession = function()
					if active then
						state.writeCount += 1
						storeMap[key] = SaveCompat.deepClone(handle.Data)
						active = false
					end
				end,
				OnSessionEnd = {
					Connect = function(_self: any, fn: () -> ())
						table.insert(callbacks, fn)
						return {
							Disconnect = function() end,
						}
					end,
				},
			}
			return handle, nil
		end,

		ReadSnapshotAsync = function(
			storeName: string,
			key: string,
			versionId: string
		): (any?, string?)
			local snapKey = storeName .. ":" .. key
			local versions = state.snapshots[snapKey]
			if versions == nil or versions[versionId] == nil then
				return nil, "version_not_found"
			end
			return SaveCompat.deepClone(versions[versionId]), nil
		end,

		WriteSnapshotAsync = function(
			storeName: string,
			key: string,
			data: SaveCompat.PlayerSaveData
		): (boolean, string?)
			local storeMap = getStoreMap(storeName)
			state.writeCount += 1
			storeMap[key] = SaveCompat.deepClone(data)
			return true, nil
		end,
	}

	return adapter, state
end

local function listContains(list: { string }, target: string): boolean
	for _, value in ipairs(list) do
		if value == target then
			return true
		end
	end
	return false
end

-- ============================================================================
-- SUITE 1: ArmCoordinateUtil (V6.6 O(1) 3-Step Math & Hysteresis)
-- ============================================================================

runTest("1.1 ArmCoordinateUtil Hub subzones (center / market / boost avenue)", function()
	local r0 = ArmCoordinateUtil.worldToArmLocal(0, 0)
	expect(
		r0.zone == "hub" and r0.hubSubzone == "center_fountain",
		"Origin must be center_fountain"
	)
	expect(r0.armIndex == nil, "Hub must have nil armIndex")

	local r7 = ArmCoordinateUtil.worldToArmLocal(7, 0)
	expect(r7.zone == "hub" and r7.hubSubzone == "center_fountain", "r=7 must be center_fountain")

	local r12 = ArmCoordinateUtil.worldToArmLocal(0, -12)
	expect(r12.zone == "hub" and r12.hubSubzone == "inner_market", "r=12 must be inner_market")

	local r16 = ArmCoordinateUtil.worldToArmLocal(-16, 0)
	expect(r16.zone == "hub" and r16.hubSubzone == "inner_market", "r=16 must be inner_market")

	local r22 = ArmCoordinateUtil.worldToArmLocal(22, 0)
	expect(r22.zone == "hub" and r22.hubSubzone == "boost_avenue", "r=22 must be boost_avenue")

	local r26 = ArmCoordinateUtil.worldToArmLocal(0, 26)
	expect(r26.zone == "hub" and r26.hubSubzone == "boost_avenue", "r=26 must be boost_avenue")
end)

runTest("1.2 ArmCoordinateUtil NE 45-deg Boss Bridge OBB & Boss Arena circle", function()
	local invSqrt2 = math.sqrt(0.5)

	-- Center of bridge at r = 36m along NE (+X, -Z)
	local bMid = ArmCoordinateUtil.worldToArmLocal(36 * invSqrt2, -36 * invSqrt2)
	expect(bMid.zone == "boss_bridge", "NE r=36 must be boss_bridge, got " .. bMid.zone)
	expect(approxEqual(bMid.localForward, 36.0, 1e-3), "Bridge localForward should be ~36")
	expect(approxEqual(bMid.localLateral, 0.0, 1e-3), "Bridge center perp should be ~0")

	-- Near lateral edge of bridge (|perp| = 2.9m <= 3.0m)
	local bEdge = ArmCoordinateUtil.worldToArmLocal(
		38 * invSqrt2 + 2.9 * invSqrt2,
		-38 * invSqrt2 + 2.9 * invSqrt2
	)
	expect(bEdge.zone == "boss_bridge", "Bridge |perp|=2.9 must stay on boss_bridge")

	-- Outside bridge width (|perp| = 3.5m > 3.0m) -> cloud_sea_oob
	local bOut = ArmCoordinateUtil.worldToArmLocal(
		38 * invSqrt2 + 3.5 * invSqrt2,
		-38 * invSqrt2 + 3.5 * invSqrt2
	)
	expect(bOut.zone == "cloud_sea_oob", "Off-bridge NE point must be cloud_sea_oob")

	-- Boss Arena center (52, -52) and inside radius 24m
	local arenaCenter = ArmCoordinateUtil.worldToArmLocal(52, -52)
	expect(arenaCenter.zone == "boss_arena", "Arena center (52,-52) must be boss_arena")

	local arenaEdge = ArmCoordinateUtil.worldToArmLocal(52 + 23.9, -52)
	expect(arenaEdge.zone == "boss_arena", "Arena r=23.9 must be boss_arena")

	local arenaOut = ArmCoordinateUtil.worldToArmLocal(52 + 24.5, -52)
	expect(arenaOut.zone ~= "boss_arena", "Arena r=24.5 must be outside boss_arena")
end)

runTest("1.3 ArmCoordinateUtil all 4 arms (0..3) & round-trip armLocalToWorld", function()
	local sampleCases = {
		{ forward = 35.0, lateral = 5.0, expectedZone = "yard_zone_a" },
		{ forward = 45.0, lateral = -3.0, expectedZone = "yard_divider" },
		{ forward = 50.0, lateral = 8.0, expectedZone = "yard_zone_b" },
		{ forward = 60.0, lateral = -4.0, expectedZone = "apron" },
		{ forward = 120.0, lateral = 20.0, expectedZone = "track" },
		{ forward = 180.0, lateral = -40.0, expectedZone = "track" },
	}

	for armIndex = 0, 3 do
		for _, c in ipairs(sampleCases) do
			local wx, wz = ArmCoordinateUtil.armLocalToWorld(armIndex, c.forward, c.lateral)
			local res = ArmCoordinateUtil.worldToArmLocal(wx, wz)
			expect(
				res.armIndex == armIndex,
				string.format(
					"Arm %d f=%g expected armIndex=%d got %s",
					armIndex,
					c.forward,
					armIndex,
					tostring(res.armIndex)
				)
			)
			expect(
				res.zone == c.expectedZone,
				string.format(
					"Arm %d f=%g expected zone=%s got %s",
					armIndex,
					c.forward,
					c.expectedZone,
					res.zone
				)
			)
			expect(approxEqual(res.localForward, c.forward), "Round-trip localForward mismatch")
			expect(approxEqual(res.localLateral, c.lateral), "Round-trip localLateral mismatch")
		end
	end

	-- Explicit cardinal sign verification
	expect(ArmCoordinateUtil.worldToArmLocal(0, -100).armIndex == 0, "North -Z must be Arm 0")
	expect(ArmCoordinateUtil.worldToArmLocal(100, 0).armIndex == 1, "East +X must be Arm 1")
	expect(ArmCoordinateUtil.worldToArmLocal(0, 100).armIndex == 2, "South +Z must be Arm 2")
	expect(ArmCoordinateUtil.worldToArmLocal(-100, 0).armIndex == 3, "West -X must be Arm 3")
end)

runTest("1.4 ArmCoordinateUtil trackHalfWidth at 62/84/140/196/228m & cloud_sea_oob", function()
	expect(approxEqual(ArmCoordinateUtil.trackHalfWidth(62.0), 17.0), "62m halfWidth must be 17")
	expect(approxEqual(ArmCoordinateUtil.trackHalfWidth(84.0), 17.0), "84m halfWidth must be 17")
	expect(
		approxEqual(ArmCoordinateUtil.trackHalfWidth(112.0), 42.5),
		"112m linear ramp midpoint must be 42.5"
	)
	expect(approxEqual(ArmCoordinateUtil.trackHalfWidth(140.0), 68.0), "140m halfWidth must be 68")
	expect(approxEqual(ArmCoordinateUtil.trackHalfWidth(196.0), 68.0), "196m halfWidth must be 68")
	expect(
		approxEqual(ArmCoordinateUtil.trackHalfWidth(212.0), 68.0 * math.sqrt(0.75), 1e-3),
		"212m rounded cap mismatch"
	)
	expect(approxEqual(ArmCoordinateUtil.trackHalfWidth(228.0), 0.0), "228m end cap must be 0")
	expect(approxEqual(ArmCoordinateUtil.trackHalfWidth(229.0), 0.0), ">228m must be 0")

	-- Lateral OOB at neck (halfWidth=17 at 75m)
	local oobNeck = ArmCoordinateUtil.worldToArmLocal(17.5, -75.0)
	expect(oobNeck.zone == "cloud_sea_oob", "Neck lat=17.5 must be cloud_sea_oob")

	-- Lateral OOB at belly (halfWidth=68 at 160m)
	local oobBelly = ArmCoordinateUtil.worldToArmLocal(160.0, 68.5)
	expect(oobBelly.zone == "cloud_sea_oob", "Belly lat=68.5 must be cloud_sea_oob")

	-- Longitudinal OOB past 228m
	local oobEnd = ArmCoordinateUtil.worldToArmLocal(0, -229.0)
	expect(oobEnd.zone == "cloud_sea_oob", "f=229m must be cloud_sea_oob")

	-- Inter-arm diagonal void (NW)
	local oobDiag = ArmCoordinateUtil.worldToArmLocal(-60, -60)
	expect(oobDiag.zone == "cloud_sea_oob", "NW diagonal void must be cloud_sea_oob")
end)

runTest("1.5 ArmCoordinateUtil 59/62/65/68m directional hysteresis boundaries", function()
	expect(ArmCoordinateUtil.HYSTERESIS.ROLL_TO_WALK_CASHOUT_FORWARD == 59.0, "Cashout line 59m")
	expect(ArmCoordinateUtil.HYSTERESIS.START_ARCH_FORWARD == 62.0, "Start arch 62m")
	expect(ArmCoordinateUtil.HYSTERESIS.WALK_TO_ROLL_FORWARD == 65.0, "Walk-to-roll 65m")
	expect(ArmCoordinateUtil.HYSTERESIS.NO_SPAWN_MIN_FORWARD == 68.0, "No-spawn min 68m")

	-- Rolling returning toward yard: no cashout at 64/62/59.1, cashout triggers at <= 59.0
	local m1, c1 = ArmCoordinateUtil.resolveLocomotionTransition("rolling", 64.0)
	expect(m1 == "rolling" and c1 == false, "Rolling at 64m must stay rolling")
	local m2, c2 = ArmCoordinateUtil.resolveLocomotionTransition("rolling", 62.0)
	expect(m2 == "rolling" and c2 == false, "Rolling at 62m arch must stay rolling")
	local m3, c3 = ArmCoordinateUtil.resolveLocomotionTransition("rolling", 59.0)
	expect(m3 == "walking" and c3 == true, "Rolling at 59m must cashout to walking")

	-- Walking heading onto track: stays walking at 59/62/64.9, switches to rolling at >= 65.0
	local m4, c4 = ArmCoordinateUtil.resolveLocomotionTransition("walking", 62.0)
	expect(m4 == "walking" and c4 == false, "Walking at 62m arch must stay walking")
	local m5, c5 = ArmCoordinateUtil.resolveLocomotionTransition("walking", 64.9)
	expect(m5 == "walking" and c5 == false, "Walking at 64.9m must stay walking")
	local m6, c6 = ArmCoordinateUtil.resolveLocomotionTransition("walking", 65.0)
	expect(m6 == "rolling" and c6 == false, "Walking at 65m must enter rolling without cashout")

	-- No-spawn buffer (< 68m forbidden, 68..228m allowed)
	expect(ArmCoordinateUtil.isSpawnAllowed(67.9) == false, "67.9m must forbid spawning")
	expect(ArmCoordinateUtil.isSpawnAllowed(68.0) == true, "68.0m must allow spawning")
	expect(ArmCoordinateUtil.isSpawnAllowed(228.0) == true, "228.0m must allow spawning")
	expect(ArmCoordinateUtil.isSpawnAllowed(228.1) == false, "228.1m must forbid spawning")
end)

-- ============================================================================
-- SUITE 2: SaveCompat (V5/V6.2 -> V6.6 Migration, NaN/Inf Scrubbing & Dedupe)
-- ============================================================================

runTest(
	"2.1 SaveCompat V5/V6.2 legacy migration adds V6.6 Yard & Meta fields losslessly",
	function()
		local legacyV5 = {
			version = 1,
			coins = 125000,
			totalCoinsEarned = 500000,
			totalRobuxSpent = 448,
			currentWorld = "w2",
			unlockedWorlds = { "w1", "w2" },
			pets = {
				{
					uid = "pet_veteran_1",
					speciesId = "w2_coral_crab",
					mutation = "gold",
					star = 2,
					sizeTier = "Mega",
					feedExp = 450,
					isEquipped = true,
					obtainedAt = 1699999000,
				},
			},
			discoveredSpeciesIds = { "w1_candy_bunny", "w2_coral_crab" },
			treeLevel = 7,
			rebirthCount = 2,
			ownedPasses = { "pass_a", "pass_c" },
			starterPackPurchased = true,
		}

		local migrated = SaveCompat.migrate(legacyV5, 1700000100)
		expect(migrated.version == SaveCompat.CURRENT_SAVE_VERSION, "Version must upgrade to 2")
		expect(migrated.coins == 125000, "Veteran coins must be preserved")
		expect(migrated.totalCoinsEarned == 500000, "totalCoinsEarned must be preserved")
		expect(migrated.currentWorld == "w2", "currentWorld must be preserved")
		expect(
			#migrated.pets == 1 and migrated.pets[1].uid == "pet_veteran_1",
			"Veteran pets preserved"
		)
		expect(migrated.yardShowcaseLevel == 1, "Default V6.6 yardShowcaseLevel must be 1")
		expect(migrated.activeYardSkin == "default", "Default V6.6 activeYardSkin must be default")
		expect(
			#migrated.ownedYardSkins == 1 and migrated.ownedYardSkins[1] == "default",
			"ownedYardSkins must include default"
		)
		expect(#migrated.unlockedSkyIslands == 0, "unlockedSkyIslands must default to empty table")
		expect(
			migrated.Meta ~= nil
				and typeof(migrated.Meta.ProcessedPurchaseIds) == "table"
				and #migrated.Meta.ProcessedPurchaseIds == 0,
			"Meta.ProcessedPurchaseIds must be initialized"
		)
	end
)

runTest("2.2 SaveCompat NaN/Inf/negative scrubbing, invalid ID filtering & dedupe", function()
	local nan = 0 / 0
	local corrupted = {
		version = nan,
		coins = nan,
		totalCoinsEarned = math.huge,
		totalRobuxSpent = -math.huge,
		currentWorld = "w99_hacked",
		unlockedWorlds = { "w2", "w2", "w99", "", "w1", 12345 :: any } :: { any },
		ownedPasses = { "pass_a", "pass_a", "pass_hacked", "pass_e", "" },
		yardShowcaseLevel = 8,
		activeYardSkin = "pastel_cyber", -- not owned -> must reset to default
		ownedYardSkins = { "arctic_xmas", "arctic_xmas", "invalid_skin" },
		unlockedSkyIslands = { "L1", "L1", "FAKE_ISLAND" },
		discoveredSpeciesIds = { "w1_bunny", "w1_bunny", "bad id with spaces", "" },
		treeLevel = -50,
		rebirthCount = math.huge,
		upgrades = {
			initialRadiusLevel = nan,
			rollGrowthLevel = -5,
			moveSpeedLevel = math.huge,
			staminaBootsLevel = 4.9,
		},
		pets = {
			{ uid = "ok_pet", speciesId = "w1_bunny", star = nan, feedExp = -100, isEquipped = 1 } :: any,
			{ uid = "bad uid", speciesId = "w1_bunny", star = 1, feedExp = 0 } :: any,
		} :: { any },
		Meta = {
			ProcessedPurchaseIds = { "pid_1", "pid_1", "pid_2", "", "bad pid" },
		},
	}

	local clean = SaveCompat.migrate(corrupted, 1700000200)
	expect(clean.coins == 0, "NaN coins must scrub to 0")
	expect(clean.totalCoinsEarned == 0, "+inf totalCoinsEarned must scrub to 0")
	expect(clean.totalRobuxSpent == 0, "-inf totalRobuxSpent must scrub to 0")
	expect(clean.currentWorld == "w1", "Invalid currentWorld must reset to w1")
	expect(#clean.unlockedWorlds == 2, "unlockedWorlds must dedupe and strip invalid")
	expect(listContains(clean.unlockedWorlds, "w1"), "w1 must always remain unlocked")
	expect(#clean.ownedPasses == 2, "ownedPasses must dedupe and filter invalid passes")
	expect(
		listContains(clean.ownedPasses, "pass_a") and listContains(clean.ownedPasses, "pass_e"),
		"Valid passes must survive"
	)
	expect(clean.activeYardSkin == "default", "Unowned activeYardSkin must reset to default")
	expect(
		listContains(clean.ownedYardSkins, "default")
			and listContains(clean.ownedYardSkins, "arctic_xmas")
			and #clean.ownedYardSkins == 2,
		"ownedYardSkins must dedupe & include default"
	)
	-- Stage 3 Level 8 requires 2 sky islands (L1, R1)
	expect(
		listContains(clean.unlockedSkyIslands, "L1")
			and listContains(clean.unlockedSkyIslands, "R1")
			and #clean.unlockedSkyIslands == 2,
		"Stage 3 Lv.8 must ensure L1 & R1 unlockedSkyIslands"
	)
	expect(#clean.discoveredSpeciesIds == 1, "discoveredSpeciesIds must dedupe & scrub bad IDs")
	expect(clean.treeLevel == 1 and clean.rebirthCount == 0, "treeLevel/rebirthCount scrubbed")
	expect(
		clean.upgrades.initialRadiusLevel == 1
			and clean.upgrades.rollGrowthLevel == 1
			and clean.upgrades.moveSpeedLevel == 1
			and clean.upgrades.staminaBootsLevel == 4,
		"Upgrades NaN/Inf/float must sanitize cleanly"
	)
	expect(
		#clean.pets == 1 and clean.pets[1].star == 0 and clean.pets[1].feedExp == 0,
		"Pet scrubbed"
	)
	expect(
		#clean.Meta.ProcessedPurchaseIds == 2,
		"ProcessedPurchaseIds must dedupe & scrub bad IDs"
	)
end)

-- ============================================================================
-- SUITE 3: DataService + ReceiptProcessor Financial Stress & Red-Team Suite
-- ============================================================================

runTest("3.1 DataService load failure kicks player & NEVER overwrites veteran save", function()
	DataService.ResetForTests()
	local adapter, storeState = createMockStore()

	-- Seed veteran save in backing store
	local key = DataService.getPlayerKey(1001)
	storeState.backing[DataService.STORE_NAMES.STUDIO] = {
		[key] = {
			version = 2,
			coins = 9999999,
			totalCoinsEarned = 9999999,
			ownedPasses = { "pass_a", "pass_c" },
			yardShowcaseLevel = 7,
		},
	}

	local kickedPlayers: { { userId: number, reason: string } } = {}
	DataService.Init({
		adapter = adapter,
		isStudio = true,
		clockFn = function()
			return 1700001000
		end,
		kickFn = function(player, reason)
			table.insert(kickedPlayers, { userId = player.UserId, reason = reason })
		end,
	})

	storeState.failNextLoad = true
	local ok, data, err = DataService.LoadPlayer({ UserId = 1001, Name = "VeteranPlayer" })
	expect(ok == false and data == nil and err ~= nil, "Load failure must return false, nil, err")
	expect(
		#kickedPlayers == 1 and kickedPlayers[1].userId == 1001,
		"Player must be kicked on load fail"
	)
	expect(DataService.IsSessionActive(1001) == false, "Session must NOT be active after load fail")
	expect(storeState.writeCount == 0, "Load failure must perform ZERO DataStore writes")
	expect(
		storeState.backing[DataService.STORE_NAMES.STUDIO][key].coins == 9999999,
		"Veteran save coins MUST remain untouched"
	)
end)

runTest("3.2 ProcessReceipt while profile unloaded or frozen returns NotProcessedYet", function()
	DataService.ResetForTests()
	ReceiptProcessor.ResetForTests()
	local adapter, storeState = createMockStore()

	DataService.Init({
		adapter = adapter,
		isStudio = true,
		clockFn = function()
			return 1700002000
		end,
		kickFn = function() end,
	})
	ReceiptProcessor.Init({
		clockFn = function()
			return 1700002000
		end,
	})

	-- Player 2001 never loaded
	local decision1 = ReceiptProcessor.HandleReceipt({
		PlayerId = 2001,
		PurchaseId = "rcpt_unloaded_1",
		ProductId = ShopConfig.DEV_PRODUCTS.starter_pack.productId,
	})
	expect(
		decision1 == ReceiptProcessor.DECISIONS.NotProcessedYet,
		"Unloaded profile must return NotProcessedYet"
	)

	-- Player 2002 loads, then OnSessionEnd freezes session
	local loadOk = DataService.LoadPlayer({ UserId = 2002, Name = "Hopper" })
	expect(loadOk == true, "Player 2002 should load")
	local cbKey = DataService.STORE_NAMES.STUDIO .. ":" .. DataService.getPlayerKey(2002)
	for _, fn in ipairs(storeState.sessionEndCallbacks[cbKey]) do
		fn()
	end
	expect(DataService.IsSessionActive(2002) == false, "Session must freeze on OnSessionEnd")

	local decision2 = ReceiptProcessor.HandleReceipt({
		PlayerId = 2002,
		PurchaseId = "rcpt_frozen_1",
		ProductId = ShopConfig.DEV_PRODUCTS.starter_pack.productId,
	})
	expect(
		decision2 == ReceiptProcessor.DECISIONS.NotProcessedYet,
		"Frozen/ended session must return NotProcessedYet"
	)
end)

runTest("3.3 ProcessReceipt happy path grants once, persists & rejects duplicate replay", function()
	DataService.ResetForTests()
	ReceiptProcessor.ResetForTests()
	local adapter, storeState = createMockStore()

	DataService.Init({
		adapter = adapter,
		isStudio = true,
		clockFn = function()
			return 1700003000
		end,
		kickFn = function() end,
	})
	ReceiptProcessor.Init({
		clockFn = function()
			return 1700003000
		end,
	})

	local loadOk, data = DataService.LoadPlayer({ UserId = 3001, Name = "Buyer" })
	expect(loadOk and data ~= nil, "Player 3001 must load")
	local saveData = data :: SaveCompat.PlayerSaveData

	local receipt = {
		PlayerId = 3001,
		PurchaseId = "rcpt_starter_unique_001",
		ProductId = ShopConfig.DEV_PRODUCTS.starter_pack.productId,
	}

	local d1 = ReceiptProcessor.HandleReceipt(receipt)
	expect(
		d1 == ReceiptProcessor.DECISIONS.PurchaseGranted,
		"Happy path must return PurchaseGranted"
	)
	expect(saveData.starterPackPurchased == true, "starterPackPurchased must be true")
	expect(saveData.coins == 2500, "Starter pack must grant 2500 coins")
	expect(saveData.totalRobuxSpent == 49, "totalRobuxSpent must increment by 49")
	expect(
		#saveData.pets == 1 and saveData.pets[1].speciesId == "w1_golden_reindeer",
		"Pet granted"
	)
	expect(
		SaveCompat.hasProcessedPurchaseId(saveData, "rcpt_starter_unique_001"),
		"PurchaseId must be stored in Meta.ProcessedPurchaseIds"
	)
	expect(#saveData.Meta.PurchaseAuditLog == 1, "Audit log must record purchase")
	expect(storeState.writeCount == 1, "SaveNow must write to backing store immediately")

	-- Replay exact same PurchaseId twice -> PurchaseGranted with ZERO double-grant
	local d2 = ReceiptProcessor.HandleReceipt(receipt)
	local d3 = ReceiptProcessor.HandleReceipt(receipt)
	expect(d2 == ReceiptProcessor.DECISIONS.PurchaseGranted, "Duplicate replay must return Granted")
	expect(d3 == ReceiptProcessor.DECISIONS.PurchaseGranted, "3rd replay must return Granted")
	expect(saveData.coins == 2500, "Duplicate replay MUST NOT double-grant coins")
	expect(#saveData.pets == 1, "Duplicate replay MUST NOT double-grant pet")
	expect(saveData.totalRobuxSpent == 49, "Duplicate replay MUST NOT double-count Robux")
	expect(
		storeState.writeCount == 1,
		"Duplicate replay MUST NOT trigger redundant DataStore write"
	)
end)

runTest("3.4 ProcessReceipt DataStore write failure rolls back cleanly & allows retry", function()
	DataService.ResetForTests()
	ReceiptProcessor.ResetForTests()
	local adapter, storeState = createMockStore()

	local serverEventsFired = 0
	DataService.Init({
		adapter = adapter,
		isStudio = true,
		clockFn = function()
			return 1700004000
		end,
		kickFn = function() end,
	})
	ReceiptProcessor.Init({
		clockFn = function()
			return 1700004000
		end,
		onServerEventFn = function()
			serverEventsFired += 1
		end,
	})

	local loadOk, data = DataService.LoadPlayer({ UserId = 4001, Name = "RollbackTest" })
	expect(loadOk and data ~= nil, "Player 4001 must load")
	local saveData = data :: SaveCompat.PlayerSaveData
	saveData.coins = 100

	-- Inject DataStore write failure during dev_gold_rain purchase
	storeState.failNextSave = true
	local receipt = {
		PlayerId = 4001,
		PurchaseId = "rcpt_gold_rain_retry_001",
		ProductId = ShopConfig.DEV_PRODUCTS.dev_gold_rain.productId,
	}

	local dFail = ReceiptProcessor.HandleReceipt(receipt)
	expect(
		dFail == ReceiptProcessor.DECISIONS.NotProcessedYet,
		"SaveNow failure MUST return NotProcessedYet"
	)
	expect(saveData.coins == 100, "Coins MUST roll back to 100 on write failure")
	expect(saveData.totalRobuxSpent == 0, "totalRobuxSpent MUST roll back to 0")
	expect(
		not SaveCompat.hasProcessedPurchaseId(saveData, "rcpt_gold_rain_retry_001"),
		"PurchaseId MUST be rolled back so Roblox retry succeeds"
	)
	expect(#saveData.Meta.PurchaseAuditLog == 0, "PurchaseAuditLog MUST be rolled back")
	expect(serverEventsFired == 0, "Server-wide event MUST NOT fire when SaveNow fails")

	-- Same check for Yard Skin write failure rollback
	storeState.failNextSave = true
	local skinReceipt = {
		PlayerId = 4001,
		PurchaseId = "rcpt_skin_retry_001",
		ProductId = ShopConfig.DEV_PRODUCTS.skin_arctic_xmas.productId,
	}
	local dSkinFail = ReceiptProcessor.HandleReceipt(skinReceipt)
	expect(
		dSkinFail == ReceiptProcessor.DECISIONS.NotProcessedYet,
		"Skin write fail -> NotProcessedYet"
	)
	expect(saveData.activeYardSkin == "default", "activeYardSkin MUST roll back to default")
	expect(#saveData.ownedYardSkins == 1, "ownedYardSkins MUST roll back to {default}")

	-- Now DataStore recovers; Roblox retries exact same PurchaseId -> succeeds cleanly!
	local dRetry = ReceiptProcessor.HandleReceipt(receipt)
	expect(
		dRetry == ReceiptProcessor.DECISIONS.PurchaseGranted,
		"Retry after recovery must succeed"
	)
	expect(saveData.coins == 5100, "Retry must grant 5000 coins exactly once (100 + 5000)")
	expect(saveData.totalRobuxSpent == 79, "Retry must record 79 R$")
	expect(serverEventsFired == 1, "Server-wide event must fire once after durable save succeeds")
end)

runTest(
	"3.5 ProcessReceipt ring buffer caps at 200 PurchaseIds without unbounded growth",
	function()
		DataService.ResetForTests()
		ReceiptProcessor.ResetForTests()
		local adapter, _storeState = createMockStore()

		DataService.Init({
			adapter = adapter,
			isStudio = true,
			clockFn = function()
				return 1700005000
			end,
			kickFn = function() end,
		})
		ReceiptProcessor.Init({
			clockFn = function()
				return 1700005000
			end,
		})

		local loadOk, data = DataService.LoadPlayer({ UserId = 5001, Name = "WhaleStress" })
		expect(loadOk and data ~= nil, "Player 5001 must load")
		local saveData = data :: SaveCompat.PlayerSaveData

		local productId = ShopConfig.DEV_PRODUCTS.dev_feast_meal.productId
		for i = 1, 235 do
			local d = ReceiptProcessor.HandleReceipt({
				PlayerId = 5001,
				PurchaseId = string.format("rcpt_bulk_%03d", i),
				ProductId = productId,
			})
			expect(
				d == ReceiptProcessor.DECISIONS.PurchaseGranted,
				"Bulk receipt " .. i .. " failed"
			)
		end

		expect(
			#saveData.Meta.ProcessedPurchaseIds == SaveCompat.MAX_PROCESSED_PURCHASE_IDS,
			string.format(
				"Ring buffer must stay capped at %d, got %d",
				SaveCompat.MAX_PROCESSED_PURCHASE_IDS,
				#saveData.Meta.ProcessedPurchaseIds
			)
		)
		expect(
			not SaveCompat.hasProcessedPurchaseId(saveData, "rcpt_bulk_001"),
			"Oldest PurchaseId #1 must be evicted"
		)
		expect(
			SaveCompat.hasProcessedPurchaseId(saveData, "rcpt_bulk_235"),
			"Newest PurchaseId #235 must be retained"
		)
		expect(
			#saveData.Meta.PurchaseAuditLog <= SaveCompat.MAX_PURCHASE_AUDIT_ENTRIES,
			"PurchaseAuditLog must stay bounded"
		)

		-- Replay #235 -> zero double grant
		local expBefore = saveData.feastExpBonus
		local dReplay = ReceiptProcessor.HandleReceipt({
			PlayerId = 5001,
			PurchaseId = "rcpt_bulk_235",
			ProductId = productId,
		})
		expect(dReplay == ReceiptProcessor.DECISIONS.PurchaseGranted, "Replay #235 -> Granted")
		expect(
			saveData.feastExpBonus == expBefore,
			"Replay #235 must not double-grant feastExpBonus"
		)
	end
)

runTest(
	"3.6 GamePass A-E monotonic union preserves passes on API timeout & merges web buys",
	function()
		DataService.ResetForTests()
		ReceiptProcessor.ResetForTests()
		local adapter, storeState = createMockStore()

		local key = DataService.getPlayerKey(6001)
		storeState.backing[DataService.STORE_NAMES.STUDIO] = {
			[key] = {
				version = 2,
				coins = 500,
				ownedPasses = { "pass_a" },
			},
		}

		local sleepCalls: { number } = {}
		DataService.Init({
			adapter = adapter,
			isStudio = true,
			clockFn = function()
				return 1700006000
			end,
			kickFn = function() end,
		})
		ReceiptProcessor.Init({
			clockFn = function()
				return 1700006000
			end,
			sleepFn = function(sec)
				table.insert(sleepCalls, sec)
			end,
			ownsPassFn = function(_uid, _gpId)
				return false, "HTTP 504 Gateway Timeout"
			end,
			maxPassRetries = 3,
		})

		local loadOk, data = DataService.LoadPlayer({ UserId = 6001, Name = "PassHolder" })
		expect(loadOk and data ~= nil, "Player 6001 must load")
		local saveData = data :: SaveCompat.PlayerSaveData

		-- Transient API timeout across all 5 passes -> MUST NEVER revoke pass_a
		local apiOk1, added1 = ReceiptProcessor.SyncGamePasses(6001)
		expect(apiOk1 == false and #added1 == 0, "All-timeout sync returns false, {}")
		expect(
			listContains(saveData.ownedPasses, "pass_a") and #saveData.ownedPasses == 1,
			"Owned pass_a MUST NEVER be revoked on transient API timeout"
		)
		expect(#sleepCalls == 10, "5 passes x 2 retry sleeps = 10 exponential backoff waits")

		-- Player buys pass_c & pass_e on Roblox web store -> monotonic union merges cleanly
		ReceiptProcessor.Init({
			clockFn = function()
				return 1700006010
			end,
			sleepFn = function() end,
			ownsPassFn = function(_uid, gpId)
				if
					gpId == ShopConfig.PASSES.pass_c.gamePassId
					or gpId == ShopConfig.PASSES.pass_e.gamePassId
				then
					return true, nil
				end
				-- Simulate pass_a returning false transiently from stale web cache: STILL never revoked!
				return false, nil
			end,
			maxPassRetries = 2,
		})

		local apiOk2, added2 = ReceiptProcessor.SyncGamePasses(6001)
		expect(apiOk2 == true and #added2 == 2, "Web purchases pass_c & pass_e must merge cleanly")
		expect(
			listContains(saveData.ownedPasses, "pass_a")
				and listContains(saveData.ownedPasses, "pass_c")
				and listContains(saveData.ownedPasses, "pass_e"),
			"Monotonic union must contain pass_a + pass_c + pass_e"
		)
		expect(storeState.writeCount >= 1, "Merged GamePasses must flush via SaveNow")
	end
)

runTest(
	"3.7 Studio_Dev vs Prod_V1 DataStore isolation, BindToClose drain & RestoreSnapshot",
	function()
		local studioName = DataService.resolveStoreName(true)
		local prodName = DataService.resolveStoreName(false)
		expect(studioName == "RollASnowball_Studio_Dev", "Studio store name mismatch")
		expect(prodName == "RollASnowball_Prod_V1", "Prod store name mismatch")
		expect(studioName ~= prodName, "Studio and Prod DataStores must be strictly isolated")

		DataService.ResetForTests()
		local adapter, storeState = createMockStore()

		-- Write in Prod_V1 mode
		DataService.Init({
			adapter = adapter,
			isStudio = false,
			clockFn = function()
				return 1700007000
			end,
			kickFn = function() end,
		})
		expect(DataService.GetActiveStoreName() == prodName, "Active store must be Prod_V1")

		local okProd, prodData = DataService.LoadPlayer({ UserId = 7001, Name = "ProdUser" })
		expect(okProd and prodData ~= nil, "Prod player must load")
		local pData = prodData :: SaveCompat.PlayerSaveData
		pData.coins = 77777
		local drained = DataService.BindToCloseDrain()
		expect(drained == 1, "BindToCloseDrain must flush and release 1 active session")
		expect(DataService.IsSessionActive(7001) == false, "Session must be closed after drain")

		local key = DataService.getPlayerKey(7001)
		expect(
			storeState.backing[prodName] ~= nil and storeState.backing[prodName][key].coins == 77777,
			"Prod_V1 store must hold 77777 coins"
		)
		expect(
			storeState.backing[studioName] == nil or storeState.backing[studioName][key] == nil,
			"Studio_Dev store must NOT be contaminated by Prod_V1 write"
		)

		-- 30-day RestoreSnapshot rollback test
		storeState.snapshots[prodName .. ":" .. key] = {
			v_backup_day3 = {
				version = 2,
				coins = 55555,
				yardShowcaseLevel = 5,
				ownedPasses = { "pass_b" },
			},
		}
		local restoredOk, restoredData = DataService.RestoreSnapshot(7001, "v_backup_day3")
		expect(restoredOk and restoredData ~= nil, "RestoreSnapshot must succeed")
		expect((restoredData :: SaveCompat.PlayerSaveData).coins == 55555, "Restored coins = 55555")
		expect(
			storeState.backing[prodName][key].coins == 55555,
			"Restored snapshot must be persisted to Prod_V1"
		)
	end
)

-- ============================================================================
-- SUITE 4: NetRouter + NetContract Red-Team Exploit Fuzzing
-- ============================================================================

runTest(
	"4.1 NetContract & NetRouter reject NaN, +/-Inf, wrong types, oversize & bad IDs",
	function()
		NetRouter.ResetForTests()
		PolicyGate.ResetForTests()

		local mockTime = 100.0
		NetRouter.Init({
			clockFn = function()
				return mockTime
			end,
		})

		local handlerInvocations = 0
		for channelName in pairs(NetContract.CHANNELS) do
			NetRouter.RegisterHandler(channelName, function()
				handlerInvocations += 1
				return true, nil
			end)
		end

		local nan = 0 / 0
		expect(NetContract.isFiniteNumber(nan) == false, "NaN must fail isFiniteNumber")
		expect(NetContract.isFiniteNumber(math.huge) == false, "+inf must fail isFiniteNumber")
		expect(NetContract.isFiniteNumber(-math.huge) == false, "-inf must fail isFiniteNumber")
		expect(NetContract.isFiniteNumber("42") == false, "string must fail isFiniteNumber")
		expect(NetContract.isValidString(string.rep("A", 65)) == false, ">64 char string rejected")
		expect(NetContract.isValidString("") == false, "empty string rejected")
		expect(NetContract.isValidString("hello\0world") == false, "control char string rejected")

		-- Use distinct mock user IDs per fuzz case so rate limiter does not mask payload validation
		local fuzzCases: { { uid: number, channel: string, payload: any, label: string } } = {
			{ uid = 9001, channel = "NonExistentChannel", payload = {}, label = "unknown channel" },
			{
				uid = 9002,
				channel = NetContract.C2S.RequestCashoutPop,
				payload = { clientForward = nan },
				label = "NaN clientForward",
			},
			{
				uid = 9003,
				channel = NetContract.C2S.RequestCashoutPop,
				payload = { clientForward = math.huge },
				label = "+inf clientForward",
			},
			{
				uid = 9004,
				channel = NetContract.C2S.RequestCashoutPop,
				payload = { clientForward = -math.huge },
				label = "-inf clientForward",
			},
			{
				uid = 9005,
				channel = NetContract.C2S.RequestUpgrade,
				payload = "not_a_table",
				label = "wrong payload type (string)",
			},
			{
				uid = 9006,
				channel = NetContract.C2S.RequestUpgrade,
				payload = { upgradeId = "infinite_coins_exploit", count = 1 },
				label = "unknown upgradeId",
			},
			{
				uid = 9007,
				channel = NetContract.C2S.RequestUpgrade,
				payload = { upgradeId = string.rep("x", 80), count = 1 },
				label = "oversized upgradeId (>64 chars)",
			},
			{
				uid = 9008,
				channel = NetContract.C2S.RequestUpgrade,
				payload = { upgradeId = "move_speed", count = nan },
				label = "NaN upgrade count",
			},
			{
				uid = 9009,
				channel = NetContract.C2S.RequestUpgrade,
				payload = { upgradeId = "move_speed", count = 9999 },
				label = "out-of-bounds upgrade count",
			},
			{
				uid = 9010,
				channel = NetContract.C2S.RequestSwitchWorld,
				payload = { worldId = "../w4" },
				label = "path traversal worldId",
			},
			{
				uid = 9011,
				channel = NetContract.C2S.RequestUpgradeYard,
				payload = { targetLevel = 11 },
				label = "yard level > 10",
			},
			{
				uid = 9012,
				channel = NetContract.C2S.RequestUpgradeYard,
				payload = { targetLevel = 2.5 },
				label = "non-integer yard level",
			},
			{
				uid = 9013,
				channel = NetContract.C2S.RequestEquipYardSkin,
				payload = { skinId = "admin_dev_skin" },
				label = "unknown yard skin",
			},
			{
				uid = 9014,
				channel = NetContract.C2S.RequestVisitBonus,
				payload = { hostUserId = -1 },
				label = "negative hostUserId",
			},
		}

		for _, fc in ipairs(fuzzCases) do
			local ok, reason = NetRouter.DispatchIntent({ UserId = fc.uid }, fc.channel, fc.payload)
			expect(
				ok == false and reason ~= nil,
				"Fuzz case MUST be rejected: " .. fc.label .. " (got ok=true)"
			)
		end
		expect(handlerInvocations == 0, "Zero malicious fuzz payloads may ever reach a handler")
	end
)

runTest("4.2 NetRouter per-player token-bucket rate-limit flood protection & isolation", function()
	NetRouter.ResetForTests()
	local mockTime = 200.0
	NetRouter.Init({
		clockFn = function()
			return mockTime
		end,
	})

	local acceptedCount = 0
	NetRouter.RegisterHandler(NetContract.C2S.RequestUpgrade, function()
		acceptedCount += 1
		return true, nil
	end)

	local flooder = { UserId = 9101 }
	local bystander = { UserId = 9102 }
	local validPayload = { upgradeId = "initial_radius", count = 1 }

	-- RequestUpgrade burstCapacity = 8, maxRatePerSec = 5
	for i = 1, 8 do
		local ok = NetRouter.DispatchIntent(flooder, NetContract.C2S.RequestUpgrade, validPayload)
		expect(ok == true, "Burst request " .. i .. " should pass")
	end

	-- 9th & 10th immediate flood intents MUST be rate-limited
	local ok9, reason9 =
		NetRouter.DispatchIntent(flooder, NetContract.C2S.RequestUpgrade, validPayload)
	local ok10, reason10 =
		NetRouter.DispatchIntent(flooder, NetContract.C2S.RequestUpgrade, validPayload)
	expect(ok9 == false and reason9 == "rate_limited", "9th rapid intent must be rate_limited")
	expect(ok10 == false and reason10 == "rate_limited", "10th rapid intent must be rate_limited")

	-- Bystander player MUST NOT be affected by flooder's exhausted bucket
	local okBystander =
		NetRouter.DispatchIntent(bystander, NetContract.C2S.RequestUpgrade, validPayload)
	expect(okBystander == true, "Rate limit must be isolated per player")

	-- Advance clock by 1.0s -> refills 5 tokens
	mockTime += 1.0
	for i = 1, 5 do
		local ok = NetRouter.DispatchIntent(flooder, NetContract.C2S.RequestUpgrade, validPayload)
		expect(ok == true, "Refilled token " .. i .. " should pass")
	end
	local okAfterRefill, reasonAfterRefill =
		NetRouter.DispatchIntent(flooder, NetContract.C2S.RequestUpgrade, validPayload)
	expect(
		okAfterRefill == false and reasonAfterRefill == "rate_limited",
		"6th post-refill intent must be rate_limited"
	)
	expect(acceptedCount == 14, "Expected exactly 14 accepted intents (8 + 1 + 5)")
end)

-- ============================================================================
-- SUITE 5: PolicyGate Global Compliance (Paid RNG Blocked, Deterministic Allowed)
-- ============================================================================

runTest(
	"5.1 PolicyGate fail-safe restricted blocks paid RNG & allows deterministic Yard/Skins",
	function()
		PolicyGate.ResetForTests()
		NetRouter.ResetForTests()
		NetRouter.Init({
			clockFn = function()
				return 300.0
			end,
		})

		local paidSpinCalled = false
		local freeSpinCalled = false
		NetRouter.RegisterHandler(NetContract.C2S.RequestPaidSpin, function()
			paidSpinCalled = true
			return true, nil
		end)
		NetRouter.RegisterHandler(NetContract.C2S.RequestFreeSpin, function()
			freeSpinCalled = true
			return true, nil
		end)

		-- Unfetched player defaults to fail-safe restricted
		expect(
			PolicyGate.CanUsePaidRandom(8000) == false,
			"Unfetched player must default to paid-random restricted"
		)

		-- Restricted player (e.g., NL / BE / UK under-18)
		PolicyGate.Init({
			clockFn = function()
				return 1700008000
			end,
			getPolicyFn = function(player)
				if player.UserId == 8001 then
					return {
						ArePaidRandomItemsRestricted = true,
						IsSubjectToChinaPolicies = false,
						AllowedExternalLinkReferences = {},
					},
						nil
				elseif player.UserId == 8002 then
					return {
						ArePaidRandomItemsRestricted = false,
						IsSubjectToChinaPolicies = false,
						AllowedExternalLinkReferences = { "Discord" },
					},
						nil
				end
				return nil, "PolicyService timeout"
			end,
		})

		local restrictedPlayer = { UserId = 8001 }
		local unrestrictedPlayer = { UserId = 8002 }
		local errorPlayer = { UserId = 8003 }

		local snapRestricted = PolicyGate.FetchPolicyForPlayer(restrictedPlayer)
		expect(snapRestricted.arePaidRandomItemsRestricted == true, "8001 must be restricted")
		expect(PolicyGate.CanUsePaidRandom(restrictedPlayer) == false, "8001 cannot use paid RNG")

		-- Server hard-blocks RequestPaidSpin for restricted player
		local paidOk, paidReason = NetRouter.DispatchIntent(
			restrictedPlayer,
			NetContract.C2S.RequestPaidSpin,
			{ rolls = 1 }
		)
		expect(
			paidOk == false and paidReason == "paid_random_restricted",
			"Restricted player paid spin MUST be blocked server-side"
		)
		expect(paidSpinCalled == false, "Paid spin handler must NOT execute for restricted player")

		-- Free tickets spin MUST still work for restricted player
		local freeOk = NetRouter.DispatchIntent(
			restrictedPlayer,
			NetContract.C2S.RequestFreeSpin,
			{ rolls = 1 }
		)
		expect(freeOk == true and freeSpinCalled == true, "Free spin tickets must remain allowed")

		-- Deterministic Yard Lv.1-10, Skins, Sky Islands, Starter Pack & Passes MUST pass globally
		local deterministicSkus = {
			"starter_pack",
			"dev_plot_deed_stage1",
			"dev_terrace_upgrade_stage2",
			"dev_sky_island_unlock",
			"dev_sky_chain_bundle",
			"skin_arctic_xmas",
			"skin_tropical_resort",
			"skin_pastel_cyber",
			"skin_festive_newyear",
			"pass_a",
			"pass_b",
			"pass_c",
			"pass_d",
			"pass_e",
		}
		for _, skuId in ipairs(deterministicSkus) do
			local canBuy, skuErr = PolicyGate.CanPurchaseSku(restrictedPlayer, skuId)
			expect(
				canBuy == true and skuErr == nil,
				"Deterministic SKU must pass in restricted regions: " .. skuId
			)
		end

		-- Unknown SKU rejected
		local badSkuOk, badSkuErr =
			PolicyGate.CanPurchaseSku(restrictedPlayer, "mystery_lootbox_999")
		expect(badSkuOk == false and badSkuErr == "unknown_sku", "Unknown SKU must be rejected")

		-- API timeout falls back safely to restricted
		local snapError = PolicyGate.FetchPolicyForPlayer(errorPlayer)
		expect(
			snapError.arePaidRandomItemsRestricted == true
				and snapError.isFallbackRestricted == true,
			"PolicyService API failure must fail-safe restricted"
		)

		-- Unrestricted player CAN invoke RequestPaidSpin
		PolicyGate.FetchPolicyForPlayer(unrestrictedPlayer)
		local paidOk2 = NetRouter.DispatchIntent(
			unrestrictedPlayer,
			NetContract.C2S.RequestPaidSpin,
			{ rolls = 1 }
		)
		expect(
			paidOk2 == true and paidSpinCalled == true,
			"Unrestricted player paid spin should pass"
		)
	end
)

-- ============================================================================
-- SUITE 6: V6.6 AssetContract, AssetFallbackBuilder & WorldConfig Invariants
-- ============================================================================

runTest(
	"6.1 AssetContract, AssetFallbackBuilder (0 Humanoid/Scripts) & WorldConfig invariants",
	function()
		expect(WorldConfig.CORE_CODEX_SPECIES_COUNT == 40, "CORE_CODEX_SPECIES_COUNT must be 40")
		expect(PetConfig.TOTAL_SPECIES_COUNT == 44, "TOTAL_SPECIES_COUNT must be 44")
		expect(UpgradeConfig.TREE_UPGRADE.maxLevel == 50, "TREE_UPGRADE maxLevel must be 50")
		expect(LiveOpsConfig.FREE_SPIN_COOLDOWN_SEC == 300, "FREE_SPIN_COOLDOWN_SEC must be 300")
		expect(WorldConfig.WORLDS.w1.economyTierMultiplier == 1, "W1 multiplier = 1")
		expect(WorldConfig.WORLDS.w2.economyTierMultiplier == 6, "W2 multiplier = 6")
		expect(WorldConfig.WORLDS.w3.economyTierMultiplier == 48, "W3 multiplier = 48")
		expect(WorldConfig.WORLDS.w4.economyTierMultiplier == 300, "W4 multiplier = 300")

		local baseW2, discountedW2, hasDiscount = WorldConfig.getEffectiveUnlockCost("w2", 8)
		expect(baseW2 == 15000 and discountedW2 == 10500 and hasDiscount == true, "W2 30% discount")

		expect(AssetContract.ENVELOPE_CAPS.ALLOW_PET_HUMANOID == false, "Zero pet Humanoids")
		expect(AssetContract.ENVELOPE_CAPS.MAX_CANDIES_PER_ACTIVE_ARM == 28, "Candy cap = 28")
		expect(AssetContract.ENVELOPE_CAPS.MAX_WILD_PETS_PER_ACTIVE_ARM == 28, "Wild pet cap = 28")
		expect(AssetContract.ENVELOPE_CAPS.STREAMING_MIN_RADIUS_STUDS == 160, "StreamingMin = 160")
		expect(
			AssetContract.ENVELOPE_CAPS.STREAMING_TARGET_RADIUS_STUDS == 768,
			"StreamingTarget = 768"
		)

		local kinds: { AssetFallbackBuilder.FallbackAssetKind } = {
			"pet" :: AssetFallbackBuilder.FallbackAssetKind,
			"candy" :: AssetFallbackBuilder.FallbackAssetKind,
			"stall" :: AssetFallbackBuilder.FallbackAssetKind,
			"prop" :: AssetFallbackBuilder.FallbackAssetKind,
			"track_mount" :: AssetFallbackBuilder.FallbackAssetKind,
		}
		for i = 1, #kinds do
			local kind: AssetFallbackBuilder.FallbackAssetKind = kinds[i]
			local spec = AssetFallbackBuilder.buildSpec(kind, "test_asset")
			expect(spec.hasHumanoid == false, kind .. " fallback must NEVER create Humanoid")
			expect(spec.scriptCount == 0, kind .. " fallback must have 0 embedded scripts")
			if kind == "pet" or kind == "candy" then
				expect(spec.hasStickAttachment == true, kind .. " must have StickAttachment")
			end
		end
	end
)

-- ============================================================================
-- SUITE 7: NetRouter Fail-Closed Unbound Channels & Sprint 1 C2S Fuzzing
-- ============================================================================

runTest("7.1 NetRouter unbound C2S channel fails closed with UNBOUND_CHANNEL", function()
	NetRouter.ResetForTests()
	PolicyGate.ResetForTests()
	NetRouter.Init({
		clockFn = function()
			return 500.0
		end,
	})

	local channelsToProbe = {
		NetContract.C2S.RequestUpgrade,
		NetContract.C2S.RequestCashoutPop,
		NetContract.C2S.RequestEquipPet,
		NetContract.C2S.RequestTrackPickup,
		NetContract.C2S.RequestUpgradeYard,
	}

	local samplePayloads: { [string]: any } = {
		[NetContract.C2S.RequestUpgrade] = { upgradeId = "initial_radius", count = 1 },
		[NetContract.C2S.RequestCashoutPop] = { clientForward = 58.5 },
		[NetContract.C2S.RequestEquipPet] = { petUid = "pet_1", slotIndex = 1 },
		[NetContract.C2S.RequestTrackPickup] = {
			pickupKind = "candy",
			worldId = "w1",
			localForward = 80.0,
			localLateral = 0.0,
			entityId = "candy_1",
		},
		[NetContract.C2S.RequestUpgradeYard] = { targetLevel = 2 },
	}

	for idx, ch in ipairs(channelsToProbe) do
		local ok, reason =
			NetRouter.DispatchIntent({ UserId = 12000 + idx }, ch, samplePayloads[ch])
		expect(
			ok == false and reason == "UNBOUND_CHANNEL",
			"Unbound channel "
				.. ch
				.. " must fail closed with UNBOUND_CHANNEL, got "
				.. tostring(reason)
		)
	end
end)

runTest("7.2 NetContract rejects malformed/NaN/XSS/out-of-range Sprint 1 C2S payloads", function()
	NetRouter.ResetForTests()
	PolicyGate.ResetForTests()
	NetRouter.Init({
		clockFn = function()
			return 600.0
		end,
	})

	local handlerCalls = 0
	for channelName in pairs(NetContract.CHANNELS) do
		NetRouter.RegisterHandler(channelName, function()
			handlerCalls += 1
			return true, nil
		end)
	end

	local nan = 0 / 0
	local fuzzCases: { { uid: number, channel: string, payload: any, label: string } } = {
		{
			uid = 12101,
			channel = NetContract.C2S.RequestEquipPet,
			payload = { petUid = "../bad_uid", slotIndex = 1 },
			label = "bad petUid chars",
		},
		{
			uid = 12102,
			channel = NetContract.C2S.RequestEquipPet,
			payload = { petUid = "pet_1", slotIndex = 21 },
			label = "slotIndex > 20",
		},
		{
			uid = 12103,
			channel = NetContract.C2S.RequestUnequipPet,
			payload = { petUid = "" },
			label = "empty unequip petUid",
		},
		{
			uid = 12104,
			channel = NetContract.C2S.RequestMergePets,
			payload = { petUids = { "p1", "p1", "p2" } },
			label = "duplicate petUids in merge",
		},
		{
			uid = 12105,
			channel = NetContract.C2S.RequestMergePets,
			payload = { petUids = { "p1", "p2" } },
			label = "merge with != 3 pets",
		},
		{
			uid = 12106,
			channel = NetContract.C2S.RequestFeedPet,
			payload = { petUid = "p1", amount = nan },
			label = "NaN feed amount",
		},
		{
			uid = 12107,
			channel = NetContract.C2S.RequestMeltPets,
			payload = { petUids = {} },
			label = "empty melt list",
		},
		{
			uid = 12108,
			channel = NetContract.C2S.RequestUpgradeTree,
			payload = { count = 99 },
			label = "tree upgrade count > 10",
		},
		{
			uid = 12109,
			channel = NetContract.C2S.RequestTrackPickup,
			payload = {
				pickupKind = "gold_hack",
				worldId = "w1",
				localForward = 90.0,
				localLateral = 0,
				entityId = "candy_1",
			},
			label = "invalid pickupKind",
		},
		{
			uid = 12110,
			channel = NetContract.C2S.RequestTrackPickup,
			payload = {
				pickupKind = "candy",
				worldId = "w1",
				localForward = 30.0,
				localLateral = 0,
				entityId = "candy_1",
			},
			label = "pickup localForward out of bounds (<58)",
		},
		{
			uid = 12111,
			channel = NetContract.C2S.RequestBreakFragileWall,
			payload = { wallId = "w1_wall_1", localForward = math.huge },
			label = "+inf wall localForward",
		},
		{
			uid = 12112,
			channel = NetContract.C2S.RequestBossHit,
			payload = { clientDiameter = 9999 },
			label = "boss hit oversized clientDiameter",
		},
		{
			uid = 12113,
			channel = NetContract.C2S.RequestToggleAutoRoll,
			payload = { enabled = "yes" },
			label = "non-boolean autoRoll enabled",
		},
		{
			uid = 12114,
			channel = NetContract.C2S.RequestToggleAutoMelt,
			payload = { enabled = 1 },
			label = "numeric autoMelt enabled",
		},
	}

	for _, fc in ipairs(fuzzCases) do
		local ok, reason = NetRouter.DispatchIntent({ UserId = fc.uid }, fc.channel, fc.payload)
		expect(
			ok == false and reason ~= nil,
			"Sprint 1 fuzz case must reject: " .. fc.label .. " (got ok=true)"
		)
	end
	expect(handlerCalls == 0, "Zero malicious Sprint 1 fuzz payloads may reach any handler")
end)

-- ============================================================================
-- SUITE 8: ArmAllocator 4-Player Slot Cap, Janitor Cleanup & Reuse
-- ============================================================================

runTest("8.1 ArmAllocator assigns 4 arms, rejects 5th player, and reuses released slot", function()
	ArmAllocator.ResetForTests()
	ArmAllocator.Init()

	local allocatedEvents: { { uid: number, arm: number } } = {}
	local releasedEvents: { { uid: number, arm: number } } = {}
	ArmAllocator.OnArmAllocated:Connect(function(uid: number, arm: number)
		table.insert(allocatedEvents, { uid = uid, arm = arm })
	end)
	ArmAllocator.OnArmReleased:Connect(function(uid: number, arm: number)
		table.insert(releasedEvents, { uid = uid, arm = arm })
	end)

	local a0, e0 = ArmAllocator.AllocateArm({ UserId = 101 })
	local a1, e1 = ArmAllocator.AllocateArm({ UserId = 102 })
	local a2, e2 = ArmAllocator.AllocateArm({ UserId = 103 })
	local a3, e3 = ArmAllocator.AllocateArm({ UserId = 104 })
	expect(a0 == 0 and e0 == nil, "Player 101 -> Arm 0")
	expect(a1 == 1 and e1 == nil, "Player 102 -> Arm 1")
	expect(a2 == 2 and e2 == nil, "Player 103 -> Arm 2")
	expect(a3 == 3 and e3 == nil, "Player 104 -> Arm 3")

	-- Idempotent repeat allocation for existing occupant
	local a1Again, e1Again = ArmAllocator.AllocateArm(102)
	expect(a1Again == 1 and e1Again == nil, "Re-allocating player 102 returns existing Arm 1")

	-- 5th player rejected cleanly
	local a4, e4 = ArmAllocator.AllocateArm({ UserId = 105 })
	expect(a4 == nil and e4 == "NO_FREE_ARM", "5th player must be rejected with NO_FREE_ARM")

	-- Janitor cleanup hook verification + release Arm 1
	local janitorCleaned = false
	local j1 = ArmAllocator.GetPlayerJanitor(102)
	expect(j1 ~= nil, "Player 102 must have a Janitor")
	if j1 ~= nil then
		j1:Add(function()
			janitorCleaned = true
		end, true)
	end
	expect(ArmAllocator.ReleaseArm(102) == true, "ReleaseArm(102) must return true")
	expect(janitorCleaned == true, "ReleaseArm must execute Janitor cleanup")
	expect(ArmAllocator.GetArm(102) == nil, "Player 102 arm must be nil after release")
	expect(ArmAllocator.GetOccupant(1) == nil, "Arm 1 must be vacant after release")

	-- 5th player now claims freed Arm 1
	local a4Retry, e4Retry = ArmAllocator.AllocateArm({ UserId = 105 })
	expect(a4Retry == 1 and e4Retry == nil, "Player 105 must claim freed Arm 1")
	expect(#allocatedEvents == 5 and #releasedEvents == 1, "Allocation/release signal counts match")

	-- Verify canonical spawn coordinates (46.5m * 4 = 186 studs North -Z for Arm 0)
	local sx, sy, sz = ArmAllocator.GetSpawnCoordinates(0)
	expect(
		approxEqual(sx, 0, 1e-3) and approxEqual(sy, 4.0, 1e-3) and approxEqual(sz, -186.0, 1e-3),
		"Arm 0 spawn coords = (0, 4, -186) studs"
	)
end)

-- ============================================================================
-- SUITE 9: ReceiptProcessor Anti-Double-Charge Compensation, Wheel, Potion & Pass Robux
-- ============================================================================

runTest(
	"9.1 ReceiptProcessor compensates duplicate starter_pack, maxed yard/sky_islands & duplicate skin",
	function()
		DataService.ResetForTests()
		ReceiptProcessor.ResetForTests()
		PolicyGate.ResetForTests()
		local adapter, _state = createMockStore()

		DataService.Init({
			adapter = adapter,
			isStudio = true,
			clockFn = function()
				return 1700010000
			end,
			kickFn = function() end,
		})
		ReceiptProcessor.Init({
			clockFn = function()
				return 1700010000
			end,
		})

		local compLog: { { skuId: string, comp: boolean, reason: string? } } = {}
		ReceiptProcessor.OnPurchaseGranted:Connect(function(_uid, productDef, _d, wasComp, reason)
			table.insert(compLog, {
				skuId = productDef.id,
				comp = wasComp == true,
				reason = reason,
			})
		end)

		local ok, rawData = DataService.LoadPlayer({ UserId = 13001, Name = "CompTester" })
		expect(ok and rawData ~= nil, "Load CompTester")
		local data = rawData :: SaveCompat.PlayerSaveData

		-- 1) First starter_pack grants pet + 2500 coins + 600s portable_beam voucher
		local d1 = ReceiptProcessor.HandleReceipt({
			PlayerId = 13001,
			PurchaseId = "rcpt_sp_first",
			ProductId = ShopConfig.DEV_PRODUCTS.starter_pack.productId,
		})
		expect(d1 == ReceiptProcessor.DECISIONS.PurchaseGranted, "First starter_pack granted")
		expect(data.coins == 2500, "First starter_pack gives 2500 coins")
		expect(
			(data.trialVouchers.portable_beam or 0) == 1700010600,
			"Grants 600s portable_beam voucher"
		)

		-- 2) Duplicate starter_pack -> NEVER consumes R$ for nothing; grants fallback coins + ticket + exp
		local coinsBeforeSp2 = data.coins
		local d2 = ReceiptProcessor.HandleReceipt({
			PlayerId = 13001,
			PurchaseId = "rcpt_sp_dup",
			ProductId = ShopConfig.DEV_PRODUCTS.starter_pack.productId,
		})
		expect(
			d2 == ReceiptProcessor.DECISIONS.PurchaseGranted,
			"Dup starter_pack granted with comp"
		)
		expect(
			data.coins >= coinsBeforeSp2 + 5000,
			"Dup starter_pack grants >= 5000 fallback coins"
		)
		expect(
			data.spinTickets == 1 and data.feastExpBonus == 300,
			"Dup starter_pack grants ticket & exp"
		)

		-- 3) Maxed yard_level_min (already Lv.6 buying Lv.3 & Lv.6 deeds) -> grants coins + exp + spinTickets
		data.yardShowcaseLevel = 6
		local ticketsBeforeYard = data.spinTickets
		local d3 = ReceiptProcessor.HandleReceipt({
			PlayerId = 13001,
			PurchaseId = "rcpt_yard_s1_dup",
			ProductId = ShopConfig.DEV_PRODUCTS.dev_plot_deed_stage1.productId,
		})
		local d4 = ReceiptProcessor.HandleReceipt({
			PlayerId = 13001,
			PurchaseId = "rcpt_yard_s2_dup",
			ProductId = ShopConfig.DEV_PRODUCTS.dev_terrace_upgrade_stage2.productId,
		})
		expect(
			d3 == ReceiptProcessor.DECISIONS.PurchaseGranted
				and d4 == ReceiptProcessor.DECISIONS.PurchaseGranted,
			"Maxed yard deeds compensated"
		)
		expect(data.spinTickets == ticketsBeforeYard + 3, "79R$ -> +1 ticket, 149R$ -> +2 tickets")

		-- 4) Partial sky_island_all (3 islands already unlocked) -> pro-rata tiered compensation
		data.unlockedSkyIslands = { "L1", "R1", "L2" }
		local ticketsBeforePartial = data.spinTickets
		local coinsBeforePartial = data.coins
		local d5 = ReceiptProcessor.HandleReceipt({
			PlayerId = 13001,
			PurchaseId = "rcpt_sky_partial",
			ProductId = ShopConfig.DEV_PRODUCTS.dev_sky_chain_bundle.productId,
		})
		expect(d5 == ReceiptProcessor.DECISIONS.PurchaseGranted, "Partial sky chain granted")
		expect(
			#data.unlockedSkyIslands == 4 and data.yardShowcaseLevel == 10,
			"All 4 sky islands unlocked & Lv.10"
		)
		expect(
			data.coins > coinsBeforePartial and data.spinTickets == ticketsBeforePartial + 3,
			"Pro-rata tiered comp granted"
		)

		-- 5) Fully maxed sky_island_all -> full maxed compensation
		local ticketsBeforeMaxed = data.spinTickets
		local d6 = ReceiptProcessor.HandleReceipt({
			PlayerId = 13001,
			PurchaseId = "rcpt_sky_maxed",
			ProductId = ShopConfig.DEV_PRODUCTS.dev_sky_chain_bundle.productId,
		})
		expect(
			d6 == ReceiptProcessor.DECISIONS.PurchaseGranted
				and data.spinTickets == ticketsBeforeMaxed + 3,
			"Maxed sky chain comp granted"
		)

		-- 6) Duplicate yard_skin -> equips + compensates coins + 1 ticket
		data.ownedYardSkins = { "default", "arctic_xmas" }
		local ticketsBeforeSkin = data.spinTickets
		local coinsBeforeSkin = data.coins
		local d7 = ReceiptProcessor.HandleReceipt({
			PlayerId = 13001,
			PurchaseId = "rcpt_skin_dup",
			ProductId = ShopConfig.DEV_PRODUCTS.skin_arctic_xmas.productId,
		})
		expect(d7 == ReceiptProcessor.DECISIONS.PurchaseGranted, "Dup skin granted with comp")
		expect(data.activeYardSkin == "arctic_xmas", "Dup skin still equipped")
		expect(
			data.coins > coinsBeforeSkin and data.spinTickets == ticketsBeforeSkin + 1,
			"Dup skin grants fallback coins + ticket"
		)

		expect(#compLog == 7 and compLog[1].comp == false, "First starter_pack not flagged comp")
		expect(compLog[2].reason == "duplicate_starter_pack_compensated", "Comp reason 2")
		expect(compLog[3].reason == "yard_level_already_reached_compensated", "Comp reason 3")
		expect(compLog[5].reason == "sky_chain_partial_compensated", "Comp reason 5")
		expect(compLog[6].reason == "sky_chain_maxed_compensated", "Comp reason 6")
		expect(compLog[7].reason == "duplicate_yard_skin_compensated", "Comp reason 7")
	end
)

runTest(
	"9.2 ReceiptProcessor handles wheel_spin (policy-restricted fallback), potion & web Pass Robux sync",
	function()
		DataService.ResetForTests()
		ReceiptProcessor.ResetForTests()
		PolicyGate.ResetForTests()
		local adapter, _state = createMockStore()

		DataService.Init({
			adapter = adapter,
			isStudio = true,
			clockFn = function()
				return 1700011000
			end,
			kickFn = function() end,
		})
		PolicyGate.Init({
			clockFn = function()
				return 1700011000
			end,
			getPolicyFn = function(player)
				if player.UserId == 13101 then
					return {
						ArePaidRandomItemsRestricted = true,
						IsSubjectToChinaPolicies = false,
						AllowedExternalLinkReferences = {},
					},
						nil
				end
				return {
					ArePaidRandomItemsRestricted = false,
					IsSubjectToChinaPolicies = false,
					AllowedExternalLinkReferences = {},
				},
					nil
			end,
		})
		ReceiptProcessor.Init({
			clockFn = function()
				return 1700011000
			end,
			sleepFn = function() end,
			ownsPassFn = function(_uid, gpId)
				return gpId == ShopConfig.PASSES.pass_b.gamePassId
					or gpId == ShopConfig.PASSES.pass_d.gamePassId,
					nil
			end,
			maxPassRetries = 1,
		})

		local okR, dataR = DataService.LoadPlayer({ UserId = 13101, Name = "RestrictedBuyer" })
		local okU, dataU = DataService.LoadPlayer({ UserId = 13102, Name = "UnrestrictedBuyer" })
		expect(okR and dataR ~= nil and okU and dataU ~= nil, "Load policy test players")
		local saveR = dataR :: SaveCompat.PlayerSaveData
		local saveU = dataU :: SaveCompat.PlayerSaveData

		PolicyGate.FetchPolicyForPlayer({ UserId = 13101 })
		PolicyGate.FetchPolicyForPlayer({ UserId = 13102 })

		-- Restricted player buying wheel_spin_10 -> 0 spinTickets added; receives deterministic coins + exp
		local dRes = ReceiptProcessor.HandleReceipt({
			PlayerId = 13101,
			PurchaseId = "rcpt_wheel_restricted",
			ProductId = ShopConfig.DEV_PRODUCTS.dev_wheel_spin_10.productId,
		})
		expect(
			dRes == ReceiptProcessor.DECISIONS.PurchaseGranted,
			"Restricted wheel fallback granted"
		)
		expect(saveR.spinTickets == 0, "Restricted player MUST NOT receive paid spinTickets")
		expect(
			saveR.coins >= 249 * 120 and saveR.feastExpBonus >= 249 * 5,
			"Restricted fallback coins + exp granted"
		)

		-- Unrestricted player buying wheel_spin_10 + potion -> +10 tickets & +1 coins_2x potion
		local dUnr = ReceiptProcessor.HandleReceipt({
			PlayerId = 13102,
			PurchaseId = "rcpt_wheel_unrestricted",
			ProductId = ShopConfig.DEV_PRODUCTS.dev_wheel_spin_10.productId,
		})
		local dPot = ReceiptProcessor.HandleReceipt({
			PlayerId = 13102,
			PurchaseId = "rcpt_potion_coins",
			ProductId = ShopConfig.DEV_PRODUCTS.dev_potion_coins_2x.productId,
		})
		expect(
			dUnr == ReceiptProcessor.DECISIONS.PurchaseGranted
				and dPot == ReceiptProcessor.DECISIONS.PurchaseGranted,
			"Unrestricted wheel + potion granted"
		)
		expect(saveU.spinTickets == 10, "Unrestricted wheel_spin_10 grants 10 spinTickets")
		expect(
			saveU.potionInventory.coins_2x == 1,
			"dev_potion_coins_2x increments potionInventory"
		)

		-- SyncGamePasses adds priceRobux to totalRobuxSpent ONCE (pass_b 199 + pass_d 249 = 448)
		local spentBeforeSync = saveU.totalRobuxSpent
		local syncOk1, added1 = ReceiptProcessor.SyncGamePasses(13102)
		expect(syncOk1 and #added1 == 2, "SyncGamePasses merges 2 web passes")
		expect(
			saveU.totalRobuxSpent == spentBeforeSync + 199 + 249,
			"SyncGamePasses must add web pass priceRobux to totalRobuxSpent"
		)
		local syncOk2, added2 = ReceiptProcessor.SyncGamePasses(13102)
		expect(syncOk2 and #added2 == 0, "2nd SyncGamePasses finds 0 new passes")
		expect(
			saveU.totalRobuxSpent == spentBeforeSync + 199 + 249,
			"Repeated SyncGamePasses MUST NOT double-count totalRobuxSpent"
		)
	end
)

-- ============================================================================
-- SUITE 10: DataService Async Save Failure Rollback & ProfileStore Envelope Restore
-- ============================================================================

runTest(
	"10.1 DataService SaveNow failure rolls back potion/wheel & fires OnPlayerLoaded/Removing",
	function()
		DataService.ResetForTests()
		ReceiptProcessor.ResetForTests()
		PolicyGate.ResetForTests()
		local adapter, storeState = createMockStore()

		local lifecycleEvents: { string } = {}
		DataService.Init({
			adapter = adapter,
			isStudio = true,
			clockFn = function()
				return 1700012000
			end,
			kickFn = function() end,
		})
		ReceiptProcessor.Init({
			clockFn = function()
				return 1700012000
			end,
		})

		DataService.OnPlayerLoaded:Connect(function(p)
			table.insert(lifecycleEvents, "loaded:" .. tostring(p.UserId))
		end)
		DataService.OnPlayerRemoving:Connect(function(p)
			table.insert(lifecycleEvents, "removing:" .. tostring(p.UserId))
		end)

		local grantedSignalFired = 0
		ReceiptProcessor.OnPurchaseGranted:Connect(function()
			grantedSignalFired += 1
		end)

		local loadOk, rawData = DataService.LoadPlayer({ UserId = 14001, Name = "RollbackAsync" })
		expect(loadOk and rawData ~= nil, "Player 14001 loaded")
		local data = rawData :: SaveCompat.PlayerSaveData

		-- Simulate async SaveNow timeout/failure on potion purchase
		storeState.failNextSave = true
		local dFail = ReceiptProcessor.HandleReceipt({
			PlayerId = 14001,
			PurchaseId = "rcpt_potion_fail",
			ProductId = ShopConfig.DEV_PRODUCTS.dev_potion_luck_2x.productId,
		})
		expect(
			dFail == ReceiptProcessor.DECISIONS.NotProcessedYet,
			"Save failure -> NotProcessedYet"
		)
		expect((data.potionInventory.luck_2x or 0) == 0, "Potion inventory rolled back")
		expect(data.totalRobuxSpent == 0, "totalRobuxSpent rolled back")
		expect(grantedSignalFired == 0, "OnPurchaseGranted must NOT fire when SaveNow fails")

		-- ReleasePlayer fires OnPlayerRemoving
		expect(DataService.ReleasePlayer(14001) == true, "ReleasePlayer succeeds")
		expect(
			#lifecycleEvents == 2
				and lifecycleEvents[1] == "loaded:14001"
				and lifecycleEvents[2] == "removing:14001",
			"Lifecycle signals ordered"
		)
	end
)

runTest(
	"10.2 DataService RestoreSnapshot unwraps ProfileStore {Data, MetaData} envelope",
	function()
		DataService.ResetForTests()
		local adapter, storeState = createMockStore()

		DataService.Init({
			adapter = adapter,
			isStudio = false,
			clockFn = function()
				return 1700013000
			end,
			kickFn = function() end,
		})

		local prodStore = DataService.STORE_NAMES.PROD
		local key = DataService.getPlayerKey(14002)
		storeState.snapshots[prodStore .. ":" .. key] = {
			v_env_1 = {
				Data = {
					version = 2,
					coins = 88888,
					yardShowcaseLevel = 9,
					unlockedSkyIslands = { "L1", "R1", "L2" },
				},
				MetaData = {
					ProfileCreateTime = 1700000000,
					SessionLoadCount = 4,
				},
				GlobalUpdates = { 0, {} } :: { any },
			},
		}

		-- Offline restore unwraps envelope and writes clean save
		local okOff, dataOff = DataService.RestoreSnapshot(14002, "v_env_1")
		expect(okOff and dataOff ~= nil, "Offline envelope RestoreSnapshot succeeds")
		expect((dataOff :: SaveCompat.PlayerSaveData).coins == 88888, "Unwrapped coins == 88888")
		expect(
			storeState.backing[prodStore][key].yardShowcaseLevel == 9,
			"Persisted yardShowcaseLevel == 9"
		)

		-- Online active restore updates live session & flushes SaveNow (and fails cleanly if SaveNow fails)
		local okLoad = DataService.LoadPlayer({ UserId = 14002, Name = "OnlineEnv" })
		expect(okLoad == true, "OnlineEnv loaded")
		storeState.snapshots[prodStore .. ":" .. key].v_env_2 = {
			Data = { version = 2, coins = 123456 },
			MetaData = { SessionLoadCount = 5 },
		}
		storeState.failNextSave = true
		local okOnFail = DataService.RestoreSnapshot(14002, "v_env_2")
		expect(okOnFail == false, "Online RestoreSnapshot returns false if SaveNow fails")

		local okOnPass, dataOnPass = DataService.RestoreSnapshot(14002, "v_env_2")
		expect(okOnPass and dataOnPass ~= nil, "Online RestoreSnapshot succeeds on recovery")
		local liveData = DataService.GetData(14002)
		expect(liveData ~= nil and liveData.coins == 123456, "Live session updated to 123456 coins")
	end
)

-- ============================================================================
-- SUITE 11: Sprint 1 End-to-End Service Smoke Loops & Anti-Cheat Authority
-- ============================================================================

local function bootstrapSprint1ServicesForTests(
	initialNowSec: number,
	restrictedUserIds: { [number]: boolean }?
): (MockStoreState, (deltaSec: number) -> number)
	DataService.ResetForTests()
	PolicyGate.ResetForTests()
	ReceiptProcessor.ResetForTests()
	NetRouter.ResetForTests()
	ArmAllocator.ResetForTests()
	EconomyService.ResetForTests()
	PetService.ResetForTests()
	YardService.ResetForTests()
	TrackService.ResetForTests()
	MonetizationService.ResetForTests()

	local adapter, storeState = createMockStore()
	local currentNow = initialNowSec
	local clock = function()
		return currentNow
	end
	local function advanceClock(deltaSec: number): number
		currentNow += deltaSec
		return currentNow
	end

	DataService.Init({
		adapter = adapter,
		isStudio = true,
		clockFn = clock,
		kickFn = function() end,
	})
	PolicyGate.Init({
		clockFn = clock,
		getPolicyFn = function(p)
			local isRestricted = restrictedUserIds ~= nil and restrictedUserIds[p.UserId] == true
			return {
				ArePaidRandomItemsRestricted = isRestricted,
				IsSubjectToChinaPolicies = false,
				AllowedExternalLinkReferences = {},
			},
				nil
		end,
	})
	ReceiptProcessor.Init({
		clockFn = clock,
		sleepFn = function() end,
		ownsPassFn = function()
			return false, nil
		end,
		maxPassRetries = 1,
	})
	NetRouter.Init({ clockFn = clock })
	ArmAllocator.Init()
	EconomyService.Init({ clockFn = clock })
	PetService.Init({
		clockFn = clock,
		rngFn = function()
			return 0.5
		end,
	})
	YardService.Init({ clockFn = clock })
	TrackService.Init({
		clockFn = clock,
		rngFn = function()
			return 0.5
		end,
	})
	MonetizationService.Init({
		clockFn = clock,
		rngFn = function()
			return 0.05
		end,
	})

	-- Mirror init.server.luau Start() order (services before DataService.Start)
	PolicyGate.Start()
	ReceiptProcessor.Start()
	NetRouter.Start()
	ArmAllocator.Start()
	EconomyService.Start()
	PetService.Start()
	YardService.Start()
	TrackService.Start()
	MonetizationService.Start()
	DataService.Start()

	return storeState, advanceClock
end

runTest(
	"11.1 EconomyService & YardService smoke loop (upgrades, rebirth, worlds, yard & visit)",
	function()
		local nowSec = 1700020000
		local _storeState, advanceClock = bootstrapSprint1ServicesForTests(nowSec, nil)

		local p1 = { UserId = 15001, Name = "EcoPlayer" }
		local p2 = { UserId = 15002, Name = "HostPlayer" }
		local ok1, raw1 = DataService.LoadPlayer(p1)
		local ok2, raw2 = DataService.LoadPlayer(p2)
		expect(ok1 and raw1 ~= nil and ok2 and raw2 ~= nil, "Load EcoPlayer & HostPlayer")
		local d1 = raw1 :: SaveCompat.PlayerSaveData
		local d2 = raw2 :: SaveCompat.PlayerSaveData
		d1.coins = 500000
		d2.yardShowcaseLevel = 5

		expect(
			ArmAllocator.GetArm(15001) == 0 and ArmAllocator.GetArm(15002) == 1,
			"Arms 0 & 1 assigned"
		)

		-- Upgrade snowball initial_radius
		local upOk = NetRouter.DispatchIntent(
			p1,
			NetContract.C2S.RequestUpgrade,
			{ upgradeId = "initial_radius", count = 2 }
		)
		expect(
			upOk == true and d1.upgrades.initialRadiusLevel == 3,
			"initial_radius upgraded to Lv.3"
		)

		-- Rebirth blocked below treeLevel 25, succeeds at 25
		local rebFail, rebReason = NetRouter.DispatchIntent(p1, NetContract.C2S.RequestRebirth, {})
		expect(rebFail == false and rebReason == "tree_level_too_low", "Rebirth blocked < Lv.25")
		d1.treeLevel = 25
		local rebOk = NetRouter.DispatchIntent(p1, NetContract.C2S.RequestRebirth, {})
		expect(
			rebOk == true and d1.treeLevel == 1 and d1.rebirthCount == 1,
			"Rebirth resets tree & adds +1"
		)

		-- Unlock & switch world w2
		local unlOk =
			NetRouter.DispatchIntent(p1, NetContract.C2S.RequestUnlockWorld, { worldId = "w2" })
		expect(unlOk == true and d1.currentWorld == "w2", "w2 unlocked and switched")
		local swOk =
			NetRouter.DispatchIntent(p1, NetContract.C2S.RequestSwitchWorld, { worldId = "w1" })
		expect(swOk == true and d1.currentWorld == "w1", "Switched back to w1")

		-- Yard sequential Lv.1 -> Lv.2 succeeds, skipping to Lv.4 rejected
		local ySkip, ySkipErr =
			NetRouter.DispatchIntent(p1, NetContract.C2S.RequestUpgradeYard, { targetLevel = 4 })
		expect(
			ySkip == false and ySkipErr == "must_upgrade_sequentially",
			"Skipping yard levels rejected"
		)
		local yOk =
			NetRouter.DispatchIntent(p1, NetContract.C2S.RequestUpgradeYard, { targetLevel = 2 })
		expect(yOk == true and d1.yardShowcaseLevel == 2, "Yard upgraded to Lv.2")

		-- Yard skin equip validation
		local skFail, skErr = NetRouter.DispatchIntent(
			p1,
			NetContract.C2S.RequestEquipYardSkin,
			{ skinId = "arctic_xmas" }
		)
		expect(skFail == false and skErr == "skin_not_owned", "Unowned skin rejected")

		-- Visit bonus: self rejected, host succeeds, immediate repeat blocked by cooldown
		local vSelf, vSelfErr =
			NetRouter.DispatchIntent(p1, NetContract.C2S.RequestVisitBonus, { hostUserId = 15001 })
		expect(vSelf == false and vSelfErr == "cannot_visit_self", "Self-visit rejected")
		local coinsBeforeVisit = d1.coins
		local vOk =
			NetRouter.DispatchIntent(p1, NetContract.C2S.RequestVisitBonus, { hostUserId = 15002 })
		expect(
			vOk == true and d1.coins >= coinsBeforeVisit + 150,
			"Visit bonus grants >= 150 coins"
		)
		-- Advance 2s to refill NetRouter token bucket (burst=2) while remaining inside 15s globalCooldownSec
		advanceClock(2)
		local vDup, vDupErr =
			NetRouter.DispatchIntent(p1, NetContract.C2S.RequestVisitBonus, { hostUserId = 15002 })
		expect(
			vDup == false and vDupErr == "visit_global_cooldown",
			"Immediate repeat visit blocked (got " .. tostring(vDupErr) .. ")"
		)
	end
)

runTest(
	"11.2 TrackService & PetService smoke loop + RequestCashoutPop ignores forged client coins",
	function()
		local nowSec = 1700021000
		bootstrapSprint1ServicesForTests(nowSec, nil)

		local p = { UserId = 15101, Name = "TrackRunner" }
		local ok, raw = DataService.LoadPlayer(p)
		expect(ok and raw ~= nil, "Load TrackRunner")
		local data = raw :: SaveCompat.PlayerSaveData

		local trackState = TrackService.GetTrackState(15101)
		expect(trackState ~= nil, "TrackState initialized on arm allocation")
		local ts = trackState :: TrackService.PlayerTrackState
		expect(
			ts.candyCount == 28 and ts.wildPetCount == 28,
			"ActivePool capped at 28 candies / 28 wild pets"
		)

		-- Pick up 1 spawned candy -> diameter grows & pool refills to 28
		local firstCandyId: string? = nil
		local firstCandy: TrackService.CandyEntity? = nil
		for id, c in pairs(ts.candies) do
			firstCandyId = id
			firstCandy = c
			break
		end
		expect(firstCandyId ~= nil and firstCandy ~= nil, "Found spawned candy")
		local diamBefore = ts.diameter
		local pickOk = NetRouter.DispatchIntent(p, NetContract.C2S.RequestTrackPickup, {
			pickupKind = "candy",
			worldId = "w1",
			localForward = (firstCandy :: TrackService.CandyEntity).localForward,
			localLateral = (firstCandy :: TrackService.CandyEntity).localLateral,
			entityId = firstCandyId :: string,
		})
		expect(
			pickOk == true and ts.diameter > diamBefore and ts.candyCount == 28,
			"Candy pickup grows ball & refills to 28"
		)

		-- Fragile wall check: w1_wall_1 requires 2.2m (rejects small ball, breaks when >= 2.2m)
		local w1Wall = WorldConfig.WORLDS.w1.fragileWalls[1]
		local wallFail, wallErr =
			NetRouter.DispatchIntent(p, NetContract.C2S.RequestBreakFragileWall, {
				wallId = w1Wall.id,
				localForward = w1Wall.localForward,
			})
		expect(
			wallFail == false and wallErr == "diameter_too_small",
			"Fragile wall rejects small ball"
		)
		ts.diameter = w1Wall.requiredDiameter + 0.5
		local wallOk = NetRouter.DispatchIntent(p, NetContract.C2S.RequestBreakFragileWall, {
			wallId = w1Wall.id,
			localForward = w1Wall.localForward,
		})
		expect(
			wallOk == true and ts.brokenWalls[w1Wall.id] == true,
			"Fragile wall breaks when diameter sufficient"
		)

		-- Attach a wild pet on track state for cashout capture test
		table.insert(ts.attachedPets, { speciesId = "w1_penguin", mutation = "normal" })
		table.insert(ts.attachedPets, { speciesId = "w1_penguin", mutation = "normal" })
		table.insert(ts.attachedPets, { speciesId = "w1_penguin", mutation = "normal" })

		-- Anti-cheat: RequestCashoutPop outside cashout zone rejected even with forged coins
		local outOk, outErr = NetRouter.DispatchIntent(p, NetContract.C2S.RequestCashoutPop, {
			clientForward = 120.0,
			coins = 999999999,
			payout = 999999999,
		})
		expect(outOk == false and outErr == "outside_cashout_zone", "Cashout at 120m rejected")

		-- Inside cashout zone (58.5m): server ignores forged coins=999999999 and computes authoritative payout
		local coinsBeforeCash = data.coins
		local cashOk = NetRouter.DispatchIntent(p, NetContract.C2S.RequestCashoutPop, {
			clientForward = 58.5,
			coins = 999999999,
			payout = 999999999,
		})
		expect(cashOk == true, "Authoritative cashout at 58.5m succeeds")
		expect(
			data.coins > coinsBeforeCash and data.coins < coinsBeforeCash + 100000,
			"Server MUST ignore forged client coins/payout (got "
				.. tostring(data.coins - coinsBeforeCash)
				.. ")"
		)
		expect(
			#ts.attachedPets == 0 and #data.pets == 3,
			"3 attached pets captured into player inventory"
		)

		-- PetService merge 3 identical pets -> 1* pet, equip, feed & melt
		local uids = { data.pets[1].uid, data.pets[2].uid, data.pets[3].uid }
		local mergeOk =
			NetRouter.DispatchIntent(p, NetContract.C2S.RequestMergePets, { petUids = uids })
		expect(
			mergeOk == true and #data.pets == 1 and data.pets[1].star == 1,
			"3-to-1 merge upgrades pet to 1*"
		)

		data.coins = 50000
		local feedOk = NetRouter.DispatchIntent(
			p,
			NetContract.C2S.RequestFeedPet,
			{ petUid = data.pets[1].uid, amount = 2 }
		)
		expect(feedOk == true and data.pets[1].feedExp == 100, "FeedPet grants 100 exp")

		local bestOk = NetRouter.DispatchIntent(p, NetContract.C2S.RequestEquipBestPets, {})
		expect(
			bestOk == true and data.pets[1].isEquipped == true,
			"EquipBestPets equips strongest pet"
		)
	end
)

runTest(
	"11.3 MonetizationService smoke loop (free/paid wheel, policy gate & server event)",
	function()
		local nowSec = 1700022000
		bootstrapSprint1ServicesForTests(nowSec, { [15201] = true })

		local pRes = { UserId = 15201, Name = "ResSpinner" }
		local pUnr = { UserId = 15202, Name = "UnrSpinner" }
		local ok1, raw1 = DataService.LoadPlayer(pRes)
		local ok2, raw2 = DataService.LoadPlayer(pUnr)
		expect(ok1 and raw1 ~= nil and ok2 and raw2 ~= nil, "Load wheel players")
		local dRes = raw1 :: SaveCompat.PlayerSaveData
		local dUnr = raw2 :: SaveCompat.PlayerSaveData

		PolicyGate.FetchPolicyForPlayer(pRes)
		PolicyGate.FetchPolicyForPlayer(pUnr)

		-- Restricted player can free-spin (cooldown enforced) but CANNOT paid-spin
		local free1 = NetRouter.DispatchIntent(pRes, NetContract.C2S.RequestFreeSpin, { rolls = 1 })
		expect(
			free1 == true and dRes.freeSpinNextAt == nowSec + LiveOpsConfig.FREE_SPIN_COOLDOWN_SEC,
			"Free spin succeeds & sets cooldown"
		)
		local free2, freeErr =
			NetRouter.DispatchIntent(pRes, NetContract.C2S.RequestFreeSpin, { rolls = 1 })
		expect(
			free2 == false and freeErr == "free_spin_cooldown",
			"Immediate free spin blocked by cooldown"
		)

		dRes.spinTickets = 5
		local paidRes, paidResErr =
			NetRouter.DispatchIntent(pRes, NetContract.C2S.RequestPaidSpin, { rolls = 1 })
		expect(
			paidRes == false and paidResErr == "paid_random_restricted",
			"Restricted player paid spin blocked"
		)

		-- Unrestricted player 10-roll paid spin deducts 10 tickets
		dUnr.spinTickets = 12
		local paidUnr =
			NetRouter.DispatchIntent(pUnr, NetContract.C2S.RequestPaidSpin, { rolls = 10 })
		expect(paidUnr == true and dUnr.spinTickets == 2, "10-roll paid spin deducts 10 tickets")

		-- Gold rain DevProduct receipt activates server-wide event in EconomyService
		local goldRainDecision = ReceiptProcessor.HandleReceipt({
			PlayerId = 15202,
			PurchaseId = "rcpt_smoke_gold_rain",
			ProductId = ShopConfig.DEV_PRODUCTS.dev_gold_rain.productId,
		})
		expect(
			goldRainDecision == ReceiptProcessor.DECISIONS.PurchaseGranted,
			"dev_gold_rain receipt granted"
		)
		expect(
			EconomyService.IsServerEventActive("gold_rain", nowSec) == true,
			"MonetizationService activates gold_rain server event"
		)
	end
)

print("")
print(
	string.format(
		"=== Headless Luau Verification Summary: %d PASSED / %d FAILED ===",
		passed,
		failed
	)
)

if failed > 0 then
	error("Headless test suite failed:\n" .. table.concat(failureMessages, "\n"))
end
