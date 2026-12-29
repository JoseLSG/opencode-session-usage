#!/usr/bin/env bash
# Runs the offline plugin test in a headless Chromium browser (Edge or Chrome).
# Bash equivalent of test/run.ps1 for Linux, macOS, WSL, and Git Bash.
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$repo/scripts/lib/browser.sh"

if ! browser="$(detect_browser)"; then
  echo "No Chromium browser found. Set BROWSER to a Chrome, Chromium, or Edge executable." >&2
  exit 1
fi

page="$repo/test/test.html"
profile="$(make_temp_dir "$browser")"
trap 'rm -rf "$profile"' EXIT

url="$(file_url_from_path "$page")"
profile_host="$(to_host_path "$profile")"

rc=0
dom="$("$browser" --headless=new --disable-gpu --no-first-run --user-data-dir="$profile_host" --virtual-time-budget=3000 --dump-dom "$url" 2>/dev/null)" || rc=$?

pre="$(printf '%s\n' "$dom" | awk '
  BEGIN { inside = 0 }
  {
    line = $0
    if (!inside) {
      i = index(line, "<pre id=\"out\">")
      if (i == 0) next
      inside = 1
      line = substr(line, i + 14)
    }
    j = index(line, "</pre>")
    if (j > 0) {
      print substr(line, 1, j - 1)
      exit
    }
    print line
  }' | tr -d '\r' | sed -e 's/&lt;/</g' -e 's/&gt;/>/g' -e 's/&quot;/"/g' -e "s/&#39;/'/g" -e 's/&amp;/\&/g')"

if [ -z "$pre" ] || ! printf '%s\n' "$pre" | grep -q '"ok":'; then
  if [ "$rc" -eq 126 ] && is_wsl && is_windows_exe "$browser"; then
    echo "Could not run the Windows browser from WSL (Exec format error). Install a Linux Chromium/Chrome inside WSL, or register WSLInterop as root: echo ':WSLInterop:M::MZ::/init:PF' > /proc/sys/fs/binfmt_misc/register" >&2
  fi
  printf '%s\n' "$dom"
  echo "Could not find test output in browser DOM (browser exit $rc)." >&2
  exit 1
fi

ok="$(printf '%s\n' "$pre" | grep -o '"ok": [a-z]*' | head -1 | sed 's/.*: //')"
text_count="$(printf '%s\n' "$pre" | sed -n 's/^  "textCount": \([0-9]*\).*/\1/p' | head -1)"

errors="$(printf '%s\n' "$pre" | awk '
  /^  "errors": \[/ {
    if ($0 ~ /\],?$/) exit
    collecting = 1
    next
  }
  collecting {
    if ($0 ~ /^  \],?$/) exit
    line = $0
    sub(/^    "/, "", line)
    sub(/",?$/, "", line)
    print line
  }')"
error_count=0
if [ -n "$errors" ]; then
  error_count="$(printf '%s\n' "$errors" | grep -c '')"
fi

nodes="$(printf '%s\n' "$pre" | awk '
  /^  "uiCounts": \{/ {
    if ($0 ~ /\},?$/) exit
    collecting = 1
    next
  }
  collecting {
    if ($0 ~ /^  \},?$/) exit
    line = $0
    sub(/,[ \t]*$/, "", line)
    sub(/^[ \t]+/, "", line)
    sub(/[ \t]+$/, "", line)
    gsub(/"/, "", line)
    sub(/: /, "=", line)
    out = (out == "" ? line : out ", " line)
  }
  END { print out }')"

if [ "$ok" = "true" ]; then ok_display=True; else ok_display=False; fi
echo "ok=$ok_display errors=$error_count texts=$text_count nodes=$nodes"
if [ -n "$errors" ]; then
  printf '%s\n' "$errors" | while IFS= read -r line; do
    echo "  - $line"
  done
fi
if [ "$ok" != "true" ]; then
  exit 1
fi
