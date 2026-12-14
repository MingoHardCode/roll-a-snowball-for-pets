# Roll A Snowball For Pets! - Windows PowerShell 5.1 5-Gate Luau Verification Pipeline
# Gate 1: Static security & --!strict hygiene audit
# Gate 2: Selene linter
# Gate 3: StyLua formatting check
# Gate 4: luau-lsp strict typecheck (requires luau-lsp)
# Gate 5: Lune headless unit/red-team tests + Rojo build check

param(
    [switch]$StrictAllTools
)

$ErrorActionPreference = "Stop"
$RobloxRoot = Split-Path -Parent $PSScriptRoot
$RepoRoot = Split-Path -Parent $RobloxRoot
$Failures = 0
$Skipped = @()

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

Sync-SystemProxyEnv

function Record-Failure {
    param([string]$Message)
    Write-Host "[FAIL] $Message" -ForegroundColor Red
    $script:Failures++
}

function Record-Skip {
    param([string]$ToolName, [string]$Hint)
    Write-Host "[SKIP] $ToolName not installed. $Hint" -ForegroundColor Yellow
    $script:Skipped += $ToolName
    if ($StrictAllTools) {
        $script:Failures++
    }
}

Push-Location $RobloxRoot
try {
    Write-Host "=== Gate 1/5: Static Security & --!strict Hygiene ===" -ForegroundColor Cyan
    $luauFiles = @(Get-ChildItem -Path (Join-Path $RobloxRoot "src") -Filter "*.luau" -Recurse)
    $sceneReconstructorPath = Join-Path $RepoRoot "assets\04_scene_layout\SceneReconstructor.luau"
    if (Test-Path $sceneReconstructorPath) {
        $luauFiles += Get-Item $sceneReconstructorPath
    }
    if ($luauFiles.Count -eq 0) {
        Record-Failure "No .luau files found under roblox/src/"
    }

    $processReceiptCount = 0
    $invokeClientHits = 0
    $remoteFunctionHits = 0
    $loadstringHits = 0
    $getfenvHits = 0
    $knitRoactHits = 0
    $fallbackHumanoidHits = 0

    foreach ($file in $luauFiles) {
        $raw = Get-Content -Path $file.FullName -Raw -Encoding UTF8
        $firstLine = (Get-Content -Path $file.FullName -TotalCount 1 -Encoding UTF8)
        if ($firstLine -ne "--!strict") {
            Record-Failure "Missing '--!strict' on line 1: $($file.FullName)"
        }

        $codeNoBlockComments = [regex]::Replace($raw, '--\[\[[\s\S]*?\]\]', '')
        $codeWithoutComments = [regex]::Replace($codeNoBlockComments, '(?m)^\s*--.*$', '')

        if ($codeWithoutComments -match "ProcessReceipt\s*=") {
            $processReceiptCount++
            if ($file.Name -ne "ReceiptProcessor.luau") {
                Record-Failure "Unauthorized ProcessReceipt assignment outside ReceiptProcessor.luau: $($file.FullName)"
            }
        }

        if ($codeWithoutComments -match "InvokeClient\s*\(") {
            $invokeClientHits++
            Record-Failure "Forbidden InvokeClient call detected: $($file.FullName)"
        }

        if ($codeWithoutComments -match "\bRemoteFunction\b") {
            $remoteFunctionHits++
            Record-Failure "Forbidden RemoteFunction reference detected: $($file.FullName)"
        }

        if ($codeWithoutComments -match "\bloadstring\s*\(") {
            $loadstringHits++
            Record-Failure "Forbidden loadstring call detected: $($file.FullName)"
        }

        if ($codeWithoutComments -match "\b(getfenv|setfenv)\s*\(") {
            $getfenvHits++
            Record-Failure "Forbidden getfenv/setfenv call detected: $($file.FullName)"
        }

        if ($raw -cmatch "\b(Knit|Roact)\b") {
            $knitRoactHits++
            Record-Failure "Forbidden Knit/Roact reference detected: $($file.FullName)"
        }

        if ($file.Name -eq "AssetFallbackBuilder.luau" -and $raw -match 'Instance\.new\s*\(\s*["'']Humanoid["'']') {
            $fallbackHumanoidHits++
            Record-Failure "Forbidden Humanoid creation in AssetFallbackBuilder.luau"
        }
    }

    if ($processReceiptCount -ne 1) {
        Record-Failure "Expected exactly 1 ProcessReceipt assignment in src/, found $processReceiptCount"
    }

    if ($Failures -eq 0) {
        Write-Host "[PASS] Gate 1 passed ($($luauFiles.Count) .luau files checked incl. SceneReconstructor, 1 ProcessReceipt owner, 0 InvokeClient/RemoteFunction/loadstring/getfenv, 0 Humanoid fallback)." -ForegroundColor Green
    }

    Write-Host "=== Gate 2/5: Selene Linter ===" -ForegroundColor Cyan
    if (Get-Command selene -ErrorAction SilentlyContinue) {
        & selene src
        if ($LASTEXITCODE -ne 0) {
            Record-Failure "selene reported lint issues (exit code $LASTEXITCODE)"
        } else {
            Write-Host "[PASS] selene src passed." -ForegroundColor Green
        }
    } else {
        Record-Skip "selene" "Run 'rokit install' inside roblox/."
    }

    Write-Host "=== Gate 3/5: StyLua Formatting Check ===" -ForegroundColor Cyan
    if (Get-Command stylua -ErrorAction SilentlyContinue) {
        & stylua --check src
        if ($LASTEXITCODE -ne 0) {
            Record-Failure "stylua --check failed (run 'stylua src' inside roblox/ to format)"
        } else {
            Write-Host "[PASS] stylua --check src passed." -ForegroundColor Green
        }
    } else {
        Record-Skip "stylua" "Run 'rokit install' inside roblox/."
    }

    Write-Host "=== Gate 4/5: luau-lsp Strict Typecheck ===" -ForegroundColor Cyan
    if (Get-Command luau-lsp -ErrorAction SilentlyContinue) {
        $sourcemapPath = Join-Path $RobloxRoot "sourcemap.json"
        $defsPath = Join-Path $RobloxRoot "globalTypes.d.luau"
        if (Get-Command rojo -ErrorAction SilentlyContinue) {
            & rojo sourcemap default.project.json -o $sourcemapPath
        }
        $lspArgs = @("analyze", "--platform", "roblox")
        if (Test-Path $defsPath) {
            $lspArgs += @("--defs", $defsPath)
        }
        if (Test-Path $sourcemapPath) {
            $lspArgs += @("--sourcemap", $sourcemapPath)
        }
        $lspArgs += "src"
        & luau-lsp @lspArgs
        if ($LASTEXITCODE -ne 0) {
            Record-Failure "luau-lsp analyze failed (exit code $LASTEXITCODE)"
        } else {
            Write-Host "[PASS] luau-lsp analyze passed." -ForegroundColor Green
        }
    } else {
        Record-Skip "luau-lsp" "Run 'rokit install' inside roblox/ (pinned in rokit.toml)."
    }

    Write-Host "=== Gate 5/5: Lune Tests & Rojo Build ===" -ForegroundColor Cyan
    $testEntry = Join-Path $RobloxRoot "tests\run_all.luau"
    if (Get-Command lune -ErrorAction SilentlyContinue) {
        if (Test-Path $testEntry) {
            & lune run $testEntry
            if ($LASTEXITCODE -ne 0) {
                Record-Failure "lune run tests/run_all.luau failed (exit code $LASTEXITCODE)"
            } else {
                Write-Host "[PASS] lune headless tests passed." -ForegroundColor Green
            }
        } else {
            Write-Host "[INFO] tests/run_all.luau not present yet; skipping Lune execution." -ForegroundColor Yellow
        }
    } else {
        Record-Skip "lune" "Run 'rokit install' inside roblox/ (pinned in rokit.toml)."
    }

    if (Get-Command rojo -ErrorAction SilentlyContinue) {
        $tmpPlace = Join-Path $env:TEMP "RollASnowballForPets_verify.rbxl"
        & rojo build default.project.json -o $tmpPlace
        if ($LASTEXITCODE -ne 0) {
            Record-Failure "rojo build failed (exit code $LASTEXITCODE)"
        } else {
            Write-Host "[PASS] rojo build succeeded ($tmpPlace)." -ForegroundColor Green
            if (Test-Path $tmpPlace) {
                Remove-Item -Path $tmpPlace -Force -ErrorAction SilentlyContinue
            }
        }
    } else {
        Record-Skip "rojo" "Run 'rokit install' inside roblox/."
    }

    Write-Host ""
    Write-Host "=== Verification Summary ===" -ForegroundColor Cyan
    Write-Host "Failures : $Failures"
    Write-Host ("Skipped  : " + ($(if ($Skipped.Count -gt 0) { $Skipped -join ", " } else { "none" })))

    if ($Failures -gt 0) {
        exit 1
    }
} finally {
    Pop-Location
}
