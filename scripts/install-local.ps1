<#
.SYNOPSIS
  Copies the plugin files from this repo into OpenCode's global plugins folder.
#>
[CmdletBinding()]
param(
  [string]$PluginsDir = (Join-Path (Join-Path (Join-Path $HOME '.config') 'opencode') 'plugins')
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$target = Join-Path $PluginsDir 'session-usage'

New-Item -ItemType Directory -Force -Path $target | Out-Null
Copy-Item (Join-Path $repo 'plugin.toml') (Join-Path $target 'plugin.toml') -Force
Copy-Item (Join-Path $repo 'init.js') (Join-Path $target 'init.js') -Force
Copy-Item (Join-Path $repo 'package.json') (Join-Path $target 'package.json') -Force
Write-Output "Installed plugin files to $target"
