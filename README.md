# opencode-session-usage

A local [OpenCode Desktop](https://opencode.ai) GUI plugin that adds a **Usage** side-panel tab showing where a session's context is going, how many tokens you have used, how long the last turn took, and which tools are slowest — current session, last assistant message, and all time.

## Preview

![Usage panel in OpenCode Desktop](docs/preview.png)

*Real capture of the Usage panel in OpenCode Desktop, cropped to the panel (the session list and chat are not included). The full panel is shown as two equal-height halves side by side: top cards on the left, lower cards on the right. Captured while a turn was still running, so Turn Timing shows its "in progress" note and the last turn is the latest closed one.*

## What it shows

| Card | Contents |
|---|---|
| **Context** | Estimated tokens / window limit, usage %, progress bar, measured tokens, auto-compact threshold, session and last-turn cache-hit rates. |
| **Context sources** | Top 7 prompt/context buckets (Shell, Reasoning, Compaction, Media, Tools & catalog, etc.) with share bars, plus `Other (n)`. |
| **Session Totals** | Model label, cost badge, and the session's Input / Output / Reasoning / Cache read / Cache write / Cache hit metrics. |
| **Last Assistant Message** | The same token breakdown for the latest assistant step, read from live session state. |
| **Turn Timing** | Last completed turn: total time, median TTFT, throughput, tool share, a model/tool split bar, and the last 6 completed steps with per-step TTFT, model/tool time, and tok/s. |
| **All Sessions** | Sessions, prompts, steps, active days, streak, cache hit, all-time tokens, recent daily-steps bar chart, and tool success/failure totals. |
| **Models** | Top 6 models by total tokens with share bars and step counts, plus `Other (n models)`. |
| **Tool Timing** | Top 6 tools by call count with median duration (`durationP50`), relative-duration bars, call counts, and failure/running notes, plus `Other (n tools)`. |

How the numbers are derived:

- **Input** = fresh input + cache read + cache write.
- **Cache hit** = cache read / total input.
- **Context %** = `estimatedTotal` / `window.limit`; measured usage and the auto-compact threshold come from the context-usage endpoint.
- **Other (n)** in Context sources aggregates buckets after the top 7. **Other (n models)** aggregates models after the top 6, ranked by total tokens (`input + output + reasoning + cache read + cache write`), and sums their steps.
- The daily steps chart shows the last 14 active days returned by the stats endpoint.
- **Tool Timing** reads `tools.usage` from the stats endpoint with `?tools=detail`, sorted by call count (ties by name) and capped at the top 6; the overflow row sums the remaining tools' calls. Each row's median is the server's `durationP50` across all sessions, in ms, computed from completed tool calls (`time.completed − coalesce(time.ran, time.created)`). Interactive tools such as `question` include human wait time, and tools with no completed call show `–`. Bars are scaled to the slowest median shown; row tooltips break down calls into ok / failed / running and show the exact median in ms.

How Turn Timing is derived (from the session's newest message page, `order=desc&limit=100`):

- **Turn** = the latest closed turn, using the same rules as OpenCode's TUI footer: it starts at the first `user` or `synthetic` message after the previous `idle` marker, and ends at the latest terminal assistant step (`stop`, `error`, or any finish other than `tool-calls`/`unknown`). Sessions without `idle` markers fall back to the nearest input before that step. While a new turn is still running, the last closed turn stays on screen with an "in progress" note.
- **Turn time** = the turn's input `time.created` to the terminal assistant step's `time.completed`.
- Per timed step: **TTFT** = `firstToken − created`; **model time** = `streamed − created` (TTFT through end of stream); **tool time** = `completed − streamed` (tool execution and any waiting after the stream ends).
- **TTFT** tile = median across the turn's timed steps; the help text also shows the first step's TTFT.
- **Throughput** = `(output + reasoning) / decode time`, where decode time is `streamed − firstToken`. As in OpenCode's TUI, a step falls back to `streamed − created` when its reasoning text is hidden (visible reasoning characters fewer than reasoning tokens) or when the result would exceed 3,000 tok/s.
- **Tool share** = summed tool time ÷ turn time; the caption shows `Model`, `Tool`, and (when at least 100 ms) `Other`, which covers prompt queueing, gaps between steps, and failed steps.
- Failed steps (provider errors) and unfinished steps are excluded from the sums and noted as `N failed excluded`. A turn that fills the whole 100-message page is labelled `page truncated`.
- The message page is fetched once when a turn finishes (and on **Refresh**), not on every streamed update, because it includes full message and tool-output content. The plugin uses only timestamps and token counts.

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
- **Refresh** re-requests the data (including a mid-turn timing snapshot); the panel also updates automatically as the session changes, and Turn Timing updates when a running turn finishes.

## Data and privacy

The plugin is read-only. It makes GET requests through OpenCode's resource cache to the local OpenCode server:

- `/api/session/{id}` — session totals and model
- `/api/experimental/session/{id}/context/usage?topItems=1` — context, cache, and source buckets
- `/api/experimental/session/stats?tools=detail` — all-time stats, daily activity, per-model usage, and per-tool call counts and median durations
- `/api/session/{id}/message?order=desc&limit=100` — newest 100 messages, used only for Turn Timing (timestamps and token counts)

The **Last Assistant Message** card uses `Session.usage` already held in memory. The message page does contain message text and tool output, but the plugin never displays, stores, or forwards it; it reads only the turn structure, timestamps, and token counts. That request runs when the session opens, when a running turn finishes, and when you press **Refresh** — not on every streamed update.

It declares no capabilities, makes no external network calls, writes no files, uses no durable stores, and sends no telemetry. The only persistent trace is OpenCode Desktop's own plugin approval record (tied to the SHA-256 hash of the plugin files); editing files may prompt for approval again.

## Development

The repo lives in your checkout; the running Desktop app loads the plugin copy from `~/.config/opencode/plugins/session-usage/` (`%USERPROFILE%\.config\opencode\plugins\session-usage` on Windows). The plugin is plain JavaScript with no OS-specific code. The dev scripts come in two flavors with identical behavior — pick whichever fits your shell:

- **PowerShell** (`scripts/*.ps1`, `test/run.ps1`): Windows PowerShell 5.1 on Windows, or [PowerShell 7](https://aka.ms/powershell) (`pwsh`) on Windows, Linux, and macOS.
- **Bash** (`scripts/*.sh`, `test/run.sh`): Linux, macOS, WSL, and Git Bash for Windows. Shared browser discovery and path conversion live in `scripts/lib/browser.sh`.

Sync the working files into the plugins folder for a live test:

```powershell
# Windows (Windows PowerShell or PowerShell 7)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-local.ps1
```

```bash
# Linux / macOS (PowerShell 7)
pwsh -NoProfile -File scripts/install-local.ps1
```

```bash
# Linux, macOS, WSL, or Git Bash
bash scripts/install-local.sh
```

Pass `-PluginsDir <dir>` (PowerShell) or a directory argument / `PLUGINS_DIR` (bash) to install somewhere else. Under WSL, `install-local.sh` defaults to the Windows profile (`%USERPROFILE%\.config\opencode\plugins`) because that is where Windows Desktop loads plugins; an explicit argument overrides it. Then reload from **Settings → Extensions → Plugins** (or restart Desktop) and approve if prompted. For isolated Desktop development, `opencode-desktop --plugin-dir <folder>` runs a folder for one launch without approval prompts, `--plugin-hot` reloads on save, and `--plugin-index` prints every discovered plugin and its state.

Run the offline test (mocked `@opencode/plugin` and `@opencode/ui`, sanitized API fixtures, headless Edge/Chrome):

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -File test\run.ps1
# or point at a specific Chromium browser
powershell -NoProfile -ExecutionPolicy Bypass -File test\run.ps1 -Browser "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

```bash
# Linux / macOS / WSL / Git Bash (PowerShell 7)
pwsh -NoProfile -File test/run.ps1
# or point at a specific Chromium browser
pwsh -NoProfile -File test/run.ps1 -Browser /usr/bin/google-chrome
```

```bash
# Linux, macOS, WSL, or Git Bash
bash test/run.sh
# or point at a specific Chromium browser
BROWSER=/usr/bin/google-chrome bash test/run.sh
```

All scripts auto-detect a Chromium browser (Edge/Chrome on Windows, `/usr/bin/microsoft-edge`, `/usr/bin/google-chrome`, or the standard Chrome/Edge app bundles on Linux/macOS); pass `-Browser` or `BROWSER` only for a non-standard install. On Linux, Chromium packages are usually at `/usr/bin/chromium` or `/usr/bin/chromium-browser`; pass that path explicitly. Under WSL the bash scripts call the Windows browser through interop (WSLInterop); if your distro has interop disabled, install Chromium inside WSL or register WSLInterop as root (`echo ':WSLInterop:M::MZ::/init:PF' > /proc/sys/fs/binfmt_misc/register`). Under Git Bash, `$HOME` is already the Windows home directory.

Render the synthetic fixture preview (`test/preview-synthetic.png`, a local dev artifact — the README image `docs/preview.png` is a real Desktop capture and is not overwritten) with the same browser discovery:

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\render-preview.ps1
```

```bash
# Linux / macOS (PowerShell 7)
pwsh -NoProfile -File scripts/render-preview.ps1
```

```bash
# Linux, macOS, WSL, or Git Bash (optional output path argument)
bash scripts/render-preview.sh
# PowerShell equivalent of the optional output path: -OutFile <path.png>
```

It loads `test/preview.html`, runs `init.js` against the sanitized fixtures, turns the real `ui.*` node tree into HTML, balances the cards across two 400px columns, and screenshots the composite at 2x via headless Edge/Chrome. The fixture renderer never reads real session data; it is only a visual sanity check of `init.js` against the fixtures.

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
docs/preview.png       Real OpenCode Desktop capture of the Usage panel (README preview)
scripts/install-local.ps1   Copy plugin files into OpenCode's global plugins folder (PowerShell)
scripts/install-local.sh    Same, for bash (Linux, macOS, WSL, Git Bash)
scripts/render-preview.ps1  Render test/preview-synthetic.png with headless Edge/Chrome (PowerShell)
scripts/render-preview.sh   Same, for bash
scripts/lib/browser.sh      Shared bash browser discovery and path conversion
test/                  Offline headless-browser test, synthetic preview renderer, and sanitized fixtures
```

The only real screenshot committed is `docs/preview.png`, cropped to the Usage panel itself: it shows the panel's aggregate usage numbers, model identifiers, and tool names, with no session list, conversation text, or workspace paths. The synthetic fixture preview (`scripts/render-preview.ps1` / `.sh`) never reads real session data.

## Roadmap

- Optional timing histograms or per-model timing comparisons.

## Credits and license

MIT © 2026 JoseLSG. See [LICENSE](LICENSE).

The panel layout and metric set are inspired by [OpenChamber](https://github.com/openchamber/openchamber) (MIT). This project contains no OpenChamber code or assets and is not affiliated with or endorsed by OpenChamber or OpenCode.
