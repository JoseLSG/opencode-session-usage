const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");

const PANEL_ID = "main";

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
          w: 92,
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
        ui.text("Other (" + rest.length + ")", { size: 11, color: "text-weaker", w: 92, noWrap: true, truncate: true }),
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
    description: "Session context, tokens, cache, and all-time activity",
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
      const statsRes = Server.Resource("/api/experimental/session/stats", baseVersion);

      const sessionState = readResource(sessionRes);
      const contextState = readResource(contextRes);
      const statsState = readResource(statsRes);

      const memoVersion = [
        String(sid),
        String(props.active),
        String(refreshTick),
        sessionVersion,
        messagesVersion,
        String(session && session.usage ? JSON.stringify(session.usage) : ""),
        String(session && session.usageMessageId ? session.usageMessageId : ""),
        String(sessionRes && sessionRes.generation !== undefined ? sessionRes.generation : -1),
        String(contextRes && contextRes.generation !== undefined ? contextRes.generation : -1),
        String(statsRes && statsRes.generation !== undefined ? statsRes.generation : -1),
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
            ui.text("Context, tokens & cache", { size: 11, color: "text-weak", noWrap: true, truncate: true }),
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
          buildOverallCard(statsState),
          buildModelsCard(statsModels),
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
    description: "Open the token, cache, and context dashboard for the current session",
    keywords: "usage tokens context cache cost stats dashboard",
    group: "Usage",
    bind: "mod+alt+u",
    requiresSession: true,
    run: function () {
      Layout.TogglePanel(PANEL_ID);
    },
  });
});
