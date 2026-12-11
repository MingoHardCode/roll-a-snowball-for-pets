@echo off
setlocal EnableExtensions EnableDelayedExpansion

set "CODEX_BIN_DIR=%LOCALAPPDATA%\OpenAI\Codex\bin"
set "CODEX_EXE="

if exist "%CODEX_BIN_DIR%" (
    for /f "delims=" %%D in ('dir /b /ad /o-d "%CODEX_BIN_DIR%" 2^>nul') do (
        if not defined CODEX_EXE (
            if exist "%CODEX_BIN_DIR%\%%D\codex.exe" (
                set "CODEX_EXE=%CODEX_BIN_DIR%\%%D\codex.exe"
            )
        )
    )
)

if not defined CODEX_EXE (
    for /f "delims=" %%P in ('where codex.exe 2^>nul') do (
        if not defined CODEX_EXE set "CODEX_EXE=%%P"
    )
)

if not defined CODEX_EXE (
    >&2 echo [run_codex] codex.exe not found under "%CODEX_BIN_DIR%" or PATH.
    exit /b 1
)

"%CODEX_EXE%" %*
exit /b %ERRORLEVEL%
