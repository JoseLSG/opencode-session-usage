# opencode-session-usage

A local [OpenCode Desktop](https://opencode.ai) GUI plugin that adds a **Usage** side-panel tab showing where a session's context is going and how many tokens you have used — current session, last assistant message, and all time.

## What it shows

| Card | Contents |
|---|---|
| **Context** | Estimated tokens / window limit, usage %, progress bar, measured tokens, auto-compact threshold, session and last-turn cache-hit rates. |
| **Context sources** | Top 7 prompt/context buckets (Shell, Reasoning, Compaction, Media, Tools & catalog, etc.) with share bars, plus `Other (n)`. |
| **Session Totals** | Model label, cost badge, and the session's Input / Output / Reasoning / Cache read / Cache write / Cache hit metrics. |
| **Last Assistant Message** | The same token breakdown for the latest assistant step, read from live session state. |
| **All Sessions** | Sessions, prompts, steps, active days, streak, cache hit, all-time tokens, recent daily-steps bar chart, and tool success/failure totals. |
| **Models** | Top 6 models by total tokens with share bars and step counts, plus `Other (n models)`. |

How the numbers are derived:

- **Input** = fresh input + cache read + cache write.
- **Cache hit** = cache read / total input.
- **Context %** = `estimatedTotal` / `window.limit`; measured usage and the auto-compact threshold come from the context-usage endpoint.
- **Other (n)** in Context sources aggregates buckets after the top 7. **Other (n models)** aggregates models after the top 6, ranked by total tokens (`input + output + reasoning + cache read + cache write`), and sums their steps.
- The daily steps chart shows the last 14 active days returned by the stats endpoint.

## Requirements

- OpenCode Desktop with GUI plugin support for contract **`1.22`**.
- The GUI plugin API is experimental and may change between releases; a newer contract may require small updates.
- No privileged plugin capabilities are requested.

## Install

### Option A — install from GitHub with the OpenCode CLI

```sh
opencode plugin add github:JoseLSG/opencode-session-usage
```

OpenCode installs the package, adds it to your global config (`plugins`), and Desktop asks you to approve/enable it the first time. Confirm or toggle it under **Settings → Extensions → Plugins**.

Update or remove later:

```sh
opencode plugin check
opencode plugin update
opencode plugin remove github:JoseLSG/opencode-session-usage
```

### Option B — clone into the plugins folder

```powershell
git clone https://github.com/JoseLSG/opencode-session-usage.git "$env:USERPROFILE\.config\opencode\plugins\session-usage"
```

```sh
# macOS / Linux
git clone https://github.com/JoseLSG/opencode-session-usage.git ~/.config/opencode/plugins/session-usage
```

Restart or reload Desktop and approve the plugin. Update with `git pull` in that folder. This is also the restore route after a clean OS install.

### Option C — point config at a local checkout

```jsonc
// opencode.jsonc
{
  "plugins": ["S:\\projects\\opencode-session-usage"]
}
```

Relative paths (`"./plugins/session-usage"`), absolute paths, and `file://` URLs are accepted; use a directory, not a single file. Desktop asks before enabling plugins from config. Do not also keep a copy under `~/.config/opencode/plugins/` — pick one install route.

## Use

- Press **`Ctrl+Alt+U`** (macOS: **`Cmd+Alt+U`**) to toggle the panel.
- Or open the side panel's **`+`** menu and choose **Usage** (the `Ctrl+Alt+U` shortcut is shown beside it).
- Or run the command palette (`Ctrl+P`) and search **Usage** → **Usage: Toggle session usage panel**.
- The panel also appears as the **Usage** tab in the side-panel tab strip.
- **Refresh** re-requests the data; the panel also updates automatically as the session changes.

## Data and privacy

The plugin is read-only. It makes GET requests through OpenCode's resource cache to the local OpenCode server:

- `/api/session/{id}` — session totals and model
- `/api/experimental/session/{id}/context/usage?topItems=1` — context, cache, and source buckets
- `/api/experimental/session/stats` — all-time stats, daily activity, and per-model usage

The **Last Assistant Message** card uses `Session.usage` already held in memory, so no message list is fetched.

It declares no capabilities, makes no external network calls, writes no files, uses no durable stores, and sends no telemetry. The only persistent trace is OpenCode Desktop's own plugin approval record (tied to the SHA-256 hash of the plugin files); editing files may prompt for approval again.

## Development

The repo was developed from `S:\projects\opencode-session-usage` while the running Desktop app loads the plugin copy from `~/.config/opencode/plugins/session-usage/`.

Sync the working files into the plugins folder for a live test:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-local.ps1
```

Then reload from **Settings → Extensions → Plugins** (or restart Desktop) and approve if prompted. For isolated Desktop development, `opencode-desktop --plugin-dir <folder>` runs a folder for one launch without approval prompts, `--plugin-hot` reloads on save, and `--plugin-index` prints every discovered plugin and its state.

Run the offline test (mocked `@opencode/plugin` and `@opencode/ui`, sanitized API fixtures, headless Edge/Chrome):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File test\run.ps1
# or point at a specific Chromium browser
powershell -NoProfile -ExecutionPolicy Bypass -File test\run.ps1 -Browser "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

Release checklist:

1. Update the version in `plugin.toml` and `package.json`.
2. Add a `CHANGELOG.md` entry.
3. Run the offline test and verify the panel live.
4. Commit, tag (`vX.Y.Z`), and push.

Layout:

```text
plugin.toml            GUI plugin manifest (id session-usage, contract 1.22)
init.js                Window half: panel, command, + menu item, rendering
package.json           Package metadata for GitHub/npm installs; exports ./gui-experimental -> ./plugin.toml
scripts/install-local.ps1  Copy plugin files into OpenCode's global plugins folder
test/                  Offline headless-browser test and sanitized fixtures
```

No real desktop or session screenshots are committed to this repo.

## Roadmap

- **Phase 2 (optional):** turn timing metrics — TTFT, model vs tool time, tok/s — when the data is available from OpenCode's API.
- Wider context-source labels if the panel width allows.

## Credits and license

MIT © 2026 JoseLSG. See [LICENSE](LICENSE).

The panel layout and metric set are inspired by [OpenChamber](https://github.com/openchamber/openchamber) (MIT). This project contains no OpenChamber code or assets and is not affiliated with or endorsed by OpenChamber or OpenCode.
