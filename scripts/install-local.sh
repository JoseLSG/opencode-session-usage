#!/usr/bin/env bash
# Copies the plugin files from this repo into OpenCode's global plugins folder.
# Works on Linux, macOS, WSL, and Git Bash. Pass a plugins folder as the first
# argument (or set PLUGINS_DIR) to install somewhere else.
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$repo/scripts/lib/browser.sh"

plugins_dir="${1:-${PLUGINS_DIR:-}}"
if [ -z "$plugins_dir" ] && is_wsl; then
  # Windows Desktop loads plugins from the Windows profile, not the WSL home.
  win_home="$(cmd.exe /d /c 'echo %USERPROFILE%' 2>/dev/null | tr -d '\r' || true)"
  if [ -n "$win_home" ]; then
    plugins_dir="$(wslpath -u "$win_home")/.config/opencode/plugins"
  fi
fi
if [ -z "$plugins_dir" ]; then
  plugins_dir="$HOME/.config/opencode/plugins"
fi

target="$plugins_dir/session-usage"
mkdir -p "$target"
cp -f "$repo/plugin.toml" "$repo/init.js" "$repo/package.json" "$target/"
echo "Installed plugin files to $target"
