#!/usr/bin/env bash
# Renders the synthetic fixture preview image with a headless Chromium browser.
# Bash equivalent of scripts/render-preview.ps1 for Linux, macOS, WSL, and
# Git Bash. Optional first argument: output PNG path (default
# test/preview-synthetic.png). The README image docs/preview.png is a real
# Desktop capture and is not touched by this script.
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$repo/scripts/lib/browser.sh"

out="${1:-$repo/test/preview-synthetic.png}"
mkdir -p "$(dirname "$out")"
out="$(cd "$(dirname "$out")" && pwd)/$(basename "$out")"

if ! browser="$(detect_browser)"; then
  echo "No Chromium browser found. Set BROWSER to a Chrome, Chromium, or Edge executable." >&2
  exit 1
fi

page="$repo/test/preview.html"
profile="$(make_temp_dir "$browser")"
trap 'rm -rf "$profile"' EXIT
url="$(file_url_from_path "$page")"
profile_host="$(to_host_path "$profile")"

rc=0
dom="$("$browser" --headless=new --disable-gpu --no-first-run --user-data-dir="$profile_host" --virtual-time-budget=3000 --dump-dom "$url" 2>/dev/null)" || rc=$?
meta="$(printf '%s\n' "$dom" | tr -d '\r' | grep -o '<div id="meta"[^>]*>' | head -1 || true)"
if [ -z "$meta" ]; then
  if [ "$rc" -eq 126 ] && is_wsl && is_windows_exe "$browser"; then
    echo "Could not run the Windows browser from WSL (Exec format error). Install a Linux Chromium/Chrome inside WSL, or register WSLInterop as root: echo ':WSLInterop:M::MZ::/init:PF' > /proc/sys/fs/binfmt_misc/register" >&2
  fi
  echo "Could not find preview metadata in browser DOM (browser exit $rc)." >&2
  exit 1
fi

height="$(printf '%s\n' "$meta" | sed -n 's/.*data-height="\([0-9]*\)".*/\1/p')"
width="$(printf '%s\n' "$meta" | sed -n 's/.*data-width="\([0-9]*\)".*/\1/p')"
split="$(printf '%s\n' "$meta" | sed -n 's/.*data-split="\([0-9]*\)".*/\1/p')"
columns="$(printf '%s\n' "$meta" | sed -n 's/.*data-columns="\([0-9]*\)".*/\1/p')"
load_errors="$(printf '%s\n' "$meta" | sed -n 's/.*data-load-errors="\([^"]*\)".*/\1/p')"
if [ -n "$load_errors" ]; then
  echo "Preview page errors: $load_errors" >&2
  exit 1
fi
if [ -z "$height" ] || [ -z "$width" ]; then
  echo "Preview reported no size: $meta" >&2
  exit 1
fi
if [ "$height" -lt 100 ]; then
  errbox="$(printf '%s\n' "$dom" | tr -d '\r' | awk '
    BEGIN { inside = 0 }
    {
      line = $0
      if (!inside) {
        i = index(line, "<pre id=\"error\">")
        if (i == 0) next
        inside = 1
        line = substr(line, i + 17)
      }
      j = index(line, "</pre>")
      if (j > 0) {
        print substr(line, 1, j - 1)
        exit
      }
      print line
    }' | sed -e 's/&lt;/</g' -e 's/&gt;/>/g' -e 's/&quot;/"/g' -e "s/&#39;/'/g" -e 's/&amp;/\&/g')"
  if [ -n "$errbox" ]; then
    printf '%s\n' "$errbox" >&2
  fi
  echo "Preview height too small ($height)." >&2
  exit 1
fi

out_host="$(to_host_path "$out")"
rc=0
"$browser" --headless=new --disable-gpu --no-first-run --user-data-dir="$profile_host" --hide-scrollbars --force-device-scale-factor=2 --window-size="$width,$height" --virtual-time-budget=2000 --screenshot="$out_host" "$url" >/dev/null 2>&1 || rc=$?
if [ "$rc" -ne 0 ] || [ ! -f "$out" ]; then
  echo "Browser did not write $out (browser exit $rc)." >&2
  exit 1
fi

size="$(wc -c < "$out" | tr -d ' ')"
echo "Wrote $out (${width}x${height} CSS px at 2x, $size bytes, split $split cards, $columns cards total)"
