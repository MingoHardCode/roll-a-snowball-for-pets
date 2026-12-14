--!strict
-- Roll A Snowball For Pets! (V6.6) Lean Modern Toy-Box GUI Bootstrapper
-- Entry point for StarterGui/ToyBoxGui HUD, collapsible mobile drawers, StyleSheet,
-- PolicyVisualGate, and 3D world signage (Init -> Start two-phase lifecycle).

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
	ReplicatedStorage:WaitForChild("Packages")
	ReplicatedStorage:WaitForChild("Remotes")

	local dynamicRequire: (any) -> any = require
	local ToyBoxStyleSheet: GuiModule = dynamicRequire(script:WaitForChild("ToyBoxStyleSheet"))
	local PolicyVisualGate: GuiModule = dynamicRequire(script:WaitForChild("PolicyVisualGate"))
	local MobileDrawerController: GuiModule =
		dynamicRequire(script:WaitForChild("MobileDrawerController"))
	local HudController: GuiModule = dynamicRequire(script:WaitForChild("HudController"))
	local WorldSignageController: GuiModule =
		dynamicRequire(script:WaitForChild("WorldSignageController"))

	table.insert(guiModules, ToyBoxStyleSheet)
	table.insert(guiModules, PolicyVisualGate)
	table.insert(guiModules, MobileDrawerController)
	table.insert(guiModules, HudController)
	table.insert(guiModules, WorldSignageController)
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
