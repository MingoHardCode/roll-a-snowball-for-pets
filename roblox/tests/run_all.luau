--!strict
-- Roll A Snowball For Pets! (V6.6) Headless Unit, Financial Stress & Red-Team Fuzz Suite
-- Runs cleanly in Lune (`lune run tests/run_all.luau`) and passes Selene + StyLua + luau-lsp.

local ArmCoordinateUtil = require("../src/shared/ArmCoordinateUtil")
local NetContract = require("../src/shared/NetContract")
local AssetContract = require("../src/shared/AssetContract")
local AssetFallbackBuilder = require("../src/shared/AssetFallbackBuilder")
local WorldConfig = require("../src/config/WorldConfig")
local ShopConfig = require("../src/config/ShopConfig")

local SaveCompat = require("../src/server/core/SaveCompat")
local DataService = require("../src/server/core/DataService")
local ReceiptProcessor = require("../src/server/core/ReceiptProcessor")
local PolicyGate = require("../src/server/core/PolicyGate")
local NetRouter = require("../src/server/core/NetRouter")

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
