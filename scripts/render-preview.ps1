<#
.SYNOPSIS
  Renders the synthetic fixture preview image with a headless Chromium browser.

.DESCRIPTION
  Loads test/preview.html, which evaluates init.js against the sanitized test
  fixtures, turns the real ui.* node tree into HTML, and lays the cards out as
  two balanced 400px columns. The composite is then screenshotted at 2x into
  test/preview-synthetic.png (override with -OutFile). The README image
  docs/preview.png is a real Desktop capture and is not touched by this script.
  No real session or desktop data is involved.

  On Windows, this requires Microsoft Edge or Google Chrome. On macOS/Linux,
  pass -Browser with a Chromium-compatible executable path.
#>
[CmdletBinding()]
param(
  [string]$Browser,
  [string]$OutFile
)

$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $scriptDir
$page = Join-Path (Join-Path $root 'test') 'preview.html'
if (-not (Test-Path $page)) { Write-Error "Preview page not found: $page" }

if (-not $OutFile) {
  $OutFile = Join-Path (Join-Path $root 'test') 'preview-synthetic.png'
}
$outDir = Split-Path -Parent $OutFile
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Force -Path $outDir | Out-Null }
$OutFile = [System.IO.Path]::GetFullPath($OutFile)

if (-not $Browser) {
  $candidates = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
    '/usr/bin/microsoft-edge',
    '/usr/bin/google-chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  )
  $Browser = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}
if (-not $Browser -or -not (Test-Path $Browser)) {
  Write-Error 'No Chromium browser found. Pass -Browser <path-to-msedge-or-chrome>.'
}

$profileDir = Join-Path ([System.IO.Path]::GetTempPath()) ('session-usage-preview-' + [Guid]::NewGuid().ToString('N'))
$url = ([System.Uri]$page).AbsoluteUri

try {
  $dom = & $Browser --headless=new --disable-gpu --no-first-run --user-data-dir="$profileDir" --virtual-time-budget=3000 --dump-dom $url 2>$null | Out-String
  $metaMatch = [regex]::Match($dom, '<div id="meta"[^>]*>')
  if (-not $metaMatch.Success) { Write-Error 'Could not find preview metadata in browser DOM.' }
  $metaTag = $metaMatch.Value
  $heightMatch = [regex]::Match($metaTag, 'data-height="(\d+)"')
  $widthMatch = [regex]::Match($metaTag, 'data-width="(\d+)"')
  $splitMatch = [regex]::Match($metaTag, 'data-split="(\d+)"')
  $columnsMatch = [regex]::Match($metaTag, 'data-columns="(\d+)"')
  $loadErrMatch = [regex]::Match($metaTag, 'data-load-errors="([^"]*)"')
  if (-not $heightMatch.Success -or -not $widthMatch.Success) { Write-Error "Preview reported no size: $metaTag" }
  if ($loadErrMatch.Success) { Write-Error "Preview page errors: $($loadErrMatch.Groups[1].Value)" }
  $width = [int]$widthMatch.Groups[1].Value
  $height = [int]$heightMatch.Groups[1].Value
  if ($height -lt 100) {
    $errMatch = [regex]::Match($dom, '<pre id="error">([\s\S]*?)</pre>')
    if ($errMatch.Success) { Write-Output ([System.Net.WebUtility]::HtmlDecode($errMatch.Groups[1].Value)) }
    Write-Error "Preview height too small ($height)."
  }

  # Chromium prints the written byte count to stderr; keep that from aborting
  # the script under ErrorActionPreference = Stop.
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    & $Browser --headless=new --disable-gpu --no-first-run --user-data-dir="$profileDir" --hide-scrollbars --force-device-scale-factor=2 --window-size="$width,$height" --virtual-time-budget=2000 --screenshot="$OutFile" $url 2>&1 | Out-Null
  } finally {
    $ErrorActionPreference = $previousPreference
  }
  if (-not (Test-Path $OutFile)) { Write-Error "Browser did not write $OutFile" }
  $size = (Get-Item $OutFile).Length
  Write-Output ("Wrote {0} ({1}x{2} CSS px at 2x, {3} bytes, split {4} cards, {5} cards total)" -f $OutFile, $width, $height, $size, $splitMatch.Groups[1].Value, $columnsMatch.Groups[1].Value)
} finally {
  if (Test-Path $profileDir) { Remove-Item -Recurse -Force $profileDir -ErrorAction SilentlyContinue }
}
