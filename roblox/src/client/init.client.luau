--!strict
-- Roll A Snowball For Pets! (V6.6) Lean Two-Phase Client Bootstrapper
-- Entry point for StarterPlayerScripts/Client controllers (snowball physics, camera, VFX, input).

local ReplicatedStorage = game:GetService("ReplicatedStorage")

type ClientController = {
	Name: string,
	Init: () -> (),
	Start: () -> (),
}

local controllers: { ClientController } = {}

local function bindGameplayVfxHooks(
	SnowballController: any,
	SoundController: any,
	ParticlePoolController: any,
	JuiceController: any
): ()
	SnowballController.OnStickPet:Connect(
		function(_speciesId: string, _mutation: string, worldPosStuds: Vector3, comboCount: number)
			SoundController.PlayStickPop(comboCount)
			ParticlePoolController.EmitBurst("pet_stick", worldPosStuds)
			JuiceController.TriggerBallSquash(0.24, 0.3)
		end
	)

	SnowballController.OnEatCandy:Connect(
		function(isGolden: boolean, worldPosStuds: Vector3, _gain: number)
			SoundController.PlaySfx("food_pickup", if isGolden then 1.25 else 1.0)
			ParticlePoolController.EmitBurst(
				"food_pickup",
				worldPosStuds,
				if isGolden then "#FACC15" else nil
			)
			JuiceController.TriggerBallSquash(0.16, 0.22)
		end
	)

	SnowballController.OnFeverTriggered:Connect(function(worldPosStuds: Vector3)
		SoundController.PlaySfx("fever_trigger")
		ParticlePoolController.EmitBurst("fever_burst", worldPosStuds)
		JuiceController.TriggerShake("fever_trigger")
	end)

	SnowballController.OnBreakFragileWall:Connect(function(wallId: string, worldPosStuds: Vector3)
		local isCrystal = string.find(wallId, "170") ~= nil
		SoundController.PlaySfx(if isCrystal then "crystal_shatter" else "ice_crack")
		ParticlePoolController.EmitBurst(
			if isCrystal then "crystal_shatter" else "ice_break",
			worldPosStuds
		)
		JuiceController.TriggerLocalHitPulse(
			0.08,
			0.36,
			if isCrystal then "crystal_shatter" else "ice_break"
		)
	end)

	SnowballController.OnRecallPop:Connect(function(payload: any)
		SoundController.PlaySfx("pinata_boom")
		SoundController.PlaySfx("coin_jingle")
		ParticlePoolController.EmitBurst("pinata_pop", payload.popWorldPosStuds)
		JuiceController.TriggerShake("pinata_pop")

		local petCount = if typeof(payload.stuckPets) == "table" then #payload.stuckPets else 0
		local stepCount = math.min(petCount, 10)
		for i = 1, stepCount do
			SoundController.PlayCashoutPetStep(i - 1)
		end
	end)

	SnowballController.OnWorldTrackSwapped:Connect(function(_armIndex: number, worldId: string)
		SoundController.SetBgmWorld(worldId)
	end)

	SnowballController.OnLocomotionModeChanged:Connect(function(mode: string)
		if mode == "walking" then
			ParticlePoolController.SetContinuousTrail(false)
			JuiceController.SetSprintFov(false)
			SoundController.SetBgmWorld("plaza")
		else
			local state = SnowballController.GetState()
			SoundController.SetBgmWorld(state.activeWorldId)
		end
	end)
end

local function registerControllers(): ()
	-- Wait for shared contracts and Wally packages before requiring controllers
	ReplicatedStorage:WaitForChild("Packages", 15)
	ReplicatedStorage:WaitForChild("Shared", 15)
	ReplicatedStorage:WaitForChild("Config", 15)
	ReplicatedStorage:WaitForChild("Remotes", 15)

	local controllersFolder = script:WaitForChild("controllers")
	local vfxFolder = script:WaitForChild("vfx")

	local SoundController: any = require(vfxFolder:WaitForChild("SoundController"))
	local ParticlePoolController: any = require(vfxFolder:WaitForChild("ParticlePoolController"))
	local JuiceController: any = require(vfxFolder:WaitForChild("JuiceController"))

	local AssetResolver: any = require(controllersFolder:WaitForChild("AssetResolver"))
	local InputController: any = require(controllersFolder:WaitForChild("InputController"))
	local CameraController: any = require(controllersFolder:WaitForChild("CameraController"))
	local SnowballController: any = require(controllersFolder:WaitForChild("SnowballController"))
	local PetAnimator: any = require(controllersFolder:WaitForChild("PetAnimator"))
	local YardShowcaseController: any =
		require(controllersFolder:WaitForChild("YardShowcaseController"))

	-- Deterministic order: VFX -> AssetResolver -> Input -> Camera -> Snowball -> PetAnimator -> YardShowcase
	table.insert(controllers, SoundController)
	table.insert(controllers, ParticlePoolController)
	table.insert(controllers, JuiceController)
	table.insert(controllers, AssetResolver)
	table.insert(controllers, InputController)
	table.insert(controllers, CameraController)
	table.insert(controllers, SnowballController)
	table.insert(controllers, PetAnimator)
	table.insert(controllers, YardShowcaseController)

	bindGameplayVfxHooks(
		SnowballController,
		SoundController,
		ParticlePoolController,
		JuiceController
	)
end

-- Phase 1: Init
registerControllers()
for _, controller in ipairs(controllers) do
	controller.Init()
end

-- Phase 2: Start
for _, controller in ipairs(controllers) do
	task.spawn(controller.Start)
end
