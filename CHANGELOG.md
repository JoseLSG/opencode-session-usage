# Changelog

All notable changes to this project are documented in this file.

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
