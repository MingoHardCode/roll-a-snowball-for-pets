# Roll A Snowball For Pets! - Unified Roblox Place Builder & Studio Dev Launcher
# Builds RollASnowball_Dev.rbxlx (Luau code + Wally Core 4 + SceneReconstructor + SceneManifests)
# and optionally launches Roblox Studio or starts Rojo live sync.

param(
    [switch]$BuildOnly,
    [switch]$LaunchStudio,
    [switch]$ServeRojo,
    [switch]$ForceOverwrite
)

$ErrorActionPreference = "Stop"
$RobloxRoot = Split-Path -Parent $PSScriptRoot
$PlacePath = Join-Path $RobloxRoot "RollASnowball_Dev.rbxlx"
$ProjectJson = Join-Path $RobloxRoot "default.project.json"

function Test-PlaceHasMeshParts {
    param([string]$Path)
    if (-not (Test-Path $Path)) {
        return $false
    }
    return [bool](Select-String -Path $Path -Pattern '<Item class="MeshPart"' -SimpleMatch -Quiet)
}

Push-Location $RobloxRoot
try {
    $shouldBuild = $BuildOnly -or $ForceOverwrite -or (-not (Test-Path $PlacePath)) -or (-not $ServeRojo)
    if ($shouldBuild) {
        if ((Test-PlaceHasMeshParts -Path $PlacePath) -and (-not $ForceOverwrite)) {
            Write-Host "[BLOCKED] Existing $PlacePath already contains imported MeshPart assets (<Item class=`"MeshPart`")." -ForegroundColor Red
            Write-Host "          Refusing to overwrite Studio scene assets! Use '-ServeRojo' for live Rojo sync, or pass '-ForceOverwrite' to force rebuild." -ForegroundColor Yellow
            exit 1
        }

        Write-Host "=== Building Unified Roblox Dev Place ===" -ForegroundColor Cyan
        & rojo build $ProjectJson -o $PlacePath
        if ($LASTEXITCODE -ne 0) {
            throw "rojo build failed with exit code $LASTEXITCODE"
        }
        Write-Host "[OK] Built unified place: $PlacePath" -ForegroundColor Green
    } else {
        Write-Host "[SKIP] Keeping existing $PlacePath (use -BuildOnly / -ForceOverwrite to rebuild)." -ForegroundColor DarkGray
    }

    if ($BuildOnly -and -not $LaunchStudio -and -not $ServeRojo) {
        exit 0
    }

    if ($LaunchStudio) {
        $versionsDir = Join-Path $env:LOCALAPPDATA "Roblox\Versions"
        $studioExe = Get-ChildItem -Path $versionsDir -Directory -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTime -Descending |
            ForEach-Object { Join-Path $_.FullName "RobloxStudioBeta.exe" } |
            Where-Object { Test-Path $_ } |
            Select-Object -First 1
        if (-not $studioExe) {
            throw "RobloxStudioBeta.exe not found under $versionsDir"
        }
        Write-Host "[OK] Launching Roblox Studio on $PlacePath..." -ForegroundColor Green
        Start-Process -FilePath $studioExe -ArgumentList @("`"$PlacePath`"")
    }

    if ($ServeRojo) {
        Write-Host "[OK] Starting Rojo live sync server (Ctrl+C to stop)..." -ForegroundColor Green
        & rojo serve $ProjectJson
        if ($LASTEXITCODE -ne 0) {
            throw "rojo serve exited with code $LASTEXITCODE"
        }
    }
} finally {
    Pop-Location
}
