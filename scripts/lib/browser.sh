#!/usr/bin/env bash
# Shared helpers for the bash dev scripts: Chromium discovery and path
# conversion so the same scripts run on Linux, macOS, WSL, and Git Bash.

is_wsl() {
  if [ -n "${WSL_DISTRO_NAME:-}" ]; then
    return 0
  fi
  if [ -r /proc/version ] && grep -qi microsoft /proc/version 2>/dev/null; then
    return 0
  fi
  return 1
}

is_git_bash() {
  case "$(uname -s 2>/dev/null)" in
    MINGW*|MSYS*|CYGWIN*) return 0 ;;
  esac
  return 1
}

is_windows_exe() {
  case "$1" in
    *.exe|*.EXE) return 0 ;;
  esac
  return 1
}

# Convert a path this script understands into a path the browser process
# understands.
to_host_path() {
  if is_git_bash; then
    cygpath -w "$1"
  elif is_wsl; then
    wslpath -w "$1"
  else
    printf '%s\n' "$1"
  fi
}

# Convert a path into mixed-slash form (C:/a/b) for file URLs.
to_mixed_path() {
  if is_git_bash; then
    cygpath -m "$1"
  elif is_wsl; then
    wslpath -m "$1"
  else
    printf '%s\n' "$1"
  fi
}

file_url_from_path() {
  local mixed url
  mixed="$(to_mixed_path "$1")"
  url="file:///${mixed#/}"
  # Spaces are the only character that shows up in typical checkouts.
  printf '%s\n' "$url" | sed 's/ /%20/g'
}

# Print the path of a Chromium-based browser, or return non-zero.
detect_browser() {
  local c
  if [ -n "${BROWSER:-}" ]; then
    if command -v "$BROWSER" >/dev/null 2>&1; then
      command -v "$BROWSER"
      return 0
    fi
    if [ -x "$BROWSER" ]; then
      printf '%s\n' "$BROWSER"
      return 0
    fi
    echo "BROWSER is set but not executable: $BROWSER" >&2
    return 1
  fi

  for c in google-chrome google-chrome-stable chromium chromium-browser microsoft-edge microsoft-edge-stable; do
    if command -v "$c" >/dev/null 2>&1; then
      command -v "$c"
      return 0
    fi
  done

  for c in \
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" \
    "/Applications/Chromium.app/Contents/MacOS/Chromium"; do
    if [ -x "$c" ]; then
      printf '%s\n' "$c"
      return 0
    fi
  done

  if is_wsl; then
    for c in \
      "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe" \
      "/mnt/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" \
      "/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
      "/mnt/c/Program Files/Microsoft/Edge/Application/msedge.exe"; do
      if [ -x "$c" ]; then
        printf '%s\n' "$c"
        return 0
      fi
    done
  fi

  if is_git_bash; then
    for c in \
      "/c/Program Files/Google/Chrome/Application/chrome.exe" \
      "/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" \
      "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
      "/c/Program Files/Microsoft/Edge/Application/msedge.exe"; do
      if [ -x "$c" ]; then
        printf '%s\n' "$c"
        return 0
      fi
    done
  fi

  return 1
}

# Create a temp dir the browser can reach (Windows temp when the browser is a
# Windows executable called from WSL) and print its path.
make_temp_dir() {
  local browser="$1" base
  if is_wsl && is_windows_exe "$browser"; then
    base="$(cmd.exe /d /c 'echo %TEMP%' 2>/dev/null | tr -d '\r' || true)"
    if [ -n "$base" ]; then
      base="$(wslpath -u "$base")"
      if [ -d "$base" ]; then
        mktemp -d "$base/session-usage-XXXXXX"
        return
      fi
    fi
  fi
  mktemp -d
}
