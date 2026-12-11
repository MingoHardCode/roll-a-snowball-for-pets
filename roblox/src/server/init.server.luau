--!strict
-- Roll A Snowball For Pets! (V6.6) Lean Two-Phase Server Bootstrapper
-- Zero framework overhead: explicit Init() -> Start() lifecycle.

local WorldBootstrap = require("./core/WorldBootstrap")
local DataService = require("./core/DataService")
local PolicyGate = require("./core/PolicyGate")
local ReceiptProcessor = require("./core/ReceiptProcessor")
local NetRouter = require("./core/NetRouter")

-- Phase 1: Deterministic service initialization (no player traffic processed yet)
WorldBootstrap.Init()
DataService.Init()
PolicyGate.Init()
ReceiptProcessor.Init()
NetRouter.Init()

-- Phase 2: Bind Roblox lifecycle hooks, ProcessReceipt, and RemoteEvent listeners
WorldBootstrap.Start()
DataService.Start()
PolicyGate.Start()
ReceiptProcessor.Start()
NetRouter.Start()
