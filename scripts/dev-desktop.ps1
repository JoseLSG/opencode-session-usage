<#
.SYNOPSIS
  Launches OpenCode Desktop against this checkout with GUI plugin hot reload.

.DESCRIPTION
  Starts opencode-desktop.exe with --plugin-hot and --plugin-dir pointing at the
  repository root. While launched this way, saving plugin files reloads them in
  place without copying to the plugins folder or re-approving the plugin.

  Close any running OpenCode Desktop window first so the dev flags take effect
  for the new window.

.PARAMETER DesktopExe
  Optional path to opencode-desktop.exe. Auto-detects the standard install.
#>
[CmdletBinding()]
param(
  [string]$DesktopExe
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot

if (-not $DesktopExe) {
  $candidates = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\ai.opencode.desktop\opencode-desktop.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\OpenCode\opencode-desktop.exe')
  )
  $command = Get-Command 'opencode-desktop' -ErrorAction SilentlyContinue
  if ($command) { $candidates += $command.Source }
  $DesktopExe = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}

if (-not $DesktopExe -or -not (Test-Path $DesktopExe)) {
  Write-Error 'Could not find opencode-desktop.exe. Pass -DesktopExe <path>.'
}
if (-not (Test-Path (Join-Path $repo 'plugin.toml'))) {
  Write-Error "plugin.toml not found in $repo"
}

$arguments = '--plugin-hot --plugin-dir "' + $repo + '"'
Start-Process -FilePath $DesktopExe -ArgumentList $arguments -WorkingDirectory $repo
Write-Output "Launched OpenCode Desktop with --plugin-hot --plugin-dir `"$repo`""
