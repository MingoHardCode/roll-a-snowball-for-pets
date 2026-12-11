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

local function registerControllers(): ()
	-- Wait for shared contracts so downstream controllers can require them safely
	ReplicatedStorage:WaitForChild("Shared")
	ReplicatedStorage:WaitForChild("Config")
	ReplicatedStorage:WaitForChild("Remotes")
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
