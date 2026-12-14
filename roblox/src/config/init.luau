--!strict
-- Config barrel module (ReplicatedStorage/Config)

local isRoblox = typeof(game) == "Instance"
local dynamicRequire: (any) -> any = require

local WorldConfig: any
local ShopConfig: any
local PetConfig: any
local UpgradeConfig: any
local LiveOpsConfig: any

if isRoblox then
	WorldConfig = dynamicRequire(script:WaitForChild("WorldConfig"))
	ShopConfig = dynamicRequire(script:WaitForChild("ShopConfig"))
	PetConfig = dynamicRequire(script:WaitForChild("PetConfig"))
	UpgradeConfig = dynamicRequire(script:WaitForChild("UpgradeConfig"))
	LiveOpsConfig = dynamicRequire(script:WaitForChild("LiveOpsConfig"))
else
	WorldConfig = require("./WorldConfig")
	ShopConfig = require("./ShopConfig")
	PetConfig = require("./PetConfig")
	UpgradeConfig = require("./UpgradeConfig")
	LiveOpsConfig = require("./LiveOpsConfig")
end

return table.freeze({
	WorldConfig = WorldConfig,
	ShopConfig = ShopConfig,
	PetConfig = PetConfig,
	UpgradeConfig = UpgradeConfig,
	LiveOpsConfig = LiveOpsConfig,
})
