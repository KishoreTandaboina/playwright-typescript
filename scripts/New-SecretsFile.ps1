<#
.SYNOPSIS
Creates a private secrets file for one test environment, outside the repository, readable only by the current user.

.DESCRIPTION
Creates %USERPROFILE%\.pw-secrets\<Namespace>.<Environment>.secrets.env with one NAME=REPLACE_ME line per
secret. The names default to "requiredSecrets" in config\environments\<Environment>.json. An existing file is
never overwritten; names missing from it are appended as REPLACE_ME lines. Values are never printed.

.EXAMPLE
powershell -ExecutionPolicy Bypass -File .\scripts\New-SecretsFile.ps1 -Environment dev
.EXAMPLE
powershell -ExecutionPolicy Bypass -File .\scripts\New-SecretsFile.ps1 -Environment qa -Names CRM_API_KEY,CRM_PASSWORD
#>
param(
    [Parameter(Mandatory = $true)][ValidatePattern('^[a-z][a-z0-9-]{0,31}$')][string]$Environment,
    [ValidatePattern('^[A-Za-z0-9_.-]{1,64}$')][string]$Namespace = 'e2e',
    [ValidatePattern('^[A-Z][A-Z0-9_]{1,63}(,[A-Z][A-Z0-9_]{1,63})*$')][string[]]$Names,
    [string]$Folder = (Join-Path $env:USERPROFILE '.pw-secrets')
)
$ErrorActionPreference = 'Stop'

if (-not $Names) {
    $settings = Join-Path $PSScriptRoot "..\config\environments\$Environment.json"
    if (-not (Test-Path $settings)) { throw "No settings file $settings. Pass -Names or create the environment first." }
    $Names = @((Get-Content $settings -Raw | ConvertFrom-Json).requiredSecrets)
}
# "-Names A,B" arrives as one string when the script is started with powershell -File.
$Names = @($Names | ForEach-Object { $_ -split ',' } | Where-Object { $_ } | Select-Object -Unique)

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$resolvedFolder = [IO.Path]::GetFullPath($Folder)
if ($resolvedFolder.StartsWith($repo, [StringComparison]::OrdinalIgnoreCase)) {
    throw "The secrets folder must be outside the repository ($repo)."
}

$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
New-Item -ItemType Directory -Force -Path $resolvedFolder | Out-Null
# Remove inherited permissions and grant only the current user (plus SYSTEM for backup tools).
icacls $resolvedFolder /inheritance:r /grant:r "${user}:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F" | Out-Null

$file = Join-Path $resolvedFolder "$Namespace.$Environment.secrets.env"
if (-not (Test-Path $file)) {
    $header = @(
        "# Secrets for the '$Environment' test environment. Keep this file outside the repository; never commit or share it.",
        "# Format: NAME=value, one per line. Quote values containing # or spaces: NAME=""value"". Lines starting with # are comments.",
        "# Tests read them with secrets.get('NAME'). Environment variables with the same NAME take precedence (CI)."
    )
    # UTF-8 without BOM so the parser reads the first name cleanly.
    [IO.File]::WriteAllText($file, (($header + ($Names | ForEach-Object { "$_=REPLACE_ME" })) -join "`r`n") + "`r`n")
    icacls $file /inheritance:r /grant:r "${user}:F" "*S-1-5-18:F" | Out-Null
    Write-Host "Created: $file"
} else {
    $existing = Select-String -Path $file -Pattern '^\s*([A-Z][A-Z0-9_]*)\s*=' | ForEach-Object { $_.Matches[0].Groups[1].Value }
    $missing = @($Names | Where-Object { $existing -notcontains $_ })
    if ($missing.Count) {
        [IO.File]::AppendAllText($file, (($missing | ForEach-Object { "$_=REPLACE_ME" }) -join "`r`n") + "`r`n")
        Write-Host "Added to $file : $($missing -join ', ')"
    } else {
        Write-Host "Already exists, not changed: $file"
    }
}
Write-Host "Edit the file to replace each REPLACE_ME with the real value. Access is limited to $user."
