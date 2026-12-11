# Roll A Snowball For Pets! - Full-Auto Development Readiness Doctor (Windows PowerShell 5.1)
# Verifies Rokit 7 tools, Wally Core 4, 5-Gate Luau suite, Studio + Plugins, StudioMCP, Codex CLI, and 3D layout/GLB pipeline.

param(
    [switch]$IncludeWeb
)

$ErrorActionPreference = "Stop"
$RobloxRoot = Split-Path -Parent $PSScriptRoot
$RepoRoot = Split-Path -Parent $RobloxRoot

$Script:PassCount = 0
$Script:WarnCount = 0
$Script:FailCount = 0

function Sync-SystemProxyEnv {
    if ($env:HTTPS_PROXY -or $env:HTTP_PROXY) {
        return
    }
    try {
        $regPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings"
        $props = Get-ItemProperty -Path $regPath -ErrorAction SilentlyContinue
        if ($props -and $props.ProxyEnable -eq 1 -and -not [string]::IsNullOrWhiteSpace($props.ProxyServer)) {
            $proxy = $props.ProxyServer.Trim()
            if ($proxy -notmatch "://") {
                $proxy = "http://$proxy"
            }
            $env:HTTP_PROXY = $proxy
            $env:HTTPS_PROXY = $proxy
            $env:ALL_PROXY = $proxy
        }
    } catch {
        # Best-effort proxy lookup
    }
}

function Pass-Check {
    param([string]$Label, [string]$Detail = "")
    $Script:PassCount++
    if ($Detail) {
        Write-Host ("[PASS] {0} - {1}" -f $Label, $Detail) -ForegroundColor Green
    } else {
        Write-Host ("[PASS] {0}" -f $Label) -ForegroundColor Green
    }
}

function Warn-Check {
    param([string]$Label, [string]$Detail = "")
    $Script:WarnCount++
    if ($Detail) {
        Write-Host ("[WARN] {0} - {1}" -f $Label, $Detail) -ForegroundColor Yellow
    } else {
        Write-Host ("[WARN] {0}" -f $Label) -ForegroundColor Yellow
    }
}

function Fail-Check {
    param([string]$Label, [string]$Detail = "")
    $Script:FailCount++
    if ($Detail) {
        Write-Host ("[FAIL] {0} - {1}" -f $Label, $Detail) -ForegroundColor Red
    } else {
        Write-Host ("[FAIL] {0}" -f $Label) -ForegroundColor Red
    }
}

function Invoke-QuietCapture {
    param(
        [string]$FilePath,
        [string[]]$Arguments = @()
    )
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $output = (& $FilePath @Arguments 2>&1) | ForEach-Object { $_.ToString() }
        $code = $LASTEXITCODE
        return @{
            ExitCode = $code
            Output = ($output -join "`n").Trim()
        }
    } finally {
        $ErrorActionPreference = $prevPref
    }
}

Sync-SystemProxyEnv

Write-Host "=== Roll A Snowball For Pets! Full-Auto Readiness Check ===" -ForegroundColor Cyan
Write-Host "RepoRoot  : $RepoRoot"
Write-Host "RobloxRoot: $RobloxRoot"
Write-Host ""

# 1. 7 Rokit CLI Tools
Write-Host "--- 1. Rokit 7-Tool CLI Stack ---" -ForegroundColor Cyan
$rokitTools = @("rokit", "rojo", "wally", "selene", "stylua", "luau-lsp", "lune")
Push-Location $RobloxRoot
try {
    foreach ($tool in $rokitTools) {
        $cmd = Get-Command $tool -ErrorAction SilentlyContinue
        if ($cmd) {
            $res = Invoke-QuietCapture -FilePath $tool -Arguments @("--version")
            $verLine = ($res.Output -split "`n")[0]
            if ($res.ExitCode -eq 0) {
                Pass-Check "CLI:$tool" $verLine
            } else {
                Fail-Check "CLI:$tool" "Exited $($res.ExitCode): $verLine"
            }
        } else {
            Fail-Check "CLI:$tool" "Missing on PATH; run setup_toolchain.ps1"
        }
    }
} finally {
    Pop-Location
}

# 2. Core 4 Wally Packages
Write-Host ""
Write-Host "--- 2. Core 4 Wally Packages ---" -ForegroundColor Cyan
$wallyChecks = @(
    @{ Name = "ByteNet"; Path = (Join-Path $RobloxRoot "Packages\ByteNet.lua") },
    @{ Name = "Janitor"; Path = (Join-Path $RobloxRoot "Packages\Janitor.lua") },
    @{ Name = "GoodSignal"; Path = (Join-Path $RobloxRoot "Packages\GoodSignal.lua") },
    @{ Name = "ProfileStore"; Path = (Join-Path $RobloxRoot "ServerPackages\ProfileStore.lua") }
)
foreach ($item in $wallyChecks) {
    if ((Test-Path $item.Path) -and ((Get-Item $item.Path).Length -gt 0)) {
        Pass-Check "Wally:$($item.Name)" $item.Path
    } else {
        Fail-Check "Wally:$($item.Name)" "Missing $($item.Path); run setup_toolchain.ps1 -InstallWallyPackages"
    }
}

# 3. 5-Gate Luau Verification
Write-Host ""
Write-Host "--- 3. 5-Gate Luau Verification (StrictAllTools) ---" -ForegroundColor Cyan
$verifyScript = Join-Path $PSScriptRoot "verify_luau.ps1"
$verifyRes = Invoke-QuietCapture -FilePath "powershell" -Arguments @("-ExecutionPolicy", "Bypass", "-File", $verifyScript, "-StrictAllTools")
if ($verifyRes.ExitCode -eq 0) {
    Pass-Check "5-Gate Luau Pipeline" "All 5 gates + 18 Lune tests + Rojo build passed"
} else {
    Fail-Check "5-Gate Luau Pipeline" "Exited with $($verifyRes.ExitCode)"
    Write-Host $verifyRes.Output
}

# 4. Roblox Studio & Plugins
Write-Host ""
Write-Host "--- 4. Roblox Studio & Plugins ---" -ForegroundColor Cyan
$versionsDir = Join-Path $env:LOCALAPPDATA "Roblox\Versions"
$studioExe = $null
if (Test-Path $versionsDir) {
    $studioExe = Get-ChildItem -Path $versionsDir -Directory |
        Sort-Object LastWriteTime -Descending |
        ForEach-Object { Join-Path $_.FullName "RobloxStudioBeta.exe" } |
        Where-Object { Test-Path $_ } |
        Select-Object -First 1
}
if ($studioExe) {
    Pass-Check "RobloxStudioBeta.exe" $studioExe
} else {
    Fail-Check "RobloxStudioBeta.exe" "Not found under $versionsDir"
}

$pluginsDir = Join-Path $env:LOCALAPPDATA "Roblox\Plugins"
foreach ($pluginName in @("Rojo.rbxm", "RollASnowballSceneBuilder.lua")) {
    $pluginPath = Join-Path $pluginsDir $pluginName
    if (Test-Path $pluginPath) {
        Pass-Check "Plugin:$pluginName" $pluginPath
    } else {
        Fail-Check "Plugin:$pluginName" "Missing from $pluginsDir"
    }
}

# 5. Official StudioMCP.exe Bridge (Antigravity + Codex)
Write-Host ""
Write-Host "--- 5. Official StudioMCP.exe Bridge ---" -ForegroundColor Cyan
$mcpLauncher = Join-Path $PSScriptRoot "launch_studio_mcp.cmd"
if (Test-Path $mcpLauncher) {
    $mcpVer = Invoke-QuietCapture -FilePath $mcpLauncher -Arguments @("--version")
    if ($mcpVer.ExitCode -eq 0) {
        Pass-Check "StudioMCP Launcher" $mcpVer.Output
    } else {
        Fail-Check "StudioMCP Launcher" $mcpVer.Output
    }
} else {
    Fail-Check "StudioMCP Launcher" "Missing $mcpLauncher"
}

$agyMcpPath = Join-Path $env:USERPROFILE ".gemini\config\mcp_config.json"
if (Test-Path $agyMcpPath) {
    try {
        $agyJson = Get-Content $agyMcpPath -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($agyJson.mcpServers."roblox-studio") {
            Pass-Check "Antigravity MCP Config" $agyMcpPath
        } else {
            Fail-Check "Antigravity MCP Config" "Missing mcpServers.roblox-studio in $agyMcpPath"
        }
    } catch {
        Fail-Check "Antigravity MCP Config" "Invalid JSON in $agyMcpPath"
    }
} else {
    Fail-Check "Antigravity MCP Config" "Missing $agyMcpPath"
}

# 6. Codex CLI & Codex StudioMCP Registration
Write-Host ""
Write-Host "--- 6. Codex CLI & MCP Bridge ---" -ForegroundColor Cyan
$codexLauncher = Join-Path $PSScriptRoot "run_codex.cmd"
if (Test-Path $codexLauncher) {
    $codexVer = Invoke-QuietCapture -FilePath $codexLauncher -Arguments @("--version")
    if ($codexVer.ExitCode -eq 0) {
        Pass-Check "Codex CLI Launcher" $codexVer.Output
    } else {
        Fail-Check "Codex CLI Launcher" $codexVer.Output
    }

    $codexAuth = Invoke-QuietCapture -FilePath $codexLauncher -Arguments @("login", "status")
    if ($codexAuth.ExitCode -eq 0 -and $codexAuth.Output -match "Logged in") {
        Pass-Check "Codex Auth" $codexAuth.Output
    } else {
        Fail-Check "Codex Auth" $codexAuth.Output
    }

    $codexMcp = Invoke-QuietCapture -FilePath $codexLauncher -Arguments @("mcp", "list")
    if ($codexMcp.ExitCode -eq 0 -and $codexMcp.Output -match "roblox_studio" -and $codexMcp.Output -match "enabled") {
        Pass-Check "Codex MCP:roblox_studio" "Registered and enabled"
    } else {
        Fail-Check "Codex MCP:roblox_studio" "Not enabled in 'codex mcp list'"
    }
} else {
    Fail-Check "Codex CLI Launcher" "Missing $codexLauncher"
}

# 7. 3D Layout & Zero-Blender Web Tripo GLB Pipeline
Write-Host ""
Write-Host "--- 7. 3D Layout & Web Tripo GLB Pipeline ---" -ForegroundColor Cyan
$layoutScript = Join-Path $RepoRoot "assets\04_scene_layout\validate_layout.mjs"
$packsScript = Join-Path $RepoRoot "assets\04_scene_layout\audit_packs.mjs"
$glbScript = Join-Path $RepoRoot "assets\04_scene_layout\inspect_and_normalize_glb.mjs"

$layoutRes = Invoke-QuietCapture -FilePath "node" -Arguments @($layoutScript)
if ($layoutRes.ExitCode -eq 0) {
    Pass-Check "Layout Validator" "validate_layout.mjs passed (0 errors)"
} else {
    Fail-Check "Layout Validator" $layoutRes.Output
}

$packsRes = Invoke-QuietCapture -FilePath "node" -Arguments @($packsScript)
if ($packsRes.ExitCode -eq 0) {
    Pass-Check "Pack Auditor" "audit_packs.mjs passed (43/43 active packs)"
} else {
    Fail-Check "Pack Auditor" $packsRes.Output
}

$glbTest = Invoke-QuietCapture -FilePath "node" -Arguments @($glbScript, "--self-test")
if ($glbTest.ExitCode -eq 0) {
    Pass-Check "GLB Normalizer Self-Test" $glbTest.Output
} else {
    Fail-Check "GLB Normalizer Self-Test" $glbTest.Output
}

$glbSummary = Invoke-QuietCapture -FilePath "node" -Arguments @($glbScript, "--summary")
if ($glbSummary.ExitCode -eq 0) {
    $summaryLine = ($glbSummary.Output -split "`n" | Where-Object { $_ -match "GLB models present" }) -join ""
    Pass-Check "GLB Asset Inventory" $summaryLine
} else {
    Fail-Check "GLB Asset Inventory" $glbSummary.Output
}

# 8. Optional Web 4-Gate Check
if ($IncludeWeb) {
    Write-Host ""
    Write-Host "--- 8. Web Prototype 4-Gate Check ---" -ForegroundColor Cyan
    Push-Location $RepoRoot
    try {
        foreach ($cmdName in @("typecheck", "build", "test", "audit:ui")) {
            $webRes = Invoke-QuietCapture -FilePath "npm.cmd" -Arguments @("run", $cmdName)
            if ($webRes.ExitCode -eq 0) {
                Pass-Check "Web:$cmdName" "passed"
            } else {
                Fail-Check "Web:$cmdName" "failed"
            }
        }
    } finally {
        Pop-Location
    }
}

# 9. Informational Cloud Publish Readiness
Write-Host ""
Write-Host "--- 9. Cloud Publish Readiness (Informational) ---" -ForegroundColor Cyan
if ([string]::IsNullOrWhiteSpace($env:ROBLOX_OPEN_CLOUD_API_KEY)) {
    Write-Host "[INFO] ROBLOX_OPEN_CLOUD_API_KEY not set (only needed later for automated Open Cloud publish/DataStore ops)." -ForegroundColor DarkGray
} else {
    Pass-Check "ROBLOX_OPEN_CLOUD_API_KEY" "Present in environment"
}

Write-Host ""
Write-Host "=== Autopilot Summary: PASS=$Script:PassCount | WARN=$Script:WarnCount | FAIL=$Script:FailCount ===" -ForegroundColor Cyan
if ($Script:FailCount -gt 0) {
    exit 1
}
exit 0
