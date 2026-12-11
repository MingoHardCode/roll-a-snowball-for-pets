--!strict
-- Roll A Snowball For Pets! (V6.6) Lean Modern Toy-Box GUI Bootstrapper
-- Entry point for StarterGui/ToyBoxGui HUD, collapsible mobile drawers, and StyleSheet binding.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

type GuiModule = {
	Name: string,
	Init: () -> (),
	Start: () -> (),
}

local guiModules: { GuiModule } = {}

local function bootstrapGui(): ()
	ReplicatedStorage:WaitForChild("Shared")
	ReplicatedStorage:WaitForChild("Config")
	ReplicatedStorage:WaitForChild("Remotes")
end

-- Phase 1: Init
bootstrapGui()
for _, mod in ipairs(guiModules) do
	mod.Init()
end

-- Phase 2: Start
for _, mod in ipairs(guiModules) do
	task.spawn(mod.Start)
end
