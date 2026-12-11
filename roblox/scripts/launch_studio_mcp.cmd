@echo off
setlocal EnableExtensions EnableDelayedExpansion

set "VERSIONS_DIR=%LOCALAPPDATA%\Roblox\Versions"
set "STUDIO_MCP="

if exist "%VERSIONS_DIR%" (
    for /f "delims=" %%D in ('dir /b /ad /o-d "%VERSIONS_DIR%" 2^>nul') do (
        if not defined STUDIO_MCP (
            if exist "%VERSIONS_DIR%\%%D\StudioMCP.exe" (
                set "STUDIO_MCP=%VERSIONS_DIR%\%%D\StudioMCP.exe"
            )
        )
    )
)

if not defined STUDIO_MCP (
    >&2 echo [launch_studio_mcp] StudioMCP.exe not found under "%VERSIONS_DIR%".
    exit /b 1
)

"%STUDIO_MCP%" %*
exit /b %ERRORLEVEL%
