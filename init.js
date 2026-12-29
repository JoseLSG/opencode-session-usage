const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");

const PANEL_ID = "main";
const CONTEXT_LABEL_WIDTH = 116;
const TIMING_PAGE_LIMIT = 100;
const TIMING_RECENT_STEPS = 6;
const TIMING_MAX_TOKENS_PER_SECOND = 3000;

const BUCKET_LABELS = {
  shell: "Shell",
  codemode: "Code Mode",
  compaction: "Compaction",
  cm_catalog: "Tools & catalog",
  reasoning: "Reasoning",
  messages: "Messages",
  media: "Media",
  thinking: "Thinking",
  agents_global: "Global AGENTS.md",
  agents_project: "Project AGENTS.md",
  baseline: "Base prompt",
  skills: "Skills",
  mcp: "MCP instructions",
  tools: "Tool definitions",
  other: "Other",
};

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function fmtInt(value) {
  return String(Math.max(0, Math.round(num(value)))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function fmtCompact(value) {
  const n = num(value);
  if (n >= 1000000000) return (n / 1000000000).toFixed(2) + "B";
  if (n >= 1000000) return (n / 1000000).toFixed(2) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return String(Math.round(n));
}

function fmtPct(value) {
  return (Math.round(num(value) * 10) / 10).toFixed(1) + "%";
}

function fmtCost(value) {
  const n = num(value);
  if (n === 0) return "$0.00";
  if (n < 0.01) return "$" + n.toFixed(4);
  return "$" + n.toFixed(2);
}

function fmtDuration(value) {
  const n = Math.max(0, num(value));
  if (n < 1000) return Math.round(n) + "ms";
  if (n < 60000) return (n / 1000).toFixed(1) + "s";
  if (n < 3600000) return Math.floor(n / 60000) + "m " + Math.floor((n % 60000) / 1000) + "s";
  if (n < 86400000) return Math.floor(n / 3600000) + "h " + Math.floor((n % 3600000) / 60000) + "m";
  return Math.floor(n / 86400000) + "d " + Math.floor((n % 86400000) / 3600000) + "h";
}

function fmtRate(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "\u2013";
  const rounded = n >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
  return String(rounded) + " tok/s";
}

function fmtShare(part, total) {
  const t = num(total);
  if (t <= 0) return "\u2013";
  return fmtPct(Math.max(0, Math.min(100, (num(part) / t) * 100)));
}

function unwrap(json) {
  if (json !== null && typeof json === "object" && json.data !== undefined) return json.data;
  return json;
}

function summarizeTokens(tokens) {
  const t = tokens !== null && typeof tokens === "object" ? tokens : {};
  const cache = t.cache !== null && typeof t.cache === "object" ? t.cache : {};
  const freshInput = num(t.input);
  const output = num(t.output);
  const reasoning = num(t.reasoning);
  const cacheRead = num(cache.read !== undefined ? cache.read : t.cacheRead);
  const cacheWrite = num(cache.write !== undefined ? cache.write : t.cacheWrite);
  const totalInput = freshInput + cacheRead + cacheWrite;
  const cacheHit = totalInput > 0 ? (cacheRead / totalInput) * 100 : 0;
  return {
    freshInput: freshInput,
    totalInput: totalInput,
    output: output,
    reasoning: reasoning,
    cacheRead: cacheRead,
    cacheWrite: cacheWrite,
    cacheHit: cacheHit,
  };
}

function totalTokens(tokens) {
  return num(tokens && tokens.input) + num(tokens && tokens.output) + num(tokens && tokens.reasoning) + num(tokens && tokens.cache && tokens.cache.read) + num(tokens && tokens.cache && tokens.cache.write);
}

function modelLabel(source) {
  if (source === null || source === undefined) return "Unknown model";
  const m = source.model !== undefined && source.model !== null ? source.model : source;
  const provider = m.providerId || m.providerID || "";
  const id = m.modelId || m.id || "unknown";
  let label = (provider ? provider + "/" : "") + id;
  const variant = m.variant !== undefined ? m.variant : source.variant;
  if (variant && variant !== "default") label += " #" + variant;
  return label;
}

function prettyBucketLabel(bucket) {
  if (bucket && typeof bucket.label === "string" && bucket.label.length > 0) return bucket.label;
  const id = bucket && bucket.id ? String(bucket.id) : "other";
  if (BUCKET_LABELS[id]) return BUCKET_LABELS[id];
  return id.replace(/_/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
}

function card(key, title, badge, children) {
  const header = [
    ui.text(title, {
      key: "title",
      size: 12,
      weight: "semibold",
      color: "text-strong",
      grow: 1,
      minW: 0,
      noWrap: true,
      truncate: true,
    }),
  ];
  if (badge) {
    header.push(ui.badge({ key: "badge", text: badge, variant: "neutral" }));
  }
  const nodes = [ui.row({ key: "header", w: "full", align: "center", gap: 8, justify: "between" }, header)];
  for (let i = 0; i < children.length; i++) {
    if (children[i]) nodes.push(children[i]);
  }
  return ui.col({
    key: key,
    w: "full",
    fill: "surface-1",
    border: "border-weak",
    borderWidth: 1,
    radius: 10,
    pad: 12,
    gap: 10,
  }, nodes);
}

function metricTile(key, label, value, help) {
  const tile = {
    key: key,
    grow: 1,
    minW: 0,
    gap: 1,
  };
  if (help) tile.help = help;
  return ui.col(tile, [
    ui.text(label, { size: 11, color: "text-weak", noWrap: true, truncate: true }),
    ui.text(value, {
      size: 15,
      weight: "semibold",
      color: "text-strong",
      tabular: true,
      mono: true,
      noWrap: true,
    }),
  ]);
}

function metricRow(key, tiles) {
  const children = [];
  for (let i = 0; i < tiles.length; i++) children.push(tiles[i]);
  return ui.row({ key: key, w: "full", gap: 10, align: "start" }, children);
}

function metricGrid(entries) {
  const rows = [];
  for (let i = 0; i < entries.length; i += 2) {
    const pair = [entries[i]];
    if (entries[i + 1]) pair.push(entries[i + 1]);
    rows.push(metricRow("row-" + i, pair.map(function (e) {
      return metricTile(e.key, e.label, e.value, e.help);
    })));
  }
  return ui.col({ key: "metrics", w: "full", gap: 10 }, rows);
}

function tokenEntries(s) {
  return [
    {
      key: "input",
      label: "Input",
      value: fmtInt(s.totalInput),
      help: fmtInt(s.freshInput) + " fresh + " + fmtInt(s.cacheRead) + " cache read + " + fmtInt(s.cacheWrite) + " cache write",
    },
    { key: "output", label: "Output", value: fmtInt(s.output) },
    { key: "reasoning", label: "Reasoning", value: fmtInt(s.reasoning) },
    { key: "cacheRead", label: "Cache read", value: fmtInt(s.cacheRead) },
    { key: "cacheWrite", label: "Cache write", value: fmtInt(s.cacheWrite) },
    {
      key: "cacheHit",
      label: "Cache hit",
      value: fmtPct(s.cacheHit),
      help: "Cache read / total input",
    },
  ];
}

function placeholderCard(key, title, error) {
  return card(key, title, null, [
    ui.text(error ? "Could not load: " + String(error) : "Loading\u2026", {
      size: 12,
      color: error ? "status-danger" : "text-weak",
      wrap: true,
    }),
  ]);
}

function buildContextCard(ctxState) {
  if (!ctxState.data) {
    return placeholderCard("context", "Context", ctxState.error);
  }
  const c = ctxState.data;
  const win = c.window !== null && typeof c.window === "object" ? c.window : {};
  const estimated = num(c.estimatedTotal) || num(win.measured);
  const measured = num(win.measured) || estimated;
  const limit = num(win.limit) || 0;
  const trigger = num(win.compactionTrigger) || 0;
  const pct = limit > 0 ? Math.max(0, Math.min(100, (estimated / limit) * 100)) : 0;
  const tone = pct >= 95 ? "danger" : pct >= 80 ? "warning" : "accent";

  const nodes = [];

  nodes.push(ui.row({ key: "used-row", w: "full", align: "center", justify: "between", gap: 8 }, [
    ui.text(fmtInt(estimated) + " / " + fmtInt(limit), {
      size: 14,
      weight: "semibold",
      color: "text-strong",
      mono: true,
      tabular: true,
      noWrap: true,
    }),
    ui.text(fmtPct(pct), {
      size: 12,
      weight: "semibold",
      color: "text-weak",
      mono: true,
      tabular: true,
      noWrap: true,
    }),
  ]));

  nodes.push(ui.progressBar({
    key: "context-bar",
    w: "full",
    value: estimated,
    max: limit > 0 ? limit : 100,
    tone: tone,
    height: 8,
    label: "Context usage",
  }));

  const windowLeft = fmtInt(measured) + " measured";
  const windowRight = trigger > 0 ? "auto-compact at " + fmtCompact(trigger) : "";
  if (windowRight) {
    nodes.push(ui.row({ key: "window-meta", w: "full", justify: "between", gap: 8 }, [
      ui.text(windowLeft, { size: 11, color: "text-weaker", noWrap: true }),
      ui.text(windowRight, { size: 11, color: "text-weaker", noWrap: true }),
    ]));
  } else {
    nodes.push(ui.text(windowLeft, { size: 11, color: "text-weaker", noWrap: true }));
  }

  const cache = c.cache !== null && typeof c.cache === "object" ? c.cache : {};
  const sessionCache = summarizeTokens({
    input: cache.session && cache.session.input,
    cache: {
      read: cache.session && cache.session.cacheRead,
      write: cache.session && cache.session.cacheWrite,
    },
  });
  const lastCache = summarizeTokens({
    input: cache.last && cache.last.input,
    cache: {
      read: cache.last && cache.last.cacheRead,
      write: cache.last && cache.last.cacheWrite,
    },
  });
  const misses = num(cache.misses);
  const cacheHelp = "Cache hit = cache read / total input. Misses: " + fmtInt(misses) + ".";
  nodes.push(ui.row({ key: "cache-row", w: "full", align: "center", justify: "between", gap: 8, help: cacheHelp }, [
    ui.text("Cache hit", { size: 11, color: "text-weak", noWrap: true }),
    ui.text("Session " + fmtPct(sessionCache.cacheHit) + " \u00b7 Last " + fmtPct(lastCache.cacheHit), {
      size: 11,
      color: "text-strong",
      mono: true,
      tabular: true,
      noWrap: true,
    }),
  ]));

  const rawBuckets = Array.isArray(c.buckets) ? c.buckets.slice() : [];
  rawBuckets.sort(function (a, b) { return num(b && b.tokens) - num(a && a.tokens); });
  let bucketTotal = 0;
  for (let i = 0; i < rawBuckets.length; i++) bucketTotal += num(rawBuckets[i] && rawBuckets[i].tokens);
  const maxBucket = bucketTotal > 0 ? bucketTotal : estimated;
  if (rawBuckets.length > 0) {
    nodes.push(ui.text("Context sources", { key: "sources-title", size: 11, weight: "semibold", color: "text-weak", noWrap: true }));
    const shown = rawBuckets.slice(0, 7);
    for (let i = 0; i < shown.length; i++) {
      const bucket = shown[i];
      const tokens = num(bucket && bucket.tokens);
      const label = prettyBucketLabel(bucket);
      nodes.push(ui.row({ key: "source-" + String(bucket && bucket.id !== undefined ? bucket.id : i), w: "full", align: "center", gap: 8 }, [
        ui.text(label, {
          size: 11,
          color: "text-weak",
          w: CONTEXT_LABEL_WIDTH,
          noWrap: true,
          truncate: true,
          help: label,
        }),
        ui.progressBar({
          value: tokens,
          max: maxBucket > 0 ? maxBucket : 1,
          height: 4,
          tone: "accent",
          grow: 1,
          label: label + " tokens",
        }),
        ui.text(fmtCompact(tokens), {
          size: 11,
          color: "text-weak",
          w: 44,
          textAlign: "end",
          mono: true,
          tabular: true,
          noWrap: true,
        }),
      ]));
    }
    if (rawBuckets.length > shown.length) {
      const rest = rawBuckets.slice(shown.length);
      let restTokens = 0;
      for (let i = 0; i < rest.length; i++) restTokens += num(rest[i] && rest[i].tokens);
      nodes.push(ui.row({ key: "source-rest", w: "full", align: "center", gap: 8 }, [
        ui.text("Other (" + rest.length + ")", { size: 11, color: "text-weaker", w: CONTEXT_LABEL_WIDTH, noWrap: true, truncate: true }),
        ui.progressBar({
          value: restTokens,
          max: maxBucket > 0 ? maxBucket : 1,
          height: 4,
          tone: "accent",
          grow: 1,
          label: "Other sources",
        }),
        ui.text(fmtCompact(restTokens), {
          size: 11,
          color: "text-weaker",
          w: 44,
          textAlign: "end",
          mono: true,
          tabular: true,
          noWrap: true,
        }),
      ]));
    }
  }

  return card("context", "Context", fmtPct(pct), nodes);
}

function buildSessionCard(state) {
  if (!state.data) return placeholderCard("session", "Session Totals", state.error);
  const s = state.data;
  const summary = summarizeTokens(s.tokens);
  const nodes = [];
  const label = modelLabel(s);
  if (label) {
    nodes.push(ui.text(label, {
      key: "model",
      size: 11,
      color: "text-weak",
      mono: true,
      noWrap: true,
      truncate: true,
      help: label,
    }));
  }
  nodes.push(metricGrid(tokenEntries(summary)));
  return card("session", "Session Totals", fmtCost(s.cost), nodes);
}

function buildLastMessageCard(session) {
  const usage = session && session.usage ? session.usage : null;
  if (!usage) {
    return card("last", "Last Assistant Message", null, [
      ui.text("No assistant tokens yet.", { size: 12, color: "text-weak", wrap: true }),
    ]);
  }
  const summary = summarizeTokens(usage);
  const label = modelLabel(session);
  return card("last", "Last Assistant Message", null, [
    ui.text(label, {
      key: "model",
      size: 11,
      color: "text-weak",
      mono: true,
      noWrap: true,
      truncate: true,
      help: label,
    }),
    metricGrid(tokenEntries(summary)),
  ]);
}

function stepTimeFields(message) {
  const m = message || {};
  const t = m.time !== null && typeof m.time === "object" ? m.time : {};
  function at(field) {
    return t[field] !== undefined && t[field] !== null ? num(t[field]) : null;
  }
  return {
    created: at("created"),
    firstToken: at("firstToken"),
    streamed: at("streamed"),
    completed: at("completed"),
  };
}

function isTerminalAssistant(message) {
  if (!message || message.type !== "assistant") return false;
  const finish = message.finish;
  const ended = typeof finish === "string" && finish !== "" && finish !== "tool-calls" && finish !== "unknown";
  return Boolean(message.retry) || Boolean(message.error) || ended;
}

function hasHiddenReasoning(message, reasoning) {
  if (num(reasoning) <= 0 || !Array.isArray(message.content)) return false;
  let visible = 0;
  for (let i = 0; i < message.content.length; i++) {
    const part = message.content[i];
    if (part && part.type === "reasoning" && typeof part.text === "string") visible += part.text.length;
  }
  return visible < num(reasoning);
}

function measureAssistant(message) {
  const t = stepTimeFields(message);
  const result = {
    message: message,
    id: message && message.id ? String(message.id) : "",
    failed: Boolean(message && (message.error || message.finish === "error")),
    timed: false,
    tools: 0,
    ttftMs: 0,
    modelMs: 0,
    toolMs: 0,
    decodeMs: 0,
    tokens: 0,
    tps: null,
  };
  const content = message && Array.isArray(message.content) ? message.content : [];
  for (let i = 0; i < content.length; i++) {
    if (content[i] && content[i].type === "tool") result.tools += 1;
  }
  if (result.failed || t.created === null || t.firstToken === null || t.streamed === null || t.completed === null) {
    return result;
  }
  const tokens = message.tokens !== null && typeof message.tokens === "object" ? message.tokens : {};
  const reasoning = num(tokens.reasoning);
  const generated = num(tokens.output) + reasoning;
  const decode = Math.max(0, t.streamed - t.firstToken);
  const full = Math.max(0, t.streamed - t.created);
  const implausible = generated > (decode / 1000) * TIMING_MAX_TOKENS_PER_SECOND;
  const effectiveDecode = implausible || hasHiddenReasoning(message, reasoning) ? full : decode;
  result.timed = true;
  result.ttftMs = Math.max(0, t.firstToken - t.created);
  result.modelMs = full;
  result.toolMs = Math.max(0, t.completed - t.streamed);
  result.decodeMs = effectiveDecode;
  result.tokens = generated;
  result.tps = generated > 0 && effectiveDecode > 0 ? generated / (effectiveDecode / 1000) : null;
  return result;
}

// Picks the latest closed turn from a newest-first message page, following
// OpenCode's own TUI turn rules: in V2 sessions the turn starts at the first
// user/synthetic input after the previous idle marker; legacy sessions without
// idle markers use the nearest input before the terminal assistant message.
function selectTurn(messages) {
  const len = messages.length;
  let terminal = -1;
  let legacy = true;
  let nearestInput = -1;
  let furthestInput = -1;
  for (let i = 0; i < len; i++) {
    const m = messages[i];
    if (!m || typeof m !== "object") continue;
    if (m.type === "idle") {
      legacy = false;
      if (terminal >= 0) break;
    } else if (terminal < 0) {
      if (isTerminalAssistant(m)) terminal = i;
    } else if (m.type === "user" || m.type === "synthetic") {
      if (nearestInput < 0) nearestInput = i;
      furthestInput = i;
    }
  }
  if (terminal < 0) return null;
  const input = legacy ? nearestInput : furthestInput;
  const last = input >= 0 ? input - 1 : len - 1;
  const steps = [];
  for (let i = terminal; i <= last; i++) {
    const m = messages[i];
    if (m && m.type === "assistant") steps.push(m);
  }
  const terminalTime = stepTimeFields(messages[terminal]);
  let startMsg = input >= 0 ? messages[input] : null;
  if (!startMsg && steps.length > 0) startMsg = steps[steps.length - 1];
  const startTime = startMsg ? stepTimeFields(startMsg).created : null;
  let wallMs = null;
  if (startTime !== null && terminalTime.completed !== null) wallMs = Math.max(0, terminalTime.completed - startTime);
  return { steps: steps, wallMs: wallMs, truncated: input < 0 };
}

function analyzeTurn(messages) {
  if (!Array.isArray(messages)) return null;
  const turn = selectTurn(messages);
  if (!turn) return null;
  const total = turn.steps.length;
  const timed = [];
  let failed = 0;
  let untimed = 0;
  for (let i = 0; i < turn.steps.length; i++) {
    const step = measureAssistant(turn.steps[i]);
    step.number = total - i;
    if (step.failed) {
      failed += 1;
    } else if (!step.timed) {
      untimed += 1;
    } else {
      timed.push(step);
    }
  }
  timed.reverse();

  let modelMs = 0;
  let toolMs = 0;
  let tokens = 0;
  let decodeMs = 0;
  const ttfts = [];
  for (let i = 0; i < timed.length; i++) {
    modelMs += timed[i].modelMs;
    toolMs += timed[i].toolMs;
    tokens += timed[i].tokens;
    decodeMs += timed[i].decodeMs;
    ttfts.push(timed[i].ttftMs);
  }
  ttfts.sort(function (a, b) { return a - b; });
  let medianTtft = null;
  if (ttfts.length > 0) {
    const mid = Math.floor(ttfts.length / 2);
    medianTtft = ttfts.length % 2 === 1 ? ttfts[mid] : (ttfts[mid - 1] + ttfts[mid]) / 2;
  }
  const wallMs = turn.wallMs;
  const accounted = wallMs !== null ? wallMs : modelMs + toolMs;
  const shareBase = Math.max(accounted, modelMs + toolMs);
  const otherMs = wallMs !== null ? Math.max(0, wallMs - modelMs - toolMs) : null;
  return {
    total: total,
    timed: timed,
    recent: timed.slice(-TIMING_RECENT_STEPS).reverse(),
    failed: failed,
    untimed: untimed,
    wallMs: wallMs,
    modelMs: modelMs,
    toolMs: toolMs,
    otherMs: otherMs,
    shareBase: shareBase,
    medianTtft: medianTtft,
    firstTtft: timed.length > 0 ? timed[0].ttftMs : null,
    tokens: tokens,
    decodeMs: decodeMs,
    tps: tokens > 0 && decodeMs > 0 ? tokens / (decodeMs / 1000) : null,
    truncated: turn.truncated,
  };
}

function stepLabel(step) {
  let label = "Step " + fmtInt(step.number);
  if (step.tools > 0) label += " \u00b7 " + fmtInt(step.tools) + (step.tools === 1 ? " tool" : " tools");
  return label;
}

function buildTimingCard(state, session) {
  const busy = Boolean(session && session.busy);
  if (!Array.isArray(state.data)) {
    if (state.error) return placeholderCard("timing", "Turn Timing", state.error);
    if (state.data !== null && state.data !== undefined) {
      return card("timing", "Turn Timing", null, [
        ui.text("No timing data yet.", { key: "timing-empty", size: 12, color: "text-weak", wrap: true }),
      ]);
    }
    return placeholderCard("timing", "Turn Timing", null);
  }
  const a = analyzeTurn(state.data);
  if (!a) {
    return card("timing", "Turn Timing", busy ? "running" : null, [
      ui.text(busy ? "Waiting for the first completed step." : "No timing data yet.", {
        key: "timing-empty",
        size: 12,
        color: "text-weak",
        wrap: true,
      }),
    ]);
  }
  if (a.timed.length === 0) {
    const emptyNodes = [
      ui.text(a.failed > 0 ? "No completed steps yet." : "No timing data yet.", {
        key: "timing-empty",
        size: 12,
        color: "text-weak",
        wrap: true,
      }),
    ];
    if (a.failed > 0) {
      emptyNodes.push(ui.text(fmtInt(a.failed) + " failed excluded", { key: "timing-failed", size: 11, color: "text-weaker", noWrap: true }));
    }
    return card("timing", "Turn Timing", null, emptyNodes);
  }

  const nodes = [];
  const stepWord = a.total === 1 ? " step" : " steps";
  const scope = a.truncated
    ? "Latest " + fmtInt(a.total) + stepWord + " \u00b7 page truncated"
    : "Last turn \u00b7 " + fmtInt(a.total) + stepWord;
  const scopeRow = [
    ui.text(scope, { key: "scope-text", size: 11, color: "text-weak", grow: 1, minW: 0, noWrap: true, truncate: true }),
  ];
  if (a.failed > 0) {
    scopeRow.push(ui.text(fmtInt(a.failed) + " failed excluded", { key: "scope-failed", size: 11, color: "text-weaker", noWrap: true }));
  }
  nodes.push(ui.row({ key: "timing-scope", w: "full", align: "center", gap: 8, justify: "between" }, scopeRow));

  nodes.push(metricGrid([
    {
      key: "turn",
      label: "Turn time",
      value: a.wallMs !== null ? fmtDuration(a.wallMs) : "\u2013",
      help: "From the turn's prompt to the last step completing",
    },
    {
      key: "ttft",
      label: "TTFT",
      value: a.medianTtft !== null ? fmtDuration(a.medianTtft) : "\u2013",
      help: "First-token latency, median across timed steps" + (a.firstTtft !== null ? ". First step: " + fmtDuration(a.firstTtft) : ""),
    },
    {
      key: "rate",
      label: "Throughput",
      value: fmtRate(a.tps),
      help: "Output + reasoning tokens per second of decode time after the first token",
    },
    {
      key: "tool-share",
      label: "Tool share",
      value: fmtShare(a.toolMs, a.shareBase),
      help: "Share of turn time spent after the model stream ends",
    },
  ]));

  const showOther = a.otherMs !== null && a.otherMs >= 100;
  const caption = "Model " + fmtDuration(a.modelMs) + " \u00b7 Tool " + fmtDuration(a.toolMs) + (showOther ? " \u00b7 Other " + fmtDuration(a.otherMs) : "");
  const captionHelp =
    "Model " + fmtShare(a.modelMs, a.shareBase) + " \u00b7 Tool " + fmtShare(a.toolMs, a.shareBase) + (showOther ? " \u00b7 Other " + fmtShare(a.otherMs, a.shareBase) : "") +
    " of turn time. Model = step start to end of stream (includes TTFT); Tool = stream end to step complete (tool execution and waiting); Other = queueing, gaps, and failed steps.";
  nodes.push(ui.col({ key: "timing-split", w: "full", gap: 4, help: captionHelp }, [
    ui.progressBar({
      key: "timing-bar",
      w: "full",
      value: a.toolMs,
      max: a.shareBase > 0 ? a.shareBase : 1,
      tone: "accent",
      height: 6,
      label: "Tool share of turn time",
    }),
    ui.text(caption, {
      key: "timing-legend",
      size: 11,
      color: "text-weak",
      mono: true,
      tabular: true,
      noWrap: true,
      truncate: true,
    }),
  ]));

  if (busy) {
    nodes.push(ui.text("Turn in progress \u2014 the next turn updates when it finishes (or press Refresh).", {
      key: "timing-busy",
      size: 11,
      color: "text-weaker",
      wrap: true,
    }));
  }

  if (a.recent.length > 0) {
    nodes.push(ui.text("Recent steps", { key: "steps-title", size: 11, weight: "semibold", color: "text-weak", noWrap: true }));
    for (let i = 0; i < a.recent.length; i++) {
      const step = a.recent[i];
      nodes.push(ui.col({ key: "step-" + (step.id || String(step.number)), w: "full", gap: 2 }, [
        ui.row({ w: "full", align: "center", gap: 8, justify: "between" }, [
          ui.text(stepLabel(step), {
            size: 11,
            color: "text-base",
            grow: 1,
            minW: 0,
            noWrap: true,
            truncate: true,
          }),
          ui.text(fmtRate(step.tps), {
            size: 11,
            color: "text-weak",
            mono: true,
            tabular: true,
            noWrap: true,
          }),
        ]),
        ui.text("TTFT " + fmtDuration(step.ttftMs) + " \u00b7 model " + fmtDuration(step.modelMs) + " \u00b7 tool " + fmtDuration(step.toolMs), {
          size: 10,
          color: "text-weaker",
          mono: true,
          tabular: true,
          noWrap: true,
          truncate: true,
        }),
      ]));
    }
  }

  return card("timing", "Turn Timing", a.wallMs !== null ? fmtDuration(a.wallMs) : null, nodes);
}

function buildOverallCard(state) {
  if (!state.data) return placeholderCard("overall", "All Sessions", state.error);
  const st = state.data;
  const tokens = st.tokens !== null && typeof st.tokens === "object" ? st.tokens : {};
  const summary = summarizeTokens(tokens);
  const nodes = [];

  nodes.push(metricRow("kpi-1", [
    metricTile("sessions", "Sessions", fmtInt(st.sessions), "Sessions and subagents: " + fmtInt(st.sessions) + " / " + fmtInt(st.subagents)),
    metricTile("prompts", "Prompts", fmtInt(st.prompts)),
    metricTile("steps", "Steps", fmtInt(st.steps)),
  ]));
  nodes.push(metricRow("kpi-2", [
    metricTile("active", "Active days", fmtInt(st.activeDays)),
    metricTile("streak", "Streak", fmtInt(st.streak) + "d"),
    metricTile("cache-hit", "Cache hit", fmtPct(summary.cacheHit), "Cache read / total input across all sessions"),
  ]));

  nodes.push(ui.col({ key: "totals", w: "full", gap: 2 }, [
    ui.text("All-time tokens", { size: 11, color: "text-weak", noWrap: true }),
    ui.text(fmtCompact(summary.totalInput) + " input \u00b7 " + fmtCompact(summary.output) + " output \u00b7 " + fmtCompact(summary.reasoning) + " reasoning", {
      size: 12,
      color: "text-strong",
      mono: true,
      tabular: true,
      wrap: true,
      help: fmtInt(summary.totalInput) + " input, " + fmtInt(summary.output) + " output, " + fmtInt(summary.reasoning) + " reasoning",
    }),
    ui.text(fmtCompact(summary.cacheRead) + " cache read \u00b7 " + fmtCompact(summary.cacheWrite) + " cache write", {
      size: 11,
      color: "text-weak",
      mono: true,
      tabular: true,
      wrap: true,
    }),
  ]));

  const activity = Array.isArray(st.activity) ? st.activity : [];
  if (activity.length > 0) {
    const recent = activity.slice(-14);
    nodes.push(ui.col({ key: "activity", w: "full", gap: 4 }, [
      ui.row({ w: "full", justify: "between", align: "center" }, [
        ui.text("Daily steps", { size: 11, weight: "semibold", color: "text-weak", noWrap: true }),
        ui.text(String(activity.length) + " active days", { size: 11, color: "text-weaker", noWrap: true }),
      ]),
      ui.chart({
        kind: "bar",
        w: "full",
        height: 84,
        labels: recent.map(function (d) { return String(d && d.date ? d.date : "").slice(5); }),
        series: [{
          name: "Steps",
          values: recent.map(function (d) { return num(d && d.steps); }),
        }],
      }),
    ]));
  }

  const toolTotals = st.tools && st.tools.totals ? st.tools.totals : null;
  if (toolTotals) {
    nodes.push(ui.text(
      "Tools: " + fmtInt(toolTotals.succeeded) + " ok \u00b7 " + fmtInt(toolTotals.failed) + " failed" + (num(toolTotals.unfinished) > 0 ? " \u00b7 " + fmtInt(toolTotals.unfinished) + " running" : ""),
      { key: "tools", size: 11, color: "text-weaker", wrap: true }
    ));
  }

  return card("overall", "All Sessions", fmtCost(st.cost) + " total", nodes);
}

function buildModelsCard(models) {
  if (!Array.isArray(models) || models.length === 0) {
    return card("models", "Models", null, [
      ui.text("No model usage yet.", { size: 12, color: "text-weak", wrap: true }),
    ]);
  }
  const sorted = models.slice().sort(function (a, b) {
    return totalTokens(b && b.tokens) - totalTokens(a && a.tokens);
  });
  let maxTokens = 1;
  for (let i = 0; i < sorted.length; i++) {
    const t = totalTokens(sorted[i] && sorted[i].tokens);
    if (t > maxTokens) maxTokens = t;
  }
  const limit = 6;
  const shown = sorted.slice(0, limit);
  const rest = sorted.slice(limit);
  const rows = [];
  for (let i = 0; i < shown.length; i++) {
    const m = shown[i] || {};
    const t = totalTokens(m.tokens);
    const label = modelLabel(m);
    rows.push(ui.col({ key: "model-" + i, w: "full", gap: 3 }, [
      ui.row({ w: "full", align: "center", gap: 8, justify: "between" }, [
        ui.text(label, {
          size: 12,
          color: "text-base",
          grow: 1,
          minW: 0,
          noWrap: true,
          truncate: true,
          help: label,
        }),
        ui.text(fmtCompact(t) + " tok", {
          size: 11,
          color: "text-weak",
          mono: true,
          tabular: true,
          noWrap: true,
        }),
      ]),
      ui.row({ w: "full", align: "center", gap: 8 }, [
        ui.progressBar({
          value: t,
          max: maxTokens,
          height: 3,
          tone: "accent",
          grow: 1,
          label: "Token share",
        }),
        ui.text(fmtInt(m.steps) + " steps", {
          size: 10,
          color: "text-weaker",
          w: 58,
          textAlign: "end",
          tabular: true,
          noWrap: true,
        }),
      ]),
    ]));
  }
  if (rest.length > 0) {
    let restTokens = 0;
    let restSteps = 0;
    for (let i = 0; i < rest.length; i++) {
      restTokens += totalTokens(rest[i] && rest[i].tokens);
      restSteps += num(rest[i] && rest[i].steps);
    }
    rows.push(ui.row({ key: "model-rest", w: "full", align: "center", gap: 8, justify: "between" }, [
      ui.text("Other (" + rest.length + " models)", { size: 11, color: "text-weaker", grow: 1, minW: 0, noWrap: true, truncate: true }),
      ui.text(fmtCompact(restTokens) + " tok \u00b7 " + fmtInt(restSteps) + " steps", {
        size: 11,
        color: "text-weaker",
        mono: true,
        tabular: true,
        noWrap: true,
      }),
    ]));
  }
  return card("models", "Models", fmtInt(sorted.length), rows);
}

function buildToolTimingCard(state) {
  if (!state.data) return placeholderCard("tool-timing", "Tool Timing", state.error);
  const st = state.data;
  const tools = st.tools !== null && typeof st.tools === "object" ? st.tools : {};
  const usage = Array.isArray(tools.usage) ? tools.usage : null;
  if (!usage) {
    const totals = tools.totals !== null && typeof tools.totals === "object" ? tools.totals : null;
    const hasCalls = totals !== null && num(totals.calls) > 0;
    return card("tool-timing", "Tool Timing", null, [
      ui.text(hasCalls ? "No tool timing data." : "No tool calls yet.", {
        key: "tool-timing-empty",
        size: 12,
        color: "text-weak",
        wrap: true,
      }),
    ]);
  }
  const list = [];
  for (let i = 0; i < usage.length; i++) {
    const t = usage[i];
    if (!t || typeof t !== "object") continue;
    let p50 = null;
    if (t.durationP50 !== undefined && t.durationP50 !== null && Number.isFinite(Number(t.durationP50))) {
      p50 = Math.max(0, Number(t.durationP50));
    }
    list.push({
      name: t.name ? String(t.name) : "unknown",
      calls: num(t.calls),
      succeeded: num(t.succeeded),
      failed: num(t.failed),
      unfinished: num(t.unfinished),
      p50: p50,
    });
  }
  if (list.length === 0) {
    return card("tool-timing", "Tool Timing", null, [
      ui.text("No tool calls yet.", { key: "tool-timing-empty", size: 12, color: "text-weak", wrap: true }),
    ]);
  }
  list.sort(function (a, b) {
    if (b.calls !== a.calls) return b.calls - a.calls;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
  let maxP50 = 1;
  for (let i = 0; i < list.length; i++) {
    if (list[i].p50 !== null && list[i].p50 > maxP50) maxP50 = list[i].p50;
  }

  const limit = 6;
  const shown = list.slice(0, limit);
  const rest = list.slice(limit);
  const rows = [];
  for (let i = 0; i < shown.length; i++) {
    const t = shown[i];
    const p50 = t.p50;
    let meta = fmtInt(t.calls) + (t.calls === 1 ? " call" : " calls");
    if (t.failed > 0) meta += " \u00b7 " + fmtInt(t.failed) + " failed";
    else if (t.unfinished > 0) meta += " \u00b7 " + fmtInt(t.unfinished) + " running";
    const detail =
      fmtInt(t.calls) + " calls: " + fmtInt(t.succeeded) + " ok, " + fmtInt(t.failed) + " failed, " + fmtInt(t.unfinished) + " running. " +
      (p50 !== null ? "Median " + fmtDuration(p50) + " (" + String(Math.round(p50 * 10) / 10) + " ms)." : "No completed calls yet.");
    rows.push(ui.col({ key: "tool-" + i, w: "full", gap: 3, help: detail }, [
      ui.row({ w: "full", align: "center", gap: 8, justify: "between" }, [
        ui.text(t.name, {
          size: 12,
          color: "text-base",
          mono: true,
          grow: 1,
          minW: 0,
          noWrap: true,
          truncate: true,
          help: t.name,
        }),
        ui.text(p50 !== null ? fmtDuration(p50) : "\u2013", {
          size: 12,
          weight: "semibold",
          color: "text-strong",
          mono: true,
          tabular: true,
          noWrap: true,
        }),
      ]),
      ui.row({ w: "full", align: "center", gap: 8 }, [
        ui.progressBar({
          value: p50 !== null ? p50 : 0,
          max: maxP50,
          height: 3,
          tone: "accent",
          grow: 1,
          label: t.name + " median duration",
        }),
        ui.text(meta, {
          size: 10,
          color: "text-weaker",
          tabular: true,
          noWrap: true,
        }),
      ]),
    ]));
  }
  if (rest.length > 0) {
    let restCalls = 0;
    let restFailed = 0;
    let restRunning = 0;
    for (let i = 0; i < rest.length; i++) {
      restCalls += rest[i].calls;
      restFailed += rest[i].failed;
      restRunning += rest[i].unfinished;
    }
    let restMeta = fmtInt(restCalls) + (restCalls === 1 ? " call" : " calls");
    if (restFailed > 0) restMeta += " \u00b7 " + fmtInt(restFailed) + " failed";
    else if (restRunning > 0) restMeta += " \u00b7 " + fmtInt(restRunning) + " running";
    rows.push(ui.row({ key: "tool-rest", w: "full", align: "center", gap: 8, justify: "between" }, [
      ui.text("Other (" + fmtInt(rest.length) + (rest.length === 1 ? " tool)" : " tools)"), {
        size: 11,
        color: "text-weaker",
        grow: 1,
        minW: 0,
        noWrap: true,
        truncate: true,
      }),
      ui.text(restMeta, { size: 11, color: "text-weaker", tabular: true, noWrap: true }),
    ]));
  }
  rows.push(ui.text("Median time per call, all sessions. Interactive tools like question include wait time.", {
    key: "tool-timing-note",
    size: 11,
    color: "text-weaker",
    wrap: true,
  }));
  return card("tool-timing", "Tool Timing", fmtInt(list.length), rows);
}

function readResource(res) {
  if (!res) return { data: null, error: null };
  if (res.json !== undefined && res.json !== null) {
    return { data: unwrap(res.json), error: null };
  }
  if (res.error) return { data: null, error: res.error };
  return { data: null, error: null };
}

module.exports = plugin.defineWindow(function (ctx) {
  const Sessions = ctx.GetService("Sessions");
  const Server = ctx.GetService("Server");
  const Layout = ctx.GetService("Layout");
  const changed = ctx.CreateSignal();
  let refreshTick = 0;

  Sessions.Changed.Connect(function () {
    changed.Fire();
  });
  if (Sessions.RoutedChanged) {
    Sessions.RoutedChanged.Connect(function () {
      changed.Fire();
    });
  }

  ctx.AddPanel({
    id: PANEL_ID,
    title: "Usage",
    description: "Session context, tokens, timing, cache, and all-time activity",
    icon: "status",
    order: 30,
    launcher: false,
    width: 400,
    mobile: { title: "Usage", order: 45, kind: "menu", icon: "status" },
    render: function (view, props) {
      const sid = props.sessionId;
      const session = Sessions.Get(sid) || null;
      const sessionVersion = session ? String(session.version || 0) : "0";
      const messagesVersion = session ? String(session.messagesVersion || 0) : "0";
      const baseVersion = sessionVersion + ":" + messagesVersion + ":" + String(refreshTick);

      const encoded = Server.EncodeUri(sid);
      const sessionRes = Server.Resource("/api/session/" + encoded, baseVersion);
      const contextRes = Server.Resource("/api/experimental/session/" + encoded + "/context/usage?topItems=1", baseVersion);
      const statsRes = Server.Resource("/api/experimental/session/stats?tools=detail", baseVersion);

      // Turn timing reads the message page, which carries full message content,
      // so refresh it once per turn completion (or on Refresh) rather than on
      // every messagesVersion bump during streaming or between steps.
      const timingVersion = [
        String(sid),
        session && session.busy ? "busy" : "idle",
        String(session && session.usageMessageId ? session.usageMessageId : ""),
        String(session && session.usageCreated !== undefined && session.usageCreated !== null ? session.usageCreated : ""),
        String(refreshTick),
      ].join(":");
      const timingRes = Server.Resource(
        "/api/session/" + encoded + "/message?order=desc&limit=" + String(TIMING_PAGE_LIMIT),
        timingVersion
      );

      const sessionState = readResource(sessionRes);
      const contextState = readResource(contextRes);
      const statsState = readResource(statsRes);
      const timingState = readResource(timingRes);

      const memoVersion = [
        String(sid),
        String(props.active),
        String(refreshTick),
        sessionVersion,
        messagesVersion,
        String(session && session.usage ? JSON.stringify(session.usage) : ""),
        String(session && session.usageMessageId ? session.usageMessageId : ""),
        String(session && session.usageCreated !== undefined && session.usageCreated !== null ? session.usageCreated : ""),
        String(session && session.busy ? "busy" : "idle"),
        String(sessionRes && sessionRes.generation !== undefined ? sessionRes.generation : -1),
        String(contextRes && contextRes.generation !== undefined ? contextRes.generation : -1),
        String(statsRes && statsRes.generation !== undefined ? statsRes.generation : -1),
        String(timingRes && timingRes.generation !== undefined ? timingRes.generation : -1),
      ].join("|");

      return view.Memo("session-usage-panel", memoVersion, function () {
        if (!session) {
          return ui.col({ w: "full", h: "full", pad: 16, gap: 10, fill: "bg-base" }, [
            ui.text("Usage", { size: 15, weight: "semibold", color: "text-strong" }),
            ui.text("No session selected.", { size: 12, color: "text-weak" }),
          ]);
        }

        const statsModels = statsState.data && Array.isArray(statsState.data.models) ? statsState.data.models : [];

        const header = ui.row({ key: "header", w: "full", align: "center", gap: 8, px: 14, pt: 12, pb: 8 }, [
          ui.col({ key: "heading", grow: 1, minW: 0, gap: 1 }, [
            ui.text("Session Usage", { size: 15, weight: "semibold", color: "text-strong", noWrap: true, truncate: true }),
            ui.text("Context, tokens, timing & cache", { size: 11, color: "text-weak", noWrap: true, truncate: true }),
          ]),
          ui.button({
            key: "refresh",
            text: "Refresh",
            size: "small",
            variant: "ghost",
            onPress: function () {
              refreshTick += 1;
              changed.Fire();
            },
          }),
        ]);

        const content = ui.col({ key: "content", w: "full", grow: 1, minH: 0, scrollY: true, pad: 14, pt: 4, pb: 16, gap: 12 }, [
          buildContextCard(contextState),
          buildSessionCard(sessionState),
          buildLastMessageCard(session),
          buildTimingCard(timingState, session),
          buildOverallCard(statsState),
          buildModelsCard(statsModels),
          buildToolTimingCard(statsState),
        ]);

        return ui.col({ w: "full", h: "full", fill: "bg-base" }, [header, content]);
      });
    },
  });

  ctx.AddMenuItem({
    menu: "session.panel",
    id: "usage",
    title: "Usage",
    icon: "status",
    keybind: "session-usage.toggle",
    order: 25,
    when: function (sid) {
      return Boolean(sid) && Sessions.Get(sid) != null;
    },
    run: function (sid) {
      Layout.OpenPanel(PANEL_ID, sid ? { sessionId: sid } : undefined);
    },
  });

  ctx.AddCommand({
    id: "toggle",
    title: "Usage: Toggle session usage panel",
    description: "Open the token, timing, cache, and context dashboard for the current session",
    keywords: "usage tokens context cache cost stats dashboard timing latency ttft throughput tools",
    group: "Usage",
    bind: "mod+alt+u",
    requiresSession: true,
    run: function () {
      Layout.TogglePanel(PANEL_ID);
    },
  });
});
