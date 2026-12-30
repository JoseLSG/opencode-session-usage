# opencode-session-usage

A local [OpenCode Desktop](https://opencode.ai) GUI plugin that adds a **Usage** side-panel tab showing where a session's context is going, how many tokens you have used, how many model calls each model handled, how long the last turn took, which tools are slowest, the raw JSON of the last turn's assistant responses, and the active request context that went into the latest request — current session, last assistant message, and all time.

## Preview

![Usage panel in OpenCode Desktop](docs/preview.png)

*Real capture of the Usage panel in OpenCode Desktop, cropped to the panel (the session list and chat are not included). The full panel is shown as two equal-height halves side by side: the header, Context, Session Totals, Last Assistant Message, Turn Timing, and Raw responses cards on the left; Raw request, All Sessions, Model calls, and Tool Timing on the right. Captured while a turn was still running, so Turn Timing shows its "in progress" note and Raw responses shows the last closed turn's step JSON viewport. For this capture, Raw request has part #0 (Base harness prompt) selected in its metadata-only view with prompt text not loaded, so no prompt or message content is shown.*

## What it shows

| Card | Contents |
|---|---|
| **Context** | Estimated tokens / window limit, usage %, progress bar, measured tokens, auto-compact threshold, session and last-turn cache-hit rates. |
| **Context sources** | Top 7 prompt/context buckets (Shell, Reasoning, Compaction, Media, Tools & catalog, etc.) with share bars, plus `Other (n)`. |
| **Session Totals** | Model label, cost badge, and the session's Input / Output / Reasoning / Cache read / Cache write / Cache hit metrics. |
| **Last Assistant Message** | The same token breakdown for the latest assistant step, read from live session state. |
| **Turn Timing** | Last completed turn: total time, median TTFT, throughput, tool share, a model/tool split bar, and the last 6 completed steps with per-step TTFT, model/tool time, and tok/s. |
| **Raw responses** | The last closed turn's persisted assistant steps as raw JSON, picked from a step dropdown (latest by default; options show finish and tool count), pretty-printed in a scrollable, selectable code block. The view shows the first 24,000 characters by default, **Show full** raises the display limit to 500,000 characters, and **Copy JSON** copies the complete selected step. |
| **Raw request** | The active request context from OpenCode's experimental `context/raw` endpoint: a part dropdown over system prompt slices, tool definitions, and active-epoch messages (newest part by default; message labels show `user` or `assistant` role). Shows request-relative metadata in a wrapping row and the selected part JSON in a scrollable code block; message bodies resolve from the newest 100 messages, and **Show prompt text** loads verbatim prompt/tool text on demand. Reuses the 24,000-character default, **Show full** up to 500,000 characters, and **Copy JSON**. |
| **All Sessions** | Sessions, prompts, calls, active days, streak, cache hit, all-time tokens, recent daily-calls bar chart, and tool success/failure totals. |
| **Model calls** | This session's calls per model/variant (persisted assistant steps), with failed counts and the latest error (for example a 429 rate limit). All time: total calls and model count in the section header, top 6 models by total tokens with share bars and call counts, plus `Other (n models)`. |
| **Tool Timing** | Top 6 tools by call count with median duration (`durationP50`), relative-duration bars, call counts, and failure/running notes, plus `Other (n tools)`. |

How the numbers are derived:

- **Input** = fresh input + cache read + cache write.
- **Cache hit** = cache read / total input.
- **Context %** = `estimatedTotal` / `window.limit`; measured usage and the auto-compact threshold come from the context-usage endpoint.
- **Other (n)** in Context sources aggregates buckets after the top 7. **Other (n models)** aggregates models after the top 6, ranked by total tokens (`input + output + reasoning + cache read + cache write`), and sums their calls.
- **Model call** = one model generation step (the stats endpoint's `steps` unit); a turn with tool calls uses several, so calls are not prompts, tool calls, or tokens. All-time call counts come from `stats.models[].steps` and are also shown as **Calls** in All Sessions and the **Daily calls** chart (last 14 active days returned by the stats endpoint).
- Current-session call counts read persisted `assistant` messages from `/api/session/{id}/message?order=desc&limit=200&type=assistant`, following `cursor.next` for older pages (capped at 20 pages / 4,000 steps, with a note if truncated). Rows are sorted by call count, top 4 models/variants are shown plus `Other (n models)`, and failed steps are those with `error` or `finish: "error"`; the latest error line shows `error.message` plus its HTTP status when present. Subagent sessions are counted only in All time. These are local persisted steps, not a provider quota or remaining allowance — retries, refused requests, compaction calls, and other clients on the same account or network are not represented 1:1, and no limit is guessed.
- **Tool Timing** reads `tools.usage` from the stats endpoint with `?tools=detail`, sorted by call count (ties by name) and capped at the top 6; the overflow row sums the remaining tools' calls. Each row's median is the server's `durationP50` across all sessions, in ms, computed from completed tool calls (`time.completed − coalesce(time.ran, time.created)`). Interactive tools such as `question` include human wait time, and tools with no completed call show `–`. Bars are scaled to the slowest median shown; row tooltips break down calls into ok / failed / running and show the exact median in ms.

How Turn Timing is derived (from the session's newest message page, `order=desc&limit=100`):

- **Turn** = the latest closed turn, using the same rules as OpenCode's TUI footer: it starts at the first `user` or `synthetic` message after the previous `idle` marker, and ends at the latest terminal assistant step (`stop`, `error`, or any finish other than `tool-calls`/`unknown`). Sessions without `idle` markers fall back to the nearest input before that step. While a new turn is still running, the last closed turn stays on screen with an "in progress" note.
- **Turn time** = the turn's input `time.created` to the terminal assistant step's `time.completed`.
- Per timed step: **TTFT** = `firstToken − created`; **model time** = `streamed − created` (TTFT through end of stream); **tool time** = `completed − streamed` (tool execution and any waiting after the stream ends).
- **TTFT** tile = median across the turn's timed steps; the help text also shows the first step's TTFT.
- **Throughput** = `(output + reasoning) / decode time`, where decode time is `streamed − firstToken`. As in OpenCode's TUI, a step falls back to `streamed − created` when its reasoning text is hidden (visible reasoning characters fewer than reasoning tokens) or when the result would exceed 3,000 tok/s.
- **Tool share** = summed tool time ÷ turn time; the caption shows `Model`, `Tool`, and (when at least 100 ms) `Other`, which covers prompt queueing, gaps between steps, and failed steps.
- Failed steps (provider errors) and unfinished steps are excluded from the sums and noted as `N failed excluded`. A turn that fills the whole 100-message page is labelled `page truncated`.
- The message page is fetched once when a turn finishes (and on **Refresh**), not on every streamed update, because it includes full message and tool-output content.
- **Raw responses** reuses that same message page (no extra request). It shows one assistant step of the last closed turn at a time, chosen from a dropdown that lists steps newest-first with labels like `Step 48 (latest) · stop` or `Step 47 · tool-calls · 2 tools`; it defaults to the latest step and resets to the latest when the session or turn changes. The step's exact persisted assistant message JSON is pretty-printed with 2-space indentation in a scrollable, selectable `ui.code` block (`language: "json"`, wrapping, 18-line viewport). By default it shows the first 24,000 characters; when cut, a note reports `Showing first 24,000 of Y chars (N hidden; JSON truncated).` **Show full** toggles the selected step to the complete JSON up to a 500,000-character display ceiling (with a note when the ceiling is reached), resets to the capped view on step or turn changes, and **Copy JSON** copies the complete untruncated step JSON to the clipboard regardless of the display limit, with a local confirmation toast. It can include reasoning text, tool inputs/outputs, and provider metadata; while a turn is running, the card keeps showing the last closed turn and notes that it updates when the turn finishes or **Refresh** is pressed.

How Raw request is derived (from OpenCode's experimental `context/raw` endpoint):

- The card calls `/api/experimental/session/{id}/context/raw` on the same turn-completion cadence as Turn Timing (and on **Refresh**). The endpoint returns the active epoch's latest request context in wire order (`throughSeq`, `source`, `measuredPrompt`, and `parts`); provider-specific request bytes and headers are not exposed.
- Each part carries an index, slot (`system`, `tools`, or `messages`), wire reference, role, category, title, character count, estimated token count, and offset. The dropdown lists every part with labels like `#0 · system · Base harness prompt · 452 tok` or `#205 · assistant · … · 233 tok`; message parts use their role (`user` for your prompts, `assistant` for model output) so user prompts are easy to identify. The newest part is selected by default.
- The model label and `through seq · live/estimated · prompt N tok` summary come from the response; the selected part's metadata wraps across lines with the full string in a tooltip. The selected part JSON uses the same scrollable `ui.code` block style as Raw responses.
- For `system` and `tools` parts, only metadata is shown until **Show prompt text** is pressed; that requests `/api/experimental/session/{id}/context/raw?includePrompt=true` and shows the verbatim prompt/tool text. **Hide prompt text** stops requesting it.
- For `messages` parts, the body resolves from the newest 100 messages already fetched for Turn Timing (whole message by `messageID`, or part by `partID`/index); parts outside that page show a note. Because this is the active request context, after a compaction earlier history appears through the compaction summary rather than as individual messages.
- Display limits match Raw responses: 24,000 characters by default, **Show full** up to a 500,000-character display ceiling, and **Copy JSON** for the complete selected part with a local toast. Selection resets on session or request changes; while a turn is running, the card keeps the last fetched context and notes that it updates when the turn finishes or **Refresh** is pressed.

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
- **Refresh** re-requests the data (including a mid-turn timing, raw-response, raw-request, and model-call snapshot); the panel also updates automatically as the session changes, and Turn Timing, Raw responses, Raw request, and current-session model calls update when a running turn finishes.

## Data and privacy

The plugin is read-only. It makes GET requests through OpenCode's resource cache to the local OpenCode server:

- `/api/session/{id}` — session totals and model
- `/api/experimental/session/{id}/context/usage?topItems=1` — context, cache, and source buckets
- `/api/experimental/session/{id}/context/raw` — active-request context index used by Raw request (wire-ordered part metadata, offsets, character/token counts, and request summary)
- `/api/experimental/session/{id}/context/raw?includePrompt=true` — requested only after pressing **Show prompt text** in Raw request, returning verbatim system-prompt slices and tool definitions for the selected part
- `/api/experimental/session/stats?tools=detail` — all-time stats, daily activity, per-model usage and call counts, and per-tool call counts and median durations
- `/api/session/{id}/message?order=desc&limit=100` — newest 100 messages, used for Turn Timing (timestamps and token counts), Raw responses (raw assistant message JSON), and resolving Raw request message bodies; no extra message request is made for Raw responses or Raw request
- `/api/session/{id}/message?order=desc&limit=200&type=assistant` (and older pages via `cursor.next`) — assistant steps for current-session model call counts, failed counts, and the latest error message/status

The **Last Assistant Message** card uses `Session.usage` already held in memory. The newest message page contains full message text and tool output; **Raw responses** displays the selected assistant step's persisted JSON on screen (reasoning text, tool inputs/outputs stored in tool state, and provider metadata when present): 24,000 characters by default, up to 500,000 characters when **Show full** is on. **Raw request** displays the active request context locally on screen: part metadata by default, and when you select a part, its JSON — system/tool parts show verbatim prompt or tool text only after **Show prompt text**, while message parts can include user prompts and assistant/model content resolved from the newest 100 messages. Because these cards are raw context views, selecting those parts can show user prompts or message content on screen; the plugin never stores or forwards that content, and prompt/tool text is only fetched on demand. **Copy JSON** puts the complete untruncated selected step or part JSON on the system clipboard when you press it and shows a local toast; the plugin itself does not persist that text. Turn Timing reads only the turn structure, timestamps, and token counts, and Model calls reads only each assistant step's model, finish, and error metadata. The first message pages run when the session opens, when a running turn finishes, and when you press **Refresh** — not on every streamed update; older cursor pages are cached and only re-requested when the cursor changes. The `context/raw` endpoint is experimental and may change in future OpenCode releases.

It declares no capabilities, makes no external network calls, writes no files, uses no durable stores, and sends no telemetry. The clipboard is only written when you press **Copy JSON**. The raw messages themselves live in OpenCode's local session store, and their lifetime is whatever OpenCode keeps there (the plugin does not create, shorten, or manage that storage). The only persistent trace is OpenCode Desktop's own plugin approval record (tied to the SHA-256 hash of the plugin files); editing files may prompt for approval again.

## Development

The repo lives in your checkout; the normal Desktop launch loads the plugin copy from `~/.config/opencode/plugins/session-usage/` (`%USERPROFILE%\.config\opencode\plugins\session-usage` on Windows). For hot-reload development, `scripts\dev-desktop.ps1` launches Desktop with `--plugin-hot --plugin-dir <this checkout>`, so saving a file reloads the plugin without copying or approval prompts. The plugin is plain JavaScript with no OS-specific code. The dev scripts come in two flavors with identical behavior — pick whichever fits your shell:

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

Pass `-PluginsDir <dir>` (PowerShell) or a directory argument / `PLUGINS_DIR` (bash) to install somewhere else. Under WSL, `install-local.sh` defaults to the Windows profile (`%USERPROFILE%\.config\opencode\plugins`) because that is where Windows Desktop loads plugins; an explicit argument overrides it. Then reload from **Settings → Extensions → Plugins** (or restart Desktop) and approve if prompted. For isolated Desktop development, `opencode-desktop --plugin-dir <folder>` runs a folder for one launch without approval prompts, `--plugin-hot` reloads on save, and `--plugin-index` prints every discovered plugin and its state. On Windows, `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev-desktop.ps1` launches Desktop with both flags pointed at this checkout (close the current Desktop window first).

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

To refresh the README preview, take a screenshot of the running Usage panel in OpenCode Desktop and crop it to the panel (no session list or chat), then recompose it as two equal-height columns. There is no automated screenshot script; the committed image is a real Desktop capture.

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
scripts/dev-desktop.ps1     Launch Desktop with --plugin-hot --plugin-dir for this checkout (Windows)
scripts/lib/browser.sh      Shared bash browser discovery and path conversion
test/                  Offline headless-browser test and sanitized fixtures
```

The only real screenshot committed is `docs/preview.png`, cropped to the Usage panel itself: it shows the panel's aggregate usage numbers, model identifiers, tool names, the Raw responses card's visible assistant JSON viewport (metadata and the start of a reasoning part), and the Raw request card in its metadata-only view of part #0 (Base harness prompt) with prompt text not loaded — no session list, user prompts, chat transcript, or workspace paths. The offline test uses only sanitized fixtures and never reads real session data.

## Roadmap

- Optional timing histograms or per-model timing comparisons.

## Credits and license

MIT © 2026 JoseLSG. See [LICENSE](LICENSE).

The panel layout and metric set are inspired by [OpenChamber](https://github.com/openchamber/openchamber) (MIT). This project contains no OpenChamber code or assets and is not affiliated with or endorsed by OpenChamber or OpenCode.
