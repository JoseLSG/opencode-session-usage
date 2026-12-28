<#
.SYNOPSIS
  Runs the offline plugin test in a headless Chromium browser (Edge or Chrome).

.DESCRIPTION
  Loads test/test.html, which evaluates init.js against a mocked @opencode/plugin
  and @opencode/ui and sanitized API fixtures, then prints the test result.

  On Windows, the desktop test requires Microsoft Edge or Google Chrome installed.
  On macOS/Linux, pass -Browser with a Chromium-compatible executable path.
#>
[CmdletBinding()]
param(
  [string]$Browser
)

$ErrorActionPreference = 'Stop'
$testDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$page = Join-Path $testDir 'test.html'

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

$profileDir = Join-Path ([System.IO.Path]::GetTempPath()) ('session-usage-test-' + [Guid]::NewGuid().ToString('N'))
$url = ([System.Uri]$page).AbsoluteUri

try {
  $dom = & $Browser --headless=new --disable-gpu --no-first-run --user-data-dir="$profileDir" --virtual-time-budget=3000 --dump-dom $url 2>$null | Out-String
} finally {
  if (Test-Path $profileDir) { Remove-Item -Recurse -Force $profileDir -ErrorAction SilentlyContinue }
}

$start = $dom.IndexOf('<pre id="out">')
$end = $dom.IndexOf('</pre>', $start)
if ($start -lt 0 -or $end -le $start) {
  Write-Output $dom
  Write-Error 'Could not find test output in browser DOM.'
}
$inner = $dom.Substring($start + '<pre id="out">'.Length, $end - $start - '<pre id="out">'.Length)
$decoded = [System.Net.WebUtility]::HtmlDecode($inner)
$result = $decoded | ConvertFrom-Json

Write-Output ("ok={0} errors={1} texts={2} nodes={3}" -f $result.ok, (($result.errors | Measure-Object).Count), $result.textCount, (($result.uiCounts.PSObject.Properties | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join ', '))
if ($result.errors) {
  $result.errors | ForEach-Object { Write-Output "  - $_" }
}
if (-not $result.ok) { exit 1 }
