(function () {
  var errors = [];
  function assert(cond, msg) {
    if (!cond) errors.push(msg);
  }

  window.onerror = function (message, source, lineno, colno, error) {
    errors.push("UNCAUGHT: " + String(message) + " @ " + String(source) + ":" + String(lineno) + " :: " + (error && error.stack ? error.stack : ""));
  };

  try {
    var exported = window.module.exports;
    assert(exported && exported.__kind === "window", "defineWindow not exported");
    assert(typeof window.__setup === "function", "setup not captured");

    var sid = "ses_test0000000000000000000";
    var fixtures = window.__fixtures || {};
    var resourceCalls = [];
    var copiedTexts = [];
    var toasts = [];
    var sessionsChanged = { connect: 0, cb: null };
    var routedChanged = { connect: 0, cb: null };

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
        Changed: {
          Connect: function (cb) {
            sessionsChanged.connect += 1;
            sessionsChanged.cb = cb;
          },
        },
        RoutedChanged: {
          Connect: function (cb) {
            routedChanged.connect += 1;
            routedChanged.cb = cb;
          },
        },
        Get: function (id) {
          return id === sid ? mockSession : null;
        },
        Routed: function () {
          return mockSession;
        },
      },
      Server: {
        EncodeUri: function (s) {
          return encodeURIComponent(s);
        },
        Resource: function (path, version, items) {
          resourceCalls.push({ path: path, version: version, items: items === true });
          var mode = window.__resourceMode || "ready";
          if (mode === "loading") {
            return { status: "loading", json: undefined, text: undefined, generation: 0 };
          }
          if (mode === "error") {
            return { status: "error", json: undefined, text: undefined, error: "synthetic failure", generation: 0 };
          }
          var found = null;
          var keys = Object.keys(fixtures);
          for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            if (k === path) found = fixtures[k];
            else if (k.indexOf("/context/usage") >= 0 && path.indexOf("/context/usage") >= 0) found = fixtures[k];
          }
          if (found === null) {
            return { status: "error", error: "no fixture for " + path, json: undefined, generation: 0 };
          }
          return { status: "ready", json: found, text: "", generation: 1 };
        },
      },
      Layout: {
        TogglePanel: function (panelId) {
          window.__toggledPanel = panelId;
        },
        OpenPanel: function (panelId, options) {
          window.__openedPanel = panelId;
          window.__openOptions = options;
        },
      },
      System: {
        CopyText: function (text) {
          copiedTexts.push(String(text));
        },
      },
      Toast: {
        Success: function (title, description) {
          toasts.push({ title: title, description: description });
        },
      },
    };

    var captured = { panel: null, command: null, menu: null };
    var fireCount = 0;
    var ctx = {
      GetService: function (name) {
        if (!services[name]) throw new Error("unknown service " + name);
        return services[name];
      },
      CreateSignal: function () {
        return {
          Fire: function () {
            fireCount += 1;
          },
        };
      },
      AddPanel: function (spec) {
        captured.panel = spec;
      },
      AddCommand: function (spec) {
        captured.command = spec;
      },
      AddMenuItem: function (spec) {
        captured.menu = spec;
      },
    };

    exported.setup(ctx);
    assert(captured.panel !== null, "panel not registered");
    assert(captured.command !== null, "command not registered");
    assert(captured.menu !== null, "session.panel menu item not registered");
    assert(captured.menu.menu === "session.panel", "menu name");
    assert(captured.menu.keybind === "session-usage.toggle", "menu keybind must reference published command id");
    assert(captured.menu.title === "Usage" && captured.menu.icon === "status", "menu label/icon");
    assert(captured.panel.launcher === false, "panel launcher must be off to avoid a duplicate shortcut-less + row");
    assert(captured.menu.when(sid) === true, "menu item should show for current session");
    assert(captured.menu.when("") === false, "menu item should hide without session");
    assert(captured.menu.when("ses_missing") === false, "menu item should hide for unknown session");
    captured.menu.run(sid);
    assert(window.__openedPanel === "main", "menu item did not open panel");
    assert(window.__openOptions && window.__openOptions.sessionId === sid, "menu item did not pass sessionId");
    assert(sessionsChanged.connect === 1, "Sessions.Changed not connected");
    assert(routedChanged.connect === 1, "Sessions.RoutedChanged not connected");

    assert(captured.panel.id === "main", "panel id");
    assert(captured.panel.title === "Usage", "panel title");
    assert(captured.panel.width === 400, "panel width");
    assert(typeof captured.panel.render === "function", "panel render missing");
    assert(captured.command.bind === "mod+alt+u", "command bind");
    assert(captured.command.requiresSession === true, "requiresSession");
    captured.command.run();
    assert(window.__toggledPanel === "main", "command did not toggle panel");

    var memoKeys = [];
    var mockView = {
      Memo: function (key, version, build) {
        memoKeys.push({ key: key, version: version });
        return build();
      },
      Handler: function (fn) {
        return fn;
      },
    };

    var tree = captured.panel.render(mockView, {
      sessionId: sid,
      directory: "C:/workspace/demo-project",
      active: true,
      placement: "side",
    });

    assert(tree && tree.__ui === "col", "root is not a col");
    assert(tree.props.w === "full" && tree.props.h === "full", "root not full size");
    assert(memoKeys.length === 1 && memoKeys[0].key === "session-usage-panel", "memo not used");

    var texts = [];
    var uiCounts = {};
    var allNodes = [];
    function walk(node) {
      if (!node || typeof node !== "object") return;
      allNodes.push(node);
      if (node.__ui) uiCounts[node.__ui] = (uiCounts[node.__ui] || 0) + 1;
      if (node.__ui === "text") texts.push(String(node.text));
      if (node.children) node.children.forEach(walk);
    }
    walk(tree);

    function hasText(s) {
      return texts.indexOf(s) >= 0;
    }
    function hasTextContaining(s) {
      return texts.some(function (t) {
        return t.indexOf(s) >= 0;
      });
    }
    function hasButton(label) {
      return allNodes.some(function (n) { return n.__ui === "button" && n.props && n.props.text === label; });
    }
    function hasBadge(label) {
      return allNodes.some(function (n) { return n.__ui === "badge" && n.props && n.props.text === label; });
    }
    window.__has = hasText;

    assert(hasText("Session Usage"), "missing panel heading");
    assert(hasButton("Refresh"), "missing refresh button");
    assert(hasText("Context"), "missing Context card");
    assert(hasText("Context sources"), "missing Context sources");
    assert(hasText("Session Totals"), "missing Session Totals");
    assert(hasText("Last Assistant Message"), "missing Last Assistant Message");
    assert(hasText("All Sessions"), "missing All Sessions");
    assert(hasText("Model calls"), "missing Model calls");
    assert(hasText("Turn Timing"), "missing Turn Timing card");
    assert(hasText("opencode/deepseek-v4.1-flash-free"), "model label not shown (Session modelId)");
    assert(!hasTextContaining("opencode/ses_"), "session id used as model id");
    assert(hasText("Input"), "missing Input metric");
    assert(hasText("Output"), "missing Output metric");
    assert(hasText("Reasoning"), "missing Reasoning metric");
    assert(hasText("Cache read"), "missing Cache read metric");
    assert(hasText("Cache write"), "missing Cache write metric");
    assert(hasText("Cache hit"), "missing Cache hit metric");
    assert(hasText("Calls"), "missing Calls metric label");
    assert(hasText("Daily calls"), "missing daily calls chart heading");

    // Context fixture checks.
    var ctxFixture = fixtures[Object.keys(fixtures).filter(function (k) { return k.indexOf("context/usage") >= 0; })[0]].data;
    var expectedCtxPct = ((ctxFixture.estimatedTotal / ctxFixture.window.limit) * 100);
    var pctRounded = (Math.round(expectedCtxPct * 10) / 10).toFixed(1) + "%";
    assert(hasBadge(pctRounded), "context pct badge " + pctRounded + " not found");
    assert(texts.filter(function (t) { return t === pctRounded; }).length === 0, "context pct should appear only in the header badge, not as body text");
    assert(hasText("Shell"), "Shell bucket not shown");
    assert(hasText("Code Mode"), "Code Mode bucket not shown");
    assert(hasText("Compaction"), "Compaction bucket not shown");
    assert(hasText("Tools & catalog"), "Tools & catalog bucket not shown");
    assert(hasText("Global AGENTS.md"), "Global AGENTS.md bucket not shown");
    var wideLabels = allNodes.filter(function (n) {
      return n.__ui === "text" && n.props && n.props.w === 116;
    });
    assert(wideLabels.some(function (n) { return n.text === "Tools & catalog"; }), "Tools & catalog label width not widened");
    assert(wideLabels.some(function (n) { return n.text === "Global AGENTS.md"; }), "Global AGENTS.md label width not widened");
    assert(wideLabels.some(function (n) { return String(n.text).indexOf("Other (") === 0; }), "Other source label width not widened");

    // Session fixture checks.
    var sessionFixture = fixtures["/api/session/" + sid].data;
    var sInputTotal = sessionFixture.tokens.input + sessionFixture.tokens.cache.read + sessionFixture.tokens.cache.write;
    var inputStr = String(sInputTotal).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    assert(hasText(inputStr), "session total input " + inputStr + " not found");
    assert(hasBadge("$0.00"), "cost badge missing");
    assert(hasText("Other (3 models)"), "models overflow row missing");

    // Last message fixture checks (from mock Session.usage).
    var lastInputTotal = 31507 + 48640;
    var lastInputStr = String(lastInputTotal).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    assert(hasText(lastInputStr), "last message input " + lastInputStr + " not found");

    // Stats checks.
    var statsPath = "/api/experimental/session/stats?tools=detail";
    var statsFixture = fixtures[statsPath].data;
    assert(hasText(statsFixture.sessions + ""), "stats sessions count missing");
    assert(hasText(statsFixture.prompts + ""), "stats prompts count missing");
    assert(hasText(statsFixture.steps + ""), "stats steps count missing");
    assert(hasText(statsFixture.activeDays + ""), "stats active days missing");
    assert(hasText(statsFixture.streak + "d"), "stats streak missing");
    assert(uiCounts.progressBar >= 5, "expected several progress bars, got " + uiCounts.progressBar);
    assert(uiCounts.chart === 1, "expected one chart, got " + uiCounts.chart);
    var statsCalls = resourceCalls.filter(function (c) { return c.path.indexOf("/api/experimental/session/stats") === 0; });
    assert(statsCalls.length > 0 && statsCalls.every(function (c) { return c.path === statsPath; }), "stats resource must request tools=detail");

    // Tool Timing checks (top 6 by calls, overflow row, failures/running notes, missing median).
    assert(hasText("Tool Timing"), "missing Tool Timing card");
    assert(hasBadge("8"), "tool count badge missing");
    assert(hasText("666ms"), "tool median 666ms missing");
    assert(hasText("11ms"), "tool median 11ms missing");
    assert(hasText("13ms"), "fractional tool median 13ms missing");
    assert(hasText("46ms"), "tool median 46ms missing");
    assert(hasText("3.1s"), "tool median 3.1s missing");
    assert(hasText("\u2013"), "missing tool median dash missing");
    assert(hasText("120 calls \u00b7 1 failed"), "failed tool caption missing");
    assert(hasText("50 calls \u00b7 2 failed"), "write failure caption missing");
    assert(hasText("60 calls \u00b7 1 running"), "running tool caption missing");
    assert(hasText("12 calls"), "calls caption missing");
    assert(hasText("Other (2 tools)"), "tool overflow row missing");
    assert(hasText("8 calls"), "tool overflow calls missing");
    assert(!hasText("46.0s"), "overflow tool median should not be shown");
    assert(!hasText("25ms"), "overflow tool median should not be shown");
    assert(hasTextContaining("Median time per call"), "tool timing note missing");

    // Model calls checks: current session counts from assistant-only pages
    // (3 deepseek default incl. 1 failed, 2 flint default, 1 deepseek #high)
    // and all-time counts from stats models.
    var callsPath = "/api/session/" + sid + "/message?order=desc&limit=200&type=assistant";
    var callsOlderPath = "/api/session/" + sid + "/message?limit=200&type=assistant&cursor=cursor_calls_older";
    assert(hasText("This session"), "missing This session calls section");
    assert(hasText("All time"), "missing All time calls section");
    assert(hasText("6 calls \u00b7 1 failed"), "current session calls summary missing");
    assert(hasText("3 calls \u00b7 1 failed"), "deepseek default call count missing");
    assert(hasText("2 calls"), "flint call count missing");
    assert(hasText("1 call"), "deepseek high singular call count missing");
    assert(hasText("Last error: Rate limited (429)"), "last session error missing");
    assert(hasText("499 calls"), "all-time deepseek call count missing");
    assert(hasText("85.1K tok \u00b7 10 calls"), "all-time overflow calls missing");
    assert(hasText("Model call = one model generation step; a turn with tool calls uses several. This session counts its persisted assistant steps; subagent sessions are included in All time only."), "model calls note missing");
    assert(hasText("791 calls \u00b7 9 models"), "all-time calls header caption missing");
    assert(!hasBadge("791"), "top-level Model calls badge should not duplicate the all-time total");
    var callsFirst = resourceCalls.filter(function (c) { return c.path === callsPath; });
    assert(callsFirst.length === 1 && callsFirst[0].version === sid + ":idle:msg_test0000000000000000000::0", "calls first page version not keyed to idle + usageMessageId + tick, got " + (callsFirst[0] && callsFirst[0].version));
    var callsOlder = resourceCalls.filter(function (c) { return c.path === callsOlderPath; });
    assert(callsOlder.length === 1 && callsOlder[0].version === "0", "older calls page not requested with stable version 0");
    assert(callsOlder[0].items === false, "calls resource must use decoded json body");

    // Turn Timing checks (fixture: 2 timed steps + 1 failed step, bounded by idle markers).
    var timingPath = "/api/session/" + sid + "/message?order=desc&limit=100";
    assert(hasText("Last turn \u00b7 3 steps"), "timing scope label missing");
    assert(hasText("1 failed excluded"), "failed-step note missing");
    assert(hasText("7.6s"), "turn time 7.6s not found");
    assert(hasText("900ms"), "median TTFT 900ms not found");
    assert(hasText("90 tok/s"), "turn throughput 90 tok/s not found");
    assert(hasText("13.4%"), "tool share 13.4% not found");
    assert(hasText("Model 5.8s \u00b7 Tool 1.0s \u00b7 Other 820ms"), "timing legend missing");
    assert(hasText("Recent steps"), "recent steps heading missing");
    assert(hasText("Step 3"), "final step label missing");
    assert(hasText("Step 1 \u00b7 2 tools"), "tool step label missing");
    assert(hasText("100 tok/s"), "final step rate missing");
    assert(hasText("80 tok/s"), "tool step rate missing");
    assert(hasText("TTFT 1.0s \u00b7 model 3.0s \u00b7 tool 20ms"), "final step timings missing");
    assert(hasText("TTFT 800ms \u00b7 model 2.8s \u00b7 tool 1.0s"), "tool step timings missing");
    assert(!hasText("Step 2"), "failed step should not be listed as a timed step");
    var timingCalls = resourceCalls.filter(function (c) { return c.path === timingPath; });
    assert(timingCalls.length === 1 && timingCalls[0].items === false, "timing resource must use the decoded json body, not items=true");
    assert(timingCalls[0].version === sid + ":idle:msg_test0000000000000000000::0", "timing version not keyed to idle + usageMessageId + tick, got " + (timingCalls[0] && timingCalls[0].version));

    // Raw responses: reuses the timing message page (no extra request), defaults
    // to the latest step, pretty-prints the exact assistant message JSON, and
    // selects any step of the last closed turn from a dropdown.
    function collectTexts(node) {
      var out = [];
      (function w(n) { if (!n) return; if (n.__ui === "text") out.push(String(n.text)); if (n.children) n.children.forEach(w); })(node);
      return out;
    }
    function collectUi(node, kind, out) {
      out = out || [];
      if (!node) return out;
      if (node.__ui === kind) out.push(node);
      if (node.children) node.children.forEach(function (c) { collectUi(c, kind, out); });
      return out;
    }
    function findButtonIn(node, label) {
      var matches = collectUi(node, "button", []).filter(function (n) { return n.props && n.props.text === label; });
      return matches.length > 0 ? matches[0] : null;
    }
    function findSelectIn(node) {
      var matches = collectUi(node, "select", []);
      return matches.length > 0 ? matches[0] : null;
    }
    assert(hasText("Raw responses"), "missing Raw responses card");
    assert(hasBadge("3 steps"), "raw responses step-count badge missing");
    var rawSelect = findSelectIn(tree);
    assert(rawSelect && rawSelect.props.value === "0", "raw responses default step should be the latest (offset 0)");
    assert(rawSelect && rawSelect.props.options && rawSelect.props.options.length === 3, "raw responses select should list all 3 steps");
    assert(rawSelect && rawSelect.props.options[0].label === "Step 3 (latest) \u00b7 stop", "raw select latest option label missing: " + (rawSelect && rawSelect.props.options[0].label));
    assert(rawSelect && rawSelect.props.options[1].label === "Step 2 \u00b7 failed", "raw select failed-step option label missing: " + (rawSelect && rawSelect.props.options[1].label));
    assert(rawSelect && rawSelect.props.options[2].label === "Step 1 \u00b7 tool-calls \u00b7 2 tools", "raw select tool-step option label missing: " + (rawSelect && rawSelect.props.options[2].label));
    assert(!findButtonIn(tree, "Newer") && !findButtonIn(tree, "Older"), "Newer/Older buttons should be replaced by the step dropdown");
    var rawToolbar = collectUi(tree, "row", []).filter(function (n) { return n.props && n.props.key === "raw-toolbar"; })[0];
    var rawToolbarSelect = rawToolbar ? findSelectIn(rawToolbar) : null;
    assert(rawToolbarSelect && rawToolbarSelect.props.value === "0" && rawToolbarSelect.props.grow === 1 && rawToolbarSelect.props.minW === 0, "step selector should share the raw toolbar and grow into it");
    var rawToolbarButtons = rawToolbar ? collectUi(rawToolbar, "button", []) : [];
    assert(rawToolbarButtons.length === 1 && rawToolbarButtons[0].props.text === "Copy JSON", "Copy JSON should share the step selector row");
    assert(rawToolbar && collectTexts(rawToolbar).length === 0, "raw toolbar should hold the selector and buttons only");
    assert(collectTexts(tree).indexOf("opencode/deepseek-v4.1-flash-free") >= 0, "model label missing below the raw toolbar");
    assert(!collectUi(tree, "row", []).some(function (n) { return n.props && n.props.key === "raw-actions"; }), "raw actions should no longer take a separate row");
    var rawCodes = allNodes.filter(function (n) { return n.__ui === "code"; });
    assert(rawCodes.length === 1, "expected one raw JSON code block, got " + rawCodes.length);
    var rawCode = rawCodes[0];
    assert(rawCode.props && rawCode.props.language === "json", "raw JSON code language should be json");
    assert(rawCode.props && rawCode.props.wrap === true, "raw JSON code should wrap");
    assert(rawCode.props && rawCode.props.maxLines === 18, "raw JSON code line cap should be 18");
    assert(rawCode.props && rawCode.props.content.indexOf('"id": "msg_step_final"') >= 0, "raw JSON should show newest assistant step id");
    assert(rawCode.props && rawCode.props.content.indexOf('"text": "Done."') >= 0, "raw JSON should include final text");
    assert(rawCode.props && rawCode.props.content.indexOf('"finish": "stop"') >= 0, "raw JSON should include finish metadata");
    assert(rawCode.props && rawCode.props.content.indexOf('"tokens"') >= 0, "raw JSON should include token metadata");
    var rawBefore = fireCount;
    rawSelect.props.onChange({ value: "1" });
    assert(fireCount === rawBefore + 1, "raw step select did not fire signal");
    var rawOlderTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var rawOlderSelect = findSelectIn(rawOlderTree);
    assert(rawOlderSelect && rawOlderSelect.props.value === "1", "step dropdown did not select the failed middle step");
    assert(findButtonIn(rawOlderTree, "Refresh") && findButtonIn(rawOlderTree, "Copy JSON") && !findButtonIn(rawOlderTree, "Show full") && collectUi(rawOlderTree, "button", []).length === 2, "short raw step should show only Copy JSON beside Refresh");
    var rawOlderCode = collectUi(rawOlderTree, "code", [])[0];
    assert(rawOlderCode && rawOlderCode.props.content.indexOf('"id": "msg_step_failed"') >= 0, "raw JSON should show failed step id");
    assert(rawOlderCode && rawOlderCode.props.content.indexOf('"message": "Rate limited"') >= 0, "raw JSON should include error message");
    assert(rawOlderCode && rawOlderCode.props.content.indexOf('"status": 429') >= 0, "raw JSON should include error status");
    assert(memoKeys[memoKeys.length - 1].version !== memoKeys[0].version, "raw step change should update memo version");
    rawOlderSelect.props.onChange({ value: "2" });
    var rawOldestTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var rawOldestSelect = findSelectIn(rawOldestTree);
    assert(rawOldestSelect && rawOldestSelect.props.value === "2", "step dropdown did not select the oldest step");
    var rawOldestCode = collectUi(rawOldestTree, "code", [])[0];
    assert(rawOldestCode && rawOldestCode.props.content.indexOf('"id": "msg_step_tools"') >= 0, "raw JSON should show oldest step id");
    assert(rawOldestCode && rawOldestCode.props.content.indexOf('"name": "shell"') >= 0, "raw JSON should include tool call name");
    assert(rawOldestCode && rawOldestCode.props.content.indexOf('"type": "reasoning"') >= 0, "raw JSON should include reasoning part");
    rawOldestSelect.props.onChange({ value: "0" });
    var rawRestoredTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var rawRestoredSelect = findSelectIn(rawRestoredTree);
    assert(rawRestoredSelect && rawRestoredSelect.props.value === "0", "step dropdown did not return to the latest step");
    assert(collectUi(rawRestoredTree, "code", [])[0].props.content.indexOf('"id": "msg_step_final"') >= 0, "raw JSON did not return to the latest step after dropdown selection");
    var rawMessagePaths = resourceCalls.filter(function (c) { return c.path.indexOf("/message") >= 0; }).map(function (c) { return c.path; });
    assert(rawMessagePaths.every(function (p) { return p === timingPath || p === callsPath || p === callsOlderPath; }), "raw responses should reuse the timing resource without another message endpoint: " + rawMessagePaths.join(", "));

    // Refresh button should bump tick and fire signal; resource paths should include new version.
    var refreshBtn = allNodes.filter(function (n) { return n.__ui === "button" && n.props && n.props.text === "Refresh"; })[0];
    assert(refreshBtn && typeof refreshBtn.props.onPress === "function", "refresh button handler missing");
    var beforeCalls = resourceCalls.length;
    refreshBtn.props.onPress();
    assert(fireCount >= 1, "refresh did not fire signal");
    captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(resourceCalls.length > beforeCalls, "resources not re-requested");
    assert(resourceCalls[resourceCalls.length - 1].version.indexOf(":1") >= 0, "refresh tick not in version");
    var refreshedTiming = resourceCalls[resourceCalls.length - 1];
    assert(refreshedTiming.path === timingPath && refreshedTiming.version === sid + ":idle:msg_test0000000000000000000::1", "refresh did not re-key the timing resource");
    var refreshedCalls = resourceCalls.filter(function (c) { return c.path === callsPath && c.version === sid + ":idle:msg_test0000000000000000000::1"; });
    assert(refreshedCalls.length === 1, "refresh did not re-key the first calls page");

    // Simulate Sessions.Changed firing.
    var beforeFire = fireCount;
    sessionsChanged.cb();
    assert(fireCount === beforeFire + 1, "Sessions.Changed did not fire signal");

    // Missing session renders an empty state without throwing.
    var emptyTree = captured.panel.render(mockView, { sessionId: "ses_missing", directory: "C:/tmp", active: true, placement: "side" });
    var emptyTexts = [];
    (function walkE(n) { if (!n) return; if (n.__ui === "text") emptyTexts.push(String(n.text)); if (n.children) n.children.forEach(walkE); })(emptyTree);
    assert(emptyTexts.indexOf("No session selected.") >= 0, "missing session empty state");

    // Loading and error states should render placeholder cards, not throw.
    window.__resourceMode = "loading";
    var loadingTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var loadingTexts = collectTexts(loadingTree);
    assert(loadingTexts.filter(function (t) { return t === "Loading\u2026"; }).length >= 6, "loading placeholders missing");
    assert(loadingTexts.indexOf("Last Assistant Message") >= 0, "last message card missing in loading state");
    assert(loadingTexts.indexOf("Turn Timing") >= 0, "timing card missing in loading state");
    assert(loadingTexts.indexOf("Raw responses") >= 0, "raw responses card missing in loading state");
    assert(loadingTexts.indexOf("Tool Timing") >= 0, "tool timing card missing in loading state");

    window.__resourceMode = "error";
    var errorTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var errorTexts = collectTexts(errorTree);
    assert(errorTexts.filter(function (t) { return t.indexOf("Could not load: synthetic failure") === 0; }).length >= 6, "error placeholders missing");
    assert(errorTexts.indexOf("Raw responses") >= 0, "raw responses card missing in error state");
    window.__resourceMode = "ready";

    function hasBadgeIn(node, label) {
      var found = false;
      (function w(n) {
        if (!n) return;
        if (n.__ui === "badge" && n.props && n.props.text === label) found = true;
        if (n.children) n.children.forEach(w);
      })(node);
      return found;
    }

    // Busy turn: the timing version switches to busy and the card notes the in-progress turn.
    var busySession = Object.assign({}, mockSession, { busy: true });
    services.Sessions.Get = function (id) { return id === sid ? busySession : null; };
    var busyBefore = resourceCalls.length;
    var busyTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var busyTexts = collectTexts(busyTree);
    var busyTimingCalls = resourceCalls.slice(busyBefore).filter(function (c) { return c.path === timingPath; });
    assert(busyTimingCalls.length === 1 && busyTimingCalls[0].version === sid + ":busy:msg_test0000000000000000000::1", "busy timing version not used, got " + (busyTimingCalls[0] && busyTimingCalls[0].version));
    var busyCalls = resourceCalls.slice(busyBefore).filter(function (c) { return c.path === callsPath; });
    assert(busyCalls.length === 1 && busyCalls[0].version === sid + ":busy:msg_test0000000000000000000::1", "busy calls version not used, got " + (busyCalls[0] && busyCalls[0].version));
    assert(busyTexts.some(function (t) { return t.indexOf("Turn in progress") === 0; }), "busy note missing");
    var busyRawSelect = findSelectIn(busyTree);
    assert(busyRawSelect && busyRawSelect.props.value === "0" && busyRawSelect.props.options[0].label === "Step 3 (latest) \u00b7 stop", "raw responses latest step missing while busy");
    assert(busyTexts.some(function (t) { return t.indexOf("Turn in progress \u2014 showing the last closed turn") === 0; }), "raw responses busy note missing");
    assert(hasBadgeIn(busyTree, "7.6s"), "last turn badge missing while busy");
    services.Sessions.Get = function (id) { return id === sid ? mockSession : null; };

    // Empty / busy-without-closed-turn / hidden-reasoning / truncated-page timing states.
    var timingFixture = fixtures[timingPath];
    var savedTimingData = timingFixture.data;

    timingFixture.data = [];
    var noTimingTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var noTimingTexts = collectTexts(noTimingTree);
    assert(noTimingTexts.indexOf("No timing data yet.") >= 0, "no-timing placeholder missing");
    assert(noTimingTexts.indexOf("No raw responses yet.") >= 0, "no-raw-responses placeholder missing");

    services.Sessions.Get = function (id) { return id === sid ? busySession : null; };
    var waitingTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var waitingTexts = collectTexts(waitingTree);
    assert(waitingTexts.filter(function (t) { return t === "Waiting for the first completed step."; }).length === 2, "busy waiting state missing from timing/raw cards");
    assert(hasBadgeIn(waitingTree, "running"), "running badge missing");
    assert(hasBadgeIn(waitingTree, "waiting"), "raw waiting badge missing");
    services.Sessions.Get = function (id) { return id === sid ? mockSession : null; };

    // Hidden reasoning (empty reasoning text with reasoning tokens) falls back to streamed - created.
    var hiddenData = JSON.parse(JSON.stringify(savedTimingData));
    hiddenData.filter(function (m) { return m.id === "msg_step_tools"; })[0].content[0].text = "";
    timingFixture.data = hiddenData;
    var hiddenTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var hiddenTexts = collectTexts(hiddenTree);
    assert(hiddenTexts.indexOf("57.1 tok/s") >= 0, "hidden-reasoning per-step rate 57.1 tok/s missing");
    assert(hiddenTexts.indexOf("75 tok/s") >= 0, "hidden-reasoning turn rate 75 tok/s missing");

    // Legacy page without idle markers or inputs: only the fetched steps are shown and flagged as truncated.
    timingFixture.data = [JSON.parse(JSON.stringify(savedTimingData.filter(function (m) { return m.id === "msg_step_final"; })[0]))];
    var truncatedTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var truncatedTexts = collectTexts(truncatedTree);
    assert(truncatedTexts.indexOf("Latest 1 step \u00b7 page truncated") >= 0, "truncated-turn scope missing");
    assert(truncatedTexts.indexOf("Step 1") >= 0, "truncated-turn step label missing");
    assert(truncatedTexts.indexOf("3.0s") >= 0, "truncated-turn wall time 3.0s missing");
    var truncatedRawSelect = findSelectIn(truncatedTree);
    assert(truncatedRawSelect && truncatedRawSelect.props.options.length === 1 && truncatedRawSelect.props.options[0].label === "Step 1 (latest) \u00b7 stop", "raw responses truncated-turn step option missing");
    assert(truncatedTexts.some(function (t) { return t.indexOf("Turn page truncated (newest 100 messages)") === 0; }), "raw responses page-truncated note missing");
    timingFixture.data = savedTimingData;

    // Raw JSON cap: long message JSON is truncated by default with an explicit
    // hidden-count note, Copy JSON copies the complete step, and Show full
    // raises the display limit to 500,000 characters.
    var hugeRawStep = JSON.parse(JSON.stringify(savedTimingData.filter(function (m) { return m.id === "msg_step_final"; })[0]));
    hugeRawStep.content = [{ type: "text", text: new Array(30001).join("x") }];
    timingFixture.data = [hugeRawStep];
    var rawCappedTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var rawCappedCode = collectUi(rawCappedTree, "code", [])[0];
    var rawCappedTexts = collectTexts(rawCappedTree);
    assert(rawCappedCode && rawCappedCode.props.content.length === 24000, "raw JSON should be capped at 24,000 chars, got " + (rawCappedCode && rawCappedCode.props.content.length));
    var rawCappedSelect = findSelectIn(rawCappedTree);
    assert(rawCappedSelect && rawCappedSelect.props.value === "0" && rawCappedSelect.props.options.length === 1, "raw capped step select missing");
    assert(rawCappedTexts.some(function (t) { return /^Showing first 24,000 of [\d,]+ chars \([\d,]+ hidden; JSON truncated\)\.$/.test(t); }), "raw JSON truncation note missing: " + rawCappedTexts.join(" | "));
    var cappedToolbar = collectUi(rawCappedTree, "row", []).filter(function (n) { return n.props && n.props.key === "raw-toolbar"; })[0];
    assert(cappedToolbar && findSelectIn(cappedToolbar) && findButtonIn(cappedToolbar, "Show full") && findButtonIn(cappedToolbar, "Copy JSON"), "step selector, Show full, and Copy JSON should share the raw toolbar row");
    var showFullBtn = findButtonIn(rawCappedTree, "Show full");
    assert(showFullBtn && typeof showFullBtn.props.onPress === "function", "Show full button missing for capped JSON");
    var copyBtn = findButtonIn(rawCappedTree, "Copy JSON");
    assert(copyBtn && typeof copyBtn.props.onPress === "function", "Copy JSON button missing");
    assert(copiedTexts.length === 0, "copy should not run before the button is pressed");
    copyBtn.props.onPress();
    assert(copiedTexts.length === 1 && copiedTexts[0].length > 30000, "Copy JSON should copy the complete untruncated step, got length " + (copiedTexts[0] && copiedTexts[0].length));
    assert(copiedTexts[0].indexOf('"id": "msg_step_final"') >= 0, "copied JSON should be the selected assistant step");
    assert(copiedTexts[0].charAt(copiedTexts[0].length - 1) === "}", "copied JSON should not be truncated");
    assert(toasts.length === 1 && toasts[0].title === "Copied JSON" && toasts[0].description.indexOf("chars") > 0, "Copy JSON should confirm with a toast");

    var rawBeforeFull = fireCount;
    showFullBtn.props.onPress();
    assert(fireCount === rawBeforeFull + 1, "Show full did not fire signal");
    var rawFullTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var rawFullCode = collectUi(rawFullTree, "code", [])[0];
    var rawFullTexts = collectTexts(rawFullTree);
    var rawFullExpected = JSON.stringify(hugeRawStep, null, 2).length;
    assert(rawFullCode && rawFullCode.props.content.length === rawFullExpected, "Show full should render the complete step, got " + (rawFullCode && rawFullCode.props.content.length) + " expected " + rawFullExpected);
    assert(rawFullTexts.indexOf("Showing full JSON (" + String(rawFullExpected).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " chars).") >= 0, "full-view note missing: " + rawFullTexts.join(" | "));
    assert(!rawFullTexts.some(function (t) { return t.indexOf("JSON truncated") > 0; }), "full view should not show the truncated note");
    assert(findButtonIn(rawFullTree, "Show less") && !findButtonIn(rawFullTree, "Show full"), "Show full should toggle to Show less");
    assert(findButtonIn(rawFullTree, "Copy JSON"), "Copy JSON button missing in full view");
    findButtonIn(rawFullTree, "Show less").props.onPress();
    var rawCappedAgain = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(collectUi(rawCappedAgain, "code", [])[0].props.content.length === 24000, "Show less did not restore the 24,000-char view");

    // Ceiling: Show full stops at 500,000 chars; Copy JSON still copies everything.
    var hugeCeilingStep = JSON.parse(JSON.stringify(savedTimingData.filter(function (m) { return m.id === "msg_step_final"; })[0]));
    hugeCeilingStep.content = [{ type: "text", text: new Array(520001).join("y") }];
    timingFixture.data = [hugeCeilingStep];
    var ceilingCappedTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(collectUi(ceilingCappedTree, "code", [])[0].props.content.length === 24000, "new step should reset to the capped view");
    findButtonIn(ceilingCappedTree, "Show full").props.onPress();
    var ceilingFullTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var ceilingFullCode = collectUi(ceilingFullTree, "code", [])[0];
    var ceilingFullTexts = collectTexts(ceilingFullTree);
    assert(ceilingFullCode && ceilingFullCode.props.content.length === 500000, "Show full should stop at the 500,000-char display limit, got " + (ceilingFullCode && ceilingFullCode.props.content.length));
    assert(ceilingFullTexts.some(function (t) { return t.indexOf("Showing first 500,000 of ") === 0 && t.indexOf("500,000-char display limit") > 0 && t.indexOf("Copy JSON") > 0; }), "display-ceiling note missing: " + ceilingFullTexts.join(" | "));
    copiedTexts.length = 0;
    findButtonIn(ceilingFullTree, "Copy JSON").props.onPress();
    assert(copiedTexts.length === 1 && copiedTexts[0].length > 520000, "Copy JSON should bypass the 500,000-char display limit, got length " + (copiedTexts[0] && copiedTexts[0].length));
    findButtonIn(ceilingFullTree, "Show less").props.onPress();
    captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    timingFixture.data = savedTimingData;
    var rawResetTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(!findButtonIn(rawResetTree, "Show full") && findButtonIn(rawResetTree, "Copy JSON"), "restored short step should hide Show full and keep Copy JSON");

    // Tool Timing empty and missing-detail states.
    var statsTools = statsFixture.tools;
    var savedUsage = statsTools.usage;
    statsTools.usage = [];
    var noToolsTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(collectTexts(noToolsTree).indexOf("No tool calls yet.") >= 0, "no-tool-calls placeholder missing");
    delete statsTools.usage;
    statsTools.mode = "summary";
    var noDetailTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var noDetailTexts = collectTexts(noDetailTree);
    assert(noDetailTexts.indexOf("No tool timing data.") >= 0, "missing-detail placeholder missing");
    statsTools.mode = "detail";
    statsTools.usage = savedUsage;
    var restoredTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(collectTexts(restoredTree).indexOf("666ms") >= 0, "tool timing did not restore after fixture reset");

    // Model calls empty session state.
    var callsFixture = fixtures[callsPath];
    var callsOlderFixture = fixtures[callsOlderPath];
    var savedCallsData = callsFixture.data;
    var savedCallsCursor = callsFixture.cursor;
    callsFixture.data = [];
    callsFixture.cursor = {};
    var noCallsTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var noCallsTexts = collectTexts(noCallsTree);
    assert(noCallsTexts.indexOf("No calls in this session yet.") >= 0, "no-calls-session placeholder missing");
    assert(noCallsTexts.indexOf("499 calls") >= 0, "all-time calls should remain when current session is empty");
    callsFixture.data = savedCallsData;
    callsFixture.cursor = savedCallsCursor;

    // Model calls page cap: 20 pages of one call each stays bounded and notes truncation.
    var capPaths = [callsPath];
    callsFixture.data = [{ id: "cap_0", type: "assistant", model: { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" }, finish: "stop" }];
    callsFixture.cursor = { next: "cap_0" };
    for (var capPage = 0; capPage < 19; capPage++) {
      var capCursor = "cap_" + capPage;
      var capNext = "cap_" + (capPage + 1);
      var capPath = "/api/session/" + sid + "/message?limit=200&type=assistant&cursor=" + capCursor;
      fixtures[capPath] = {
        data: [{ id: "cap_msg_" + capPage, type: "assistant", model: { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" }, finish: "stop" }],
        cursor: { next: capNext },
      };
      capPaths.push(capPath);
    }
    var cappedTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var cappedTexts = collectTexts(cappedTree);
    assert(cappedTexts.indexOf("20 calls") >= 0, "page-cap current-session count missing");
    assert(cappedTexts.indexOf("Counting only the latest 20 calls (page cap reached).") >= 0, "page-cap truncation note missing");
    assert(resourceCalls.filter(function (c) { return c.path === callsPath; }).length > 0, "cap test did not hit calls path");
    for (var capIdx = 0; capIdx < capPaths.length; capIdx++) {
      if (capPaths[capIdx] !== callsPath) delete fixtures[capPaths[capIdx]];
    }
    delete fixtures["/api/session/" + sid + "/message?limit=200&type=assistant&cursor=cap_19"];
    callsFixture.data = savedCallsData;
    callsFixture.cursor = savedCallsCursor;
    assert(fixtures[callsOlderPath] === callsOlderFixture, "older calls fixture accidentally replaced");

    // Session with no last-step usage should show its placeholder.
    var noUsageSession = Object.assign({}, mockSession, { usage: undefined, usageMessageId: undefined });
    services.Sessions.Get = function (id) { return id === sid ? noUsageSession : null; };
    var noUsageTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var noUsageTexts = collectTexts(noUsageTree);
    assert(noUsageTexts.indexOf("No assistant tokens yet.") >= 0, "no-usage placeholder missing");
    services.Sessions.Get = function (id) { return id === sid ? mockSession : null; };

    window.__result = {
      ok: errors.length === 0 && window.__loadErrors.length === 0,
      errors: errors.concat(window.__loadErrors),
      uiCounts: uiCounts,
      textCount: texts.length,
      sampleTexts: texts.slice(0, 80),
      resourceCalls: resourceCalls,
      memoVersion: memoKeys[0] ? memoKeys[0].version : null,
    };
  } catch (e) {
    errors.push("EXCEPTION: " + (e && e.stack ? e.stack : String(e)));
    window.__result = {
      ok: false,
      errors: errors.concat(window.__loadErrors),
    };
  }

  document.getElementById("out").textContent = JSON.stringify(window.__result, null, 2);
})();
