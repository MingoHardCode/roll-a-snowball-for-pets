--!strict
-- Roll A Snowball For Pets! (V6.6) Lean Two-Phase Server Bootstrapper
-- Zero framework overhead: explicit Init() -> Start() lifecycle.

local dynamicRequire: (any) -> any = require
local coreFolder = script:WaitForChild("core")
local servicesFolder = script:WaitForChild("services")

local WorldBootstrap: any = dynamicRequire(coreFolder:WaitForChild("WorldBootstrap"))
local DataService: any = dynamicRequire(coreFolder:WaitForChild("DataService"))
local PolicyGate: any = dynamicRequire(coreFolder:WaitForChild("PolicyGate"))
local ReceiptProcessor: any = dynamicRequire(coreFolder:WaitForChild("ReceiptProcessor"))
local NetRouter: any = dynamicRequire(coreFolder:WaitForChild("NetRouter"))
local ArmAllocator: any = dynamicRequire(coreFolder:WaitForChild("ArmAllocator"))

local EconomyService: any = dynamicRequire(servicesFolder:WaitForChild("EconomyService"))
local PetService: any = dynamicRequire(servicesFolder:WaitForChild("PetService"))
local YardService: any = dynamicRequire(servicesFolder:WaitForChild("YardService"))
local TrackService: any = dynamicRequire(servicesFolder:WaitForChild("TrackService"))
local MonetizationService: any = dynamicRequire(servicesFolder:WaitForChild("MonetizationService"))

-- Phase 1: Deterministic service initialization (no player traffic processed yet)
WorldBootstrap.Init()
DataService.Init()
PolicyGate.Init()
ReceiptProcessor.Init()
NetRouter.Init()
ArmAllocator.Init()

EconomyService.Init()
PetService.Init()
YardService.Init()
TrackService.Init()
MonetizationService.Init()

-- Phase 2: Bind downstream listeners BEFORE DataService.Start() fires OnPlayerLoaded
WorldBootstrap.Start()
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
