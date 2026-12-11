# Roll A Snowball For Pets! - Windows PowerShell 5.1 Toolchain Setup Script
# Installs/verifies pinned Rokit tools and optional Wally packages inside roblox/

param(
    [switch]$InstallWallyPackages
)

$ErrorActionPreference = "Stop"
$RobloxRoot = Split-Path -Parent $PSScriptRoot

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
            Write-Host "[Proxy] Inherited Windows system proxy: $proxy" -ForegroundColor DarkGray
        }
    } catch {
        # Best-effort proxy lookup; ignore registry read issues
    }
}

Sync-SystemProxyEnv

Write-Host "=== Roll A Snowball For Pets! V6.6 Toolchain Setup ===" -ForegroundColor Cyan
Write-Host "Workspace: $RobloxRoot"

$rokitCmd = Get-Command rokit -ErrorAction SilentlyContinue
if (-not $rokitCmd) {
    Write-Host "[MISSING] rokit is not installed on PATH." -ForegroundColor Yellow
    Write-Host "Install Rokit first from https://github.com/rojo-rbx/rokit/releases (Windows installer / cargo)."
    exit 1
}

Push-Location $RobloxRoot
try {
    Write-Host "[1/3] Running 'rokit install --no-trust-check' from rokit.toml..." -ForegroundColor Green
    & rokit install --no-trust-check
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "rokit install exited with code $LASTEXITCODE. Check GitHub auth / network access."
    }

    $defsPath = Join-Path $RobloxRoot "globalTypes.d.luau"
    if (-not (Test-Path $defsPath)) {
        Write-Host "Fetching Roblox globalTypes.d.luau for luau-lsp 1.42.0..." -ForegroundColor Green
        try {
            Invoke-WebRequest -Uri "https://raw.githubusercontent.com/JohnnyMorganz/luau-lsp/1.42.0/scripts/globalTypes.d.luau" -OutFile $defsPath -UseBasicParsing
        } catch {
            Write-Warning "Could not download globalTypes.d.luau: $_"
        }
    }

    Write-Host "[2/3] Probing installed tool versions..." -ForegroundColor Green
    $tools = @("rokit", "rojo", "wally", "selene", "stylua", "luau-lsp", "lune")
    foreach ($tool in $tools) {
        $cmd = Get-Command $tool -ErrorAction SilentlyContinue
        if ($cmd) {
            $ver = (& $tool --version 2>&1) -join " "
            Write-Host ("  [OK]      {0,-10} -> {1}" -f $tool, $ver) -ForegroundColor Green
        } else {
            Write-Host ("  [MISSING] {0,-10} -> run 'rokit install' inside roblox/" -f $tool) -ForegroundColor Yellow
        }
    }

    if ($InstallWallyPackages) {
        $wallyCmd = Get-Command wally -ErrorAction SilentlyContinue
        if ($wallyCmd) {
            Write-Host "[3/3] Installing Wally packages..." -ForegroundColor Green
            & wally install
            if ($LASTEXITCODE -ne 0) {
                throw "wally install failed with exit code $LASTEXITCODE"
            }
        } else {
            Write-Warning "Skipping Wally install: 'wally' not found."
        }
    } else {
        Write-Host "[3/3] Skipping 'wally install' (pass -InstallWallyPackages to fetch Packages/ and ServerPackages/)."
    }
} finally {
    Pop-Location
}
