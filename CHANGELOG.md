# Changelog

All notable changes to this project are documented in this file.

## [0.6.0] - 2026-12-30

### Added

- **Raw request** card: the active request context from OpenCode's
  experimental `GET /api/experimental/session/{id}/context/raw` endpoint,
  fetched on the same turn-completion cadence as Turn Timing. It lists the
  wire-ordered system prompt slices, tool definitions, and active-epoch
  messages in a part dropdown, newest part selected by default.
  - Dropdown labels include the index, role/slot, title, and token estimate,
    e.g. `#0 · system · Base harness prompt · 452 tok` or
    `#205 · assistant · … · 233 tok`; message parts show their role so user
    prompts (`user`) are easy to distinguish from assistant output.
  - Selecting a part shows its request-relative metadata (wire reference,
    role, category, characters, tokens, offset) in a wrapping row with the
    full string in a tooltip, followed by the part JSON in a scrollable,
    selectable `ui.code` block. The model label and
    `through seq · source · prompt tokens` summary sit above it.
  - Message parts resolve their body from the newest 100 messages already
    fetched for Turn Timing (whole message by `messageID`, or part by
    `partID`/index); missing bodies show a note. System and tools parts show
    metadata only until **Show prompt text** loads verbatim prompt/tool text
    from `context/raw?includePrompt=true`; **Hide prompt text** stops that
    extra request.
  - Reuses the Raw responses limits: 24,000 characters by default,
    **Show full** up to a 500,000-character display ceiling, and **Copy JSON**
    for the complete selected part with a local toast.
  - Resets selection, expansion, and prompt-text loading when the session or
    request signature changes; notes when a turn is still in progress; shows
    empty, loading, and error states. A footer notes that the endpoint is
    experimental and that provider-specific request bytes and headers are not
    exposed.
- Offline tests cover the Raw request card, default newest part, role labels,
  wrapping metadata, part selection, on-demand `includePrompt=true` loading,
  message resolution by message/part/index, truncation/copy reuse, request
  signature resets, busy/empty/loading/error states, and busy/refresh resource
  versions.
- `scripts/dev-desktop.ps1` (Windows) launches Desktop with `--plugin-hot
  --plugin-dir <checkout>` for hot-reload development without copying or
  approval prompts.

### Changed

- Panel, package, and manifest descriptions mention active request context;
  README derivation and privacy sections document `context/raw`, on-demand
  prompt text, and message resolution. Refreshed the real Desktop preview
  capture to include the Raw request card.

## [0.5.0] - 2026-12-30

### Added

- **Raw responses** card: shows the last closed turn's persisted assistant
  steps as raw JSON, one step at a time from a step dropdown that lists steps
  newest-first with their finish status and tool count (defaulting to the
  latest step). It reuses the Turn Timing message page, so there is no extra
  request.
  - Each step is the exact assistant message object pretty-printed with
    2-space indentation in a scrollable, selectable `ui.code` block
    (`language: "json"`, wrapping, 18-line viewport). The step selector and the
    action buttons share one row above the code block; the model label sits
    below that row.
  - The view shows the first 24,000 characters by default; when cut, a note
    reports `Showing first 24,000 of Y chars (N hidden; JSON truncated).`
  - **Show full** / **Show less** toggles the selected step between the capped
    view and the complete JSON up to a 500,000-character display ceiling.
    Reaching the ceiling shows a note that points to **Copy JSON** for the
    rest. The view returns to the capped state when the step, session, or turn
    changes.
  - **Copy JSON** copies the complete untruncated step JSON to the clipboard
    (via `System.CopyText`) regardless of the display limit and confirms with
    a local `Toast.Success` notification.
  - The step selection resets when the session or turn changes; a busy note
    clarifies that the card shows the last closed turn until the running turn
    finishes or **Refresh** is pressed.
  - Full message JSON can include reasoning text, tool call inputs and outputs
    inside tool state, and provider metadata. A footer note states that the
    raw content is shown locally only.
- Offline tests cover the raw JSON card, default latest-step view, step
  dropdown labels and selection, memo-version invalidation, the 24,000-character
  cap and hidden-count note, Show full and its 500,000-character ceiling,
  Copy JSON copying the complete step plus its toast, busy/empty/loading/error
  states, and that no extra message endpoint is requested. The UI test mock now
  supports `ui.code` and `ui.select`, and the service mock adds `System` and
  `Toast`.

### Changed

- Panel, package, and manifest descriptions mention raw turn responses; README
  derivation and privacy sections document the raw JSON display.

## [0.4.1] - 2026-12-30

### Changed

- **Model calls**: removed the ambiguous top-level call-count badge and moved
  the all-time total into the **All time** section header (`1,236 calls ·
  11 models`), alongside the existing **This session** caption
  (`320 calls · 3 failed`), so each count states its scope.
- **Context**: the usage percentage now appears once, as the card header
  badge; the duplicate percentage beside the `estimated / limit` value was
  removed.
- Offline tests assert the all-time header caption, that the top-level badge
  is gone, and that the context percentage appears exactly once.

### Documentation

- Refreshed `docs/preview.png` from a live Desktop capture to show the updated
  **Context** and **Model calls** cards.

## [0.4.0] - 2026-12-30

### Added

- **Model calls** card (replaces **Models**), focused on model call counts
  rather than only token share:
  - **This session** lists the models/variants used in the current session,
    sorted by call count (top 4 plus an `Other` row), with each model's calls,
    failed-step count, and the latest session error (for example
    `Rate limited (429)`). Counts come from persisted `assistant` messages
    fetched via `type=assistant` pages, following `cursor.next` for older
    history and capping at 20 pages / 4,000 steps with a truncation note.
  - **All time** keeps the top 6 models by total tokens and token-share bars,
    now labeled with call counts, plus `Other (n models)` with combined calls;
    the card badge shows total all-time calls.
  - A footer note defines a model call as one model generation step (a turn
    with tool calls uses several), notes that failed/retried or subagent steps
    are not 1:1 with provider requests, and that subagents count only in All
    time. No quota/remaining-limit estimate is shown.
- **All Sessions** now labels its KPI **Calls** (with a help tooltip defining
  the unit) and its chart **Daily calls** (series `Calls`), matching the new
  card's terminology.
- Offline tests cover current-session per-model counts across cursor pages,
  variant grouping, failed steps and the last error line, all-time call
  captions and overflow, the empty-session state, the 20-page cap/truncation
  note, refresh/busy resource versions, and the updated labels.
- Bash equivalents of the dev scripts: `scripts/install-local.sh`,
  `test/run.sh`, and the shared `scripts/lib/browser.sh` helper (browser
  discovery plus path conversion). They run on native Linux/macOS, WSL (using
  the Windows Chrome/Edge browser through interop and installing into the
  Windows profile), and Git Bash, and mirror the PowerShell scripts (`BROWSER` /
  `PLUGINS_DIR` overrides). `.gitattributes` pins `*.sh` to LF line endings and
  the scripts are marked executable in git.

### Changed

- README preview (`docs/preview.png`) is now a real OpenCode Desktop capture of
  the **Usage** panel, cropped to the panel and laid out as two equal-height
  halves side by side. It shows only the panel's own metrics, model
  identifiers, and tool names — no session list, conversation text, or
  workspace paths. Refreshed for this release to show the **Model calls** card.
- Current-session call counts add one assistant-only message resource
  (`/api/session/{id}/message?order=desc&limit=200&type=assistant`) plus cached
  cursor pages; the first page shares Turn Timing's turn-completion/manual
  Refresh cadence, so nothing extra runs on every streamed token.
- Data/privacy documentation lists the new assistant-only message request and
  clarifies that only model, finish, and error metadata are read from it.

### Removed

- The synthetic fixture preview renderer (`test/preview.html`,
  `test/preview.js`, `scripts/render-preview.ps1`, and
  `scripts/render-preview.sh`), along with its README instructions and
  `.gitignore` entry. README previews are now taken from the real Desktop app.

### Documentation

- README What it shows, derivation notes, Use, and Data and privacy sections
  describe the **Model calls** card, what counts as a model call, pagination
  and the page cap, and why totals are not provider quotas.
- README Development section now shows both PowerShell and bash commands for
  install and test, including WSL interop and browser-detection notes.

- Development instructions now cover Linux and macOS (`pwsh -NoProfile -File ...`)
  alongside Windows PowerShell, and `scripts/install-local.ps1` defaults to the
  platform-neutral `$HOME/.config/opencode/plugins` path.

## [0.3.1] - 2026-12-29

### Changed

- Context sources label column widened from 92px to 116px (including the
  `Other (n)` row) so labels such as `Project AGENTS.md`, `Global AGENTS.md`,
  `MCP instructions`, `Tools & catalog`, and `Tool definitions` no longer
  clip; share bars are ~24px shorter and truncation with a tooltip remains as
  a fallback.

## [0.3.0] - 2026-12-29

### Added

- **Tool Timing** card after *Models*: top 6 tools by call count with the
  server's median duration (`durationP50`), relative-duration bars, and call
  counts, plus failure or running notes when present and an `Other (n tools)`
  overflow row. Row tooltips break calls into ok / failed / running and show
  the exact median in ms. Missing medians show `–`; empty and missing-detail
  states are handled.

### Changed

- Stats request now uses `/api/experimental/session/stats?tools=detail`
  (same endpoint, ~3.4 KB response) so per-tool call counts and medians ride
  along with the existing totals; no new resource or refresh cadence.
- Offline tests cover the tool timing card (ordering, overflow row, failures,
  running tools, missing medians, empty/no-detail states) and assert the
  `tools=detail` request. Fixture stats totals now match the per-tool rows.

## [0.2.0] - 2026-12-29

### Added

- **Turn Timing** card between *Last Assistant Message* and *All Sessions*:
  - turn wall time badge and scope line (`Last turn · N steps`), with a
    `N failed excluded` note for provider-error steps;
  - tiles for Turn time, TTFT (median), Throughput (tok/s), and Tool share;
  - a tool-share bar with `Model · Tool · Other` legend and help text;
  - the last 6 completed steps, newest first, each with per-step TTFT,
    model time, tool time, and tok/s;
  - `running` badge and waiting notes while a turn has no completed step yet,
    and a `Turn in progress` note when a closed turn is shown during a new one.
- Turn selection, duration, and tok/s follow OpenCode's own TUI footer rules
  (first `user`/`synthetic` after the previous `idle` marker; hidden-reasoning
  and 3,000 tok/s fallbacks). Turns without a previous `idle` marker use the
  nearest input; pages without any input are labelled `page truncated`.
- New read-only fetch: `/api/session/{id}/message?order=desc&limit=100` via
  `Server.Resource` (decoded JSON body; `items=true` returns only lightweight
  index records, not messages). It refreshes when a turn finishes, when the
  `usageMessageId` changes while idle, and on **Refresh** — not on every
  streamed update or between steps.
- Command/panel descriptions and keywords now mention timing, latency, TTFT,
  and throughput; the header subtitle reads "Context, tokens, timing & cache".

### Changed

- Offline tests cover the timing card: idle-bounded turn selection, failed-step
  exclusion, per-step rows, busy/refresh version keys, empty and waiting
  states, hidden-reasoning fallback, and truncated pages.

## [0.1.0] - 2026-12-28

### Added

- Initial OpenCode Desktop GUI plugin (`session-usage`, contract `1.22`).
- `Usage` side-panel tab (400 px wide) with a fixed header and Refresh button.
- **Context** card: estimated/window tokens, percentage, progress bar, measured
  total, auto-compact trigger, and session/last cache-hit rates.
- **Context sources**: top 7 buckets with share bars plus an `Other (n)` row.
- **Session Totals** card: model label, cost badge, Input/Output/Reasoning,
  Cache read/Cache write, and Cache hit.
- **Last Assistant Message** card driven by `Session.usage`.
- **All Sessions** card: sessions/subagents, prompts, steps, active days,
  streak, cache hit, all-time tokens, 14-day steps chart, and tool totals.
- **Models** card: top 6 models by total tokens with share bars and step counts
  plus an `Other (n models)` row.
- Command `Usage: Toggle session usage panel` (`mod+alt+u`) and a `Usage` row
  in the session side-panel `+` menu with the same shortcut.
- Offline headless-Edge test harness with sanitized API fixtures.
- `package.json` with a `./gui-experimental` export pointing at `plugin.toml`,
  enabling GitHub and npm installation.
