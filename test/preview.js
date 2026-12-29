// Synthetic fixture preview (dev artifact, not the README image): renders
// init.js's real ui.* node tree with the sanitized test fixtures, lays the
// cards out as two balanced 400px columns, and reports the composite height
// so a script can screenshot it headlessly.
(function () {
  var meta = document.getElementById("meta");
  var comp = document.getElementById("composite");

  function fail(err) {
    var box = document.createElement("pre");
    box.id = "error";
    box.textContent = String(err && err.stack ? err.stack : err);
    document.body.appendChild(box);
    meta.setAttribute("data-height", "300");
    meta.setAttribute("data-width", "856");
  }

  try {
    var sid = "ses_test0000000000000000000";
    var fixtures = window.__fixtures || {};
    var mockSession = {
      id: sid,
      serverId: "local",
      directory: "C:/workspace/demo-project",
      title: "Demo session",
      busy: false,
      version: 12,
      messagesVersion: 5,
      cost: 0,
      usage: { input: 31507, output: 712, reasoning: 2801, cacheRead: 48640, cacheWrite: 0 },
      usageMessageId: "msg_test0000000000000000000",
      providerId: "opencode",
      modelId: "deepseek-v4.1-flash-free",
      variant: "default",
    };

    var services = {
      Sessions: {
        Changed: { Connect: function () {} },
        RoutedChanged: { Connect: function () {} },
        Get: function (id) { return id === sid ? mockSession : null; },
        Routed: function () { return mockSession; },
      },
      Server: {
        EncodeUri: function (s) { return encodeURIComponent(s); },
        Resource: function (path) {
          var found = null;
          var keys = Object.keys(fixtures);
          for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            if (k === path) found = fixtures[k];
            else if (k.indexOf("/context/usage") >= 0 && path.indexOf("/context/usage") >= 0) found = fixtures[k];
          }
          if (found === null) return { status: "error", error: "no fixture for " + path, json: undefined, generation: 0 };
          return { status: "ready", json: found, text: "", generation: 1 };
        },
      },
      Layout: { TogglePanel: function () {}, OpenPanel: function () {} },
    };

    var captured = {};
    var exported = window.module.exports;
    exported.setup({
      GetService: function (name) { return services[name]; },
      CreateSignal: function () { return { Fire: function () {} }; },
      AddPanel: function (spec) { captured.panel = spec; },
      AddCommand: function () {},
      AddMenuItem: function () {},
    });

    var mockView = {
      Memo: function (key, version, build) { return build(); },
      Handler: function (fn) { return fn; },
    };
    var tree = captured.panel.render(mockView, {
      sessionId: sid,
      directory: "C:/workspace/demo-project",
      active: true,
      placement: "side",
    });

    var headerNode = tree.children[0];
    var contentNode = tree.children[1];
    var cardNodes = (contentNode.children || []).filter(Boolean);

    var TOKEN = {
      "bg-base": "var(--bg-base)",
      "bg-weak": "var(--bg-frame)",
      "surface-1": "var(--surface-1)",
      "surface-2": "var(--surface-2)",
      "surface-3": "var(--surface-3)",
      "border-weak": "var(--border-weak)",
      "text-strong": "var(--text-strong)",
      "text-base": "var(--text-base)",
      "text-weak": "var(--text-weak)",
      "text-weaker": "var(--text-weaker)",
      "accent": "var(--accent)",
      "status-danger": "var(--status-danger)",
      "status-warning": "var(--status-warning)",
    };
    function tokenColor(name) {
      if (typeof name !== "string") return "var(--text-base)";
      return TOKEN[name] || (name.charAt(0) === "#" ? name : "var(--text-base)");
    }

    function applyLayout(style, p) {
      if (p.w === "full") style.width = "100%";
      else if (typeof p.w === "number") {
        style.width = p.w + "px";
        style.flex = "0 0 " + p.w + "px";
      }
      if (p.grow === 1) {
        // Equal shares of the row's free space: basis 0 keeps sibling tiles
        // (metric grids, bars beside captions) the same width across rows.
        style.flexGrow = "1";
        style.flexShrink = "1";
        style.flexBasis = "0px";
        style.minWidth = "0";
      }
      if (p.minW !== undefined) style.minWidth = p.minW + "px";
      if (p.minH !== undefined) style.minHeight = p.minH + "px";
      if (p.fill) style.background = tokenColor(p.fill);
      if (p.border) {
        style.borderStyle = "solid";
        style.borderWidth = (p.borderWidth !== undefined ? p.borderWidth : 1) + "px";
        style.borderColor = tokenColor(p.border);
      }
      if (p.radius !== undefined) style.borderRadius = p.radius + "px";
      if (p.pad !== undefined) style.padding = p.pad + "px";
      if (p.px !== undefined) {
        style.paddingLeft = p.px + "px";
        style.paddingRight = p.px + "px";
      }
      if (p.pt !== undefined) style.paddingTop = p.pt + "px";
      if (p.pb !== undefined) style.paddingBottom = p.pb + "px";
      if (p.gap !== undefined) style.gap = p.gap + "px";
      if (p.textAlign === "end") style.textAlign = "right";
    }

    function renderChart(p) {
      var box = document.createElement("div");
      box.className = "chart";
      applyLayout(box.style, p);
      box.style.height = (p.height !== undefined ? p.height : 180) + "px";
      var values = p.series && p.series[0] && Array.isArray(p.series[0].values) ? p.series[0].values : [];
      var max = 1;
      for (var i = 0; i < values.length; i++) {
        var v = Number(values[i]);
        if (isFinite(v) && v > max) max = v;
      }
      var bars = document.createElement("div");
      bars.className = "chart-bars";
      for (var j = 0; j < values.length; j++) {
        var bar = document.createElement("div");
        bar.className = "chart-bar";
        var h = Math.max(2, Math.round((Math.max(0, Number(values[j]) || 0) / max) * 100));
        bar.style.height = h + "%";
        bars.appendChild(bar);
      }
      box.appendChild(bars);
      var labels = Array.isArray(p.labels) ? p.labels : [];
      if (labels.length > 0) {
        var row = document.createElement("div");
        row.className = "chart-labels";
        var picks = labels.length <= 3 ? labels : [labels[0], labels[Math.floor(labels.length / 2)], labels[labels.length - 1]];
        for (var k = 0; k < picks.length; k++) {
          var span = document.createElement("span");
          span.textContent = String(picks[k]);
          row.appendChild(span);
        }
        box.appendChild(row);
      }
      return box;
    }

    function renderNode(node) {
      if (!node || typeof node !== "object") return null;
      var ui = node.__ui;
      var p = node.props || {};

      if (ui === "text") {
        var t = document.createElement("div");
        t.className = "ui-text";
        t.textContent = node.text === undefined || node.text === null ? "" : String(node.text);
        applyLayout(t.style, p);
        t.style.fontSize = (p.size !== undefined ? p.size : 13) + "px";
        if (p.weight === "semibold") t.style.fontWeight = "600";
        else if (p.weight === "medium") t.style.fontWeight = "500";
        else if (p.weight === "bold") t.style.fontWeight = "700";
        t.style.color = tokenColor(p.color || "text-base");
        if (p.mono) t.style.fontFamily = "var(--mono)";
        if (p.tabular) t.style.fontVariantNumeric = "tabular-nums";
        t.style.lineHeight = p.lineHeight !== undefined ? p.lineHeight + "px" : p.noWrap ? "1.25" : "1.4";
        if (p.noWrap) t.style.whiteSpace = "nowrap";
        if (p.wrap) t.style.whiteSpace = "normal";
        if (p.truncate) {
          t.style.overflow = "hidden";
          t.style.textOverflow = "ellipsis";
          t.style.whiteSpace = "nowrap";
        }
        if (p.help) t.title = String(p.help);
        return t;
      }

      if (ui === "badge") {
        var badge = document.createElement("span");
        badge.className = "badge";
        badge.textContent = String(p.text === undefined || p.text === null ? "" : p.text);
        applyLayout(badge.style, p);
        return badge;
      }

      if (ui === "button") {
        var btn = document.createElement("span");
        btn.className = "btn";
        btn.textContent = String(p.text === undefined || p.text === null ? "" : p.text);
        applyLayout(btn.style, p);
        return btn;
      }

      if (ui === "progressBar") {
        var wrap = document.createElement("div");
        wrap.className = "bar";
        wrap.style.height = (p.height !== undefined ? p.height : 6) + "px";
        applyLayout(wrap.style, p);
        var max = p.max !== undefined ? Number(p.max) : 100;
        var val = Number(p.value);
        var pct = isFinite(val) && isFinite(max) && max > 0 ? Math.max(0, Math.min(100, (val / max) * 100)) : 0;
        var fill = document.createElement("div");
        fill.className = "bar-fill tone-" + (p.tone || "accent");
        fill.style.width = pct + "%";
        wrap.appendChild(fill);
        return wrap;
      }

      if (ui === "chart") return renderChart(p);

      if (ui === "row" || ui === "col") {
        var box = document.createElement("div");
        box.style.display = "flex";
        if (ui === "col") {
          box.style.flexDirection = "column";
          box.style.alignItems = "stretch";
        } else {
          box.style.flexDirection = "row";
          box.style.alignItems = p.align === "center" ? "center" : p.align === "start" ? "flex-start" : "stretch";
        }
        box.style.justifyContent = p.justify === "between" ? "space-between" : "flex-start";
        applyLayout(box.style, p);
        var children = p.children || node.children || [];
        for (var i = 0; i < children.length; i++) {
          var child = renderNode(children[i]);
          if (child) box.appendChild(child);
        }
        if (p.help) box.title = String(p.help);
        return box;
      }

      return null;
    }

    function makePanel(node) {
      var panel = document.createElement("div");
      panel.className = "panel";
      var header = renderNode(headerNode);
      if (header) panel.appendChild(header);
      var content = renderNode({
        __ui: "col",
        props: contentNode.props,
        children: (node.children || []).filter(Boolean),
      });
      if (content) {
        content.className = "content";
        content.style.height = "auto";
        content.style.flexGrow = "0";
        content.style.flexBasis = "auto";
        panel.appendChild(content);
      }
      return panel;
    }

    // Measure all cards inside a hidden 400px panel, then pick the split that
    // balances the two columns.
    var measure = makePanel(contentNode);
    measure.className = "panel measure";
    document.body.appendChild(measure);
    var contentEl = measure.querySelector(".content");
    var cardEls = contentEl ? Array.prototype.slice.call(contentEl.children) : [];
    var heights = cardEls.map(function (el) { return el.getBoundingClientRect().height; });
    var cs = window.getComputedStyle(contentEl);
    var gap = parseFloat(cs.rowGap || cs.gap || "0") || 0;
    var pt = parseFloat(cs.paddingTop) || 0;
    var pb = parseFloat(cs.paddingBottom) || 0;

    function sideHeight(from, to) {
      var h = pt + pb;
      for (var i = from; i < to; i++) {
        h += heights[i];
        if (i > from) h += gap;
      }
      return h;
    }

    var bestK = 1;
    var bestScore = Infinity;
    for (var k = 1; k < cardNodes.length; k++) {
      var leftH = sideHeight(0, k);
      var rightH = sideHeight(k, cardNodes.length);
      var score = Math.max(leftH, rightH) + Math.abs(leftH - rightH) * 0.01;
      if (score < bestScore) {
        bestScore = score;
        bestK = k;
      }
    }

    document.body.removeChild(measure);

    var leftPanel = makePanel({ children: cardNodes.slice(0, bestK) });
    var rightPanel = makePanel({ children: cardNodes.slice(bestK) });
    comp.appendChild(leftPanel);
    comp.appendChild(rightPanel);

    var rect = comp.getBoundingClientRect();
    meta.setAttribute("data-height", String(Math.ceil(rect.height)));
    meta.setAttribute("data-width", String(Math.ceil(rect.width)));
    meta.setAttribute("data-split", String(bestK));
    meta.setAttribute("data-columns", String(cardNodes.length));
    if (window.__loadErrors && window.__loadErrors.length > 0) {
      meta.setAttribute("data-load-errors", window.__loadErrors.join(" | "));
    }
  } catch (e) {
    fail(e);
  }
})();
