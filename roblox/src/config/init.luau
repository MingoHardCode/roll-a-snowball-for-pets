--!strict
-- Config barrel module (ReplicatedStorage/Config)

local WorldConfig = require("./WorldConfig")
local ShopConfig = require("./ShopConfig")

return table.freeze({
	WorldConfig = WorldConfig,
	ShopConfig = ShopConfig,
})
