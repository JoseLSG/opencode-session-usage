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
    function findCard(node, key) {
      var matches = collectUi(node, "col", []).filter(function (n) { return n.props && n.props.key === key; });
      return matches.length > 0 ? matches[0] : null;
    }
    function findButtonByKey(node, key) {
      var matches = collectUi(node, "button", []).filter(function (n) { return n.props && n.props.key === key; });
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
    var rawCard = findCard(tree, "raw");
    assert(rawCard, "missing raw responses card node");
    var rawCodes = rawCard ? collectUi(rawCard, "code", []) : [];
    assert(rawCodes.length === 1, "expected one raw responses JSON code block, got " + rawCodes.length);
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
    var rawOlderCard = findCard(rawOlderTree, "raw");
    var rawOlderSelect = findSelectIn(rawOlderCard);
    assert(rawOlderSelect && rawOlderSelect.props.value === "1", "step dropdown did not select the failed middle step");
    var rawOlderButtons = collectUi(rawOlderCard, "button", []);
    assert(findButtonIn(rawOlderTree, "Refresh") && rawOlderButtons.length === 1 && rawOlderButtons[0].props.text === "Copy JSON" && !findButtonIn(rawOlderCard, "Show full"), "short raw step should show only Copy JSON in the raw card");
    var rawOlderCode = collectUi(rawOlderCard, "code", [])[0];
    assert(rawOlderCode && rawOlderCode.props.content.indexOf('"id": "msg_step_failed"') >= 0, "raw JSON should show failed step id");
    assert(rawOlderCode && rawOlderCode.props.content.indexOf('"message": "Rate limited"') >= 0, "raw JSON should include error message");
    assert(rawOlderCode && rawOlderCode.props.content.indexOf('"status": 429') >= 0, "raw JSON should include error status");
    assert(memoKeys[memoKeys.length - 1].version !== memoKeys[0].version, "raw step change should update memo version");
    rawOlderSelect.props.onChange({ value: "2" });
    var rawOldestTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var rawOldestCard = findCard(rawOldestTree, "raw");
    var rawOldestSelect = findSelectIn(rawOldestCard);
    assert(rawOldestSelect && rawOldestSelect.props.value === "2", "step dropdown did not select the oldest step");
    var rawOldestCode = collectUi(rawOldestCard, "code", [])[0];
    assert(rawOldestCode && rawOldestCode.props.content.indexOf('"id": "msg_step_tools"') >= 0, "raw JSON should show oldest step id");
    assert(rawOldestCode && rawOldestCode.props.content.indexOf('"name": "shell"') >= 0, "raw JSON should include tool call name");
    assert(rawOldestCode && rawOldestCode.props.content.indexOf('"type": "reasoning"') >= 0, "raw JSON should include reasoning part");
    rawOldestSelect.props.onChange({ value: "0" });
    var rawRestoredTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var rawRestoredCard = findCard(rawRestoredTree, "raw");
    var rawRestoredSelect = findSelectIn(rawRestoredCard);
    assert(rawRestoredSelect && rawRestoredSelect.props.value === "0", "step dropdown did not return to the latest step");
    assert(collectUi(rawRestoredCard, "code", [])[0].props.content.indexOf('"id": "msg_step_final"') >= 0, "raw JSON did not return to the latest step after dropdown selection");
    var rawMessagePaths = resourceCalls.filter(function (c) { return c.path.indexOf("/message") >= 0; }).map(function (c) { return c.path; });
    assert(rawMessagePaths.every(function (p) { return p === timingPath || p === callsPath || p === callsOlderPath; }), "raw responses should reuse the timing resource without another message endpoint: " + rawMessagePaths.join(", "));

    // Raw request: ordered active-request context from the experimental
    // context/raw endpoint. Defaults to the newest wire part, resolves message
    // parts from the timing page, loads prompt/tool text on demand, and reuses
    // the Raw responses truncation/copy behavior.
    var rawRequestPath = "/api/experimental/session/" + sid + "/context/raw";
    var rawPromptPath = rawRequestPath + "?includePrompt=true";
    var reqCard0 = findCard(tree, "raw-request");
    assert(reqCard0, "missing Raw request card");
    assert(collectUi(tree, "badge", []).some(function (n) { return n.props && n.props.text === "5 parts"; }), "raw request part-count badge missing");
    var reqSelect0 = reqCard0 ? collectUi(reqCard0, "select", [])[0] : null;
    assert(reqSelect0 && reqSelect0.props.value === "4" && reqSelect0.props.options.length === 5, "raw request should default to the newest wire part (#4)");
    assert(reqSelect0 && reqSelect0.props.options[0].label === "#0 \u00b7 system \u00b7 Base prompt \u00b7 1,250 tok", "raw request system option label missing: " + (reqSelect0 && reqSelect0.props.options[0].label));
    assert(reqSelect0 && reqSelect0.props.options[1].label === "#1 \u00b7 tools \u00b7 Tool definitions \u00b7 6,021 tok", "raw request tools option label missing: " + (reqSelect0 && reqSelect0.props.options[1].label));
    assert(reqSelect0 && reqSelect0.props.options[2].label === "#2 \u00b7 user \u00b7 User prompt \u00b7 722 tok", "raw request user option label missing: " + (reqSelect0 && reqSelect0.props.options[2].label));
    assert(reqSelect0 && reqSelect0.props.options[3].label === "#3 \u00b7 assistant \u00b7 shell result \u00b7 850 tok", "raw request assistant tool option label missing: " + (reqSelect0 && reqSelect0.props.options[3].label));
    assert(reqSelect0 && reqSelect0.props.options[4].label === "#4 \u00b7 assistant \u00b7 Assistant reply \u00b7 300 tok", "raw request newest option label missing: " + (reqSelect0 && reqSelect0.props.options[4].label));
    var reqToolbar0 = collectUi(reqCard0, "row", []).filter(function (n) { return n.props && n.props.key === "raw-request-toolbar"; })[0];
    assert(reqToolbar0 && findSelectIn(reqToolbar0) && findButtonByKey(reqToolbar0, "raw-request-copy") && !findButtonByKey(reqToolbar0, "raw-request-toggle-full"), "raw request toolbar should hold the part selector and Copy JSON only for short parts");
    var reqTexts0 = collectTexts(reqCard0);
    var reqModelAt = reqTexts0.indexOf("opencode/deepseek-v4.1-flash-free");
    var reqSummaryAt = reqTexts0.indexOf("through seq 42 \u00b7 live \u00b7 prompt 156,137 tok");
    var reqMetaAt = reqTexts0.indexOf("#4 \u00b7 assistant \u00b7 chat \u00b7 1,200\u00a0chars \u00b7 300\u00a0tok \u00b7 offset\u00a08,843");
    assert(reqModelAt >= 0, "raw request model line missing: " + reqTexts0.join(" | "));
    assert(reqSummaryAt >= 0, "raw request summary missing: " + reqTexts0.join(" | "));
    assert(reqMetaAt >= 0, "raw request selected-part metadata missing: " + reqTexts0.join(" | "));
    assert(reqModelAt < reqSummaryAt && reqSummaryAt < reqMetaAt, "raw request model, summary, and metadata should stack in order");
    assert(reqTexts0.indexOf("#4 \u00b7 assistant \u00b7 assistant \u00b7 chat \u00b7 1,200 chars \u00b7 300 tok \u00b7 offset 8,843") < 0, "raw request metadata should not repeat the role when it matches the wire label");
    assert(reqTexts0.indexOf("1,200 chars") < 0 && reqTexts0.indexOf("300 tok") < 0 && reqTexts0.indexOf("offset 8,843") < 0, "raw request metadata should keep value+unit pairs on one line with non-breaking spaces");
    var reqMeta0 = collectUi(reqCard0, "text", []).filter(function (n) { return n.props && n.props.key === "raw-request-meta"; })[0];
    assert(reqMeta0 && reqMeta0.props.wrap === true && !reqMeta0.props.noWrap && !reqMeta0.props.truncate, "raw request metadata should wrap instead of truncating");
    assert(!findButtonByKey(reqCard0, "raw-request-prompt"), "message parts should not show a prompt-text button");
    var reqCode0 = collectUi(reqCard0, "code", [])[0];
    assert(reqCode0 && reqCode0.props.language === "json" && reqCode0.props.maxLines === 18, "raw request JSON block settings missing");
    assert(reqCode0 && reqCode0.props.content.indexOf('"text": "Done."') >= 0 && reqCode0.props.content.indexOf('"type": "text"') >= 0, "raw request should resolve the newest message part from the timing page");
    var reqMsgCalls = resourceCalls.filter(function (c) { return c.path.indexOf("/message") >= 0; });
    assert(reqMsgCalls.every(function (c) { return c.path === timingPath || c.path === callsPath || c.path === callsOlderPath; }), "raw request should reuse the timing page for message bodies");
    assert(resourceCalls.filter(function (c) { return c.path === rawPromptPath; }).length === 0, "prompt text should not be requested before Show prompt text");
    var reqRawCalls = resourceCalls.filter(function (c) { return c.path === rawRequestPath; });
    assert(reqRawCalls.length > 0 && reqRawCalls.every(function (c) { return c.items === false && c.version === sid + ":idle:msg_test0000000000000000000::0"; }), "raw request resource version/mode mismatch, got " + (reqRawCalls[0] && reqRawCalls[0].version));

    // System part: index only until Show prompt text loads includePrompt=true.
    var reqBeforeSelect = fireCount;
    reqSelect0.props.onChange({ value: "0" });
    assert(fireCount === reqBeforeSelect + 1, "raw request select did not fire signal");
    var reqSystemTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var reqSystemCard = findCard(reqSystemTree, "raw-request");
    var reqSystemSelect = collectUi(reqSystemCard, "select", [])[0];
    assert(reqSystemSelect && reqSystemSelect.props.value === "0", "raw request select did not switch to the system part");
    var reqSystemCode = collectUi(reqSystemCard, "code", [])[0];
    assert(reqSystemCode && reqSystemCode.props.content.indexOf('"slot": "system"') >= 0 && reqSystemCode.props.content.indexOf("You are OpenCode") < 0, "raw request system part should show index metadata without prompt text");
    var reqSystemTexts = collectTexts(reqSystemCard);
    assert(reqSystemTexts.some(function (t) { return t.indexOf("Prompt text not loaded.") === 0; }), "raw request prompt-not-loaded note missing");
    assert(reqSystemTexts.indexOf("#0 \u00b7 system \u00b7 base \u00b7 4,200\u00a0chars \u00b7 1,250\u00a0tok \u00b7 offset\u00a00") >= 0, "raw request system metadata missing: " + reqSystemTexts.join(" | "));
    assert(reqSystemTexts.indexOf("#0 \u00b7 system \u00b7 system \u00b7 base \u00b7 4,200 chars \u00b7 1,250 tok \u00b7 offset 0") < 0, "raw request system metadata should not duplicate the role");
    assert(reqSystemTexts.indexOf("4,200 chars") < 0 && reqSystemTexts.indexOf("1,250 tok") < 0 && reqSystemTexts.indexOf("offset 0") < 0, "raw request system metadata should use non-breaking spaces");
    var reqSystemMeta = collectUi(reqSystemCard, "text", []).filter(function (n) { return n.props && n.props.key === "raw-request-meta"; })[0];
    assert(reqSystemMeta && reqSystemMeta.props.wrap === true && !reqSystemMeta.props.noWrap && !reqSystemMeta.props.truncate, "raw request system metadata should wrap beside the prompt button");
    var reqShowPrompt = findButtonByKey(reqSystemCard, "raw-request-prompt");
    assert(reqShowPrompt && reqShowPrompt.props.text === "Show prompt text", "Show prompt text button missing for system part");
    assert(resourceCalls.filter(function (c) { return c.path === rawPromptPath; }).length === 0, "prompt text should stay unrequested while collapsed");
    var reqPromptFire = fireCount;
    reqShowPrompt.props.onPress();
    assert(fireCount === reqPromptFire + 1, "Show prompt text did not fire signal");
    var reqPromptTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var reqPromptCard = findCard(reqPromptTree, "raw-request");
    var reqPromptCode = collectUi(reqPromptCard, "code", [])[0];
    assert(reqPromptCode && reqPromptCode.props.content.indexOf('"text": "You are OpenCode, the coding agent."') >= 0, "prompt text should appear verbatim after Show prompt text");
    assert(!collectTexts(reqPromptCard).some(function (t) { return t.indexOf("Prompt text not loaded.") === 0; }), "prompt-not-loaded note should clear after loading text");
    var reqPromptCalls = resourceCalls.filter(function (c) { return c.path === rawPromptPath; });
    assert(reqPromptCalls.length === 1 && reqPromptCalls[0].items === false && reqPromptCalls[0].version === sid + ":idle:msg_test0000000000000000000::0", "includePrompt resource should be requested once with the timing version");
    var reqHidePrompt = findButtonByKey(reqPromptCard, "raw-request-prompt");
    assert(reqHidePrompt && reqHidePrompt.props.text === "Hide prompt text", "Hide prompt text button missing after loading");
    copiedTexts.length = 0;
    toasts.length = 0;
    findButtonByKey(reqPromptCard, "raw-request-copy").props.onPress();
    assert(copiedTexts.length === 1 && copiedTexts[0].indexOf("You are OpenCode, the coding agent.") >= 0 && copiedTexts[0].charAt(copiedTexts[0].length - 1) === "}", "raw request Copy JSON should copy the selected part");
    assert(toasts.length === 1 && toasts[0].title === "Copied JSON" && toasts[0].description.indexOf("Part #0") === 0 && toasts[0].description.indexOf("chars") > 0, "raw request Copy JSON toast missing");

    // Tools part while prompt text is loaded, then Hide prompt text stops the extra request.
    collectUi(reqPromptCard, "select", [])[0].props.onChange({ value: "1" });
    var reqToolsTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var reqToolsCard = findCard(reqToolsTree, "raw-request");
    var reqToolsCode = collectUi(reqToolsCard, "code", [])[0];
    assert(reqToolsCode && reqToolsCode.props.content.indexOf('"slot": "tools"') >= 0 && reqToolsCode.props.content.indexOf("shell") >= 0, "tools part should include verbatim tool definitions");
    var reqPromptCallsBeforeHide = resourceCalls.filter(function (c) { return c.path === rawPromptPath; }).length;
    findButtonByKey(reqToolsCard, "raw-request-prompt").props.onPress();
    var reqHiddenTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var reqHiddenCard = findCard(reqHiddenTree, "raw-request");
    assert(resourceCalls.filter(function (c) { return c.path === rawPromptPath; }).length === reqPromptCallsBeforeHide, "Hide prompt text should stop requesting includePrompt");
    var reqHiddenCode = collectUi(reqHiddenCard, "code", [])[0];
    assert(reqHiddenCode && reqHiddenCode.props.content.indexOf("shell") < 0 && collectTexts(reqHiddenCard).some(function (t) { return t.indexOf("Prompt text not loaded.") === 0; }), "hiding prompt text should restore the metadata-only view");
    assert(findButtonByKey(reqHiddenCard, "raw-request-prompt").props.text === "Show prompt text", "prompt button should return to Show prompt text");

    // Message parts: tool part by partID, whole message by messageID, and part by index.
    collectUi(reqHiddenCard, "select", [])[0].props.onChange({ value: "3" });
    var reqToolPartTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var reqToolPartCard = findCard(reqToolPartTree, "raw-request");
    var reqToolPartCode = collectUi(reqToolPartCard, "code", [])[0];
    assert(reqToolPartCode && reqToolPartCode.props.content.indexOf('"id": "tool_test_1"') >= 0 && reqToolPartCode.props.content.indexOf('"name": "shell"') >= 0 && reqToolPartCode.props.content.indexOf('"type": "tool"') >= 0, "raw request should resolve a message part by partID");
    collectUi(reqToolPartCard, "select", [])[0].props.onChange({ value: "2" });
    var reqWholeMsgTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var reqWholeMsgCard = findCard(reqWholeMsgTree, "raw-request");
    var reqWholeMsgCode = collectUi(reqWholeMsgCard, "code", [])[0];
    assert(reqWholeMsgCode && reqWholeMsgCode.props.content.indexOf('"id": "msg_user_latest"') >= 0 && reqWholeMsgCode.props.content.indexOf('"text": "Run the checks"') >= 0, "raw request should resolve a whole message by messageID");
    assert(!collectTexts(reqWholeMsgCard).some(function (t) { return t.indexOf("body not loaded") >= 0; }), "resolved message should not show a body-not-loaded note");

    // Truncation/display ceiling/copy reuse the Raw responses behavior.
    var reqPromptFixture = fixtures[rawPromptPath];
    var reqSavedPromptData = reqPromptFixture.data;
    var reqHugePromptData = JSON.parse(JSON.stringify(reqSavedPromptData));
    reqHugePromptData.parts[0].text = new Array(30001).join("z");
    reqPromptFixture.data = reqHugePromptData;
    collectUi(reqWholeMsgCard, "select", [])[0].props.onChange({ value: "0" });
    var reqBeforePromptTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    findButtonByKey(findCard(reqBeforePromptTree, "raw-request"), "raw-request-prompt").props.onPress();
    var reqCappedTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var reqCappedCard = findCard(reqCappedTree, "raw-request");
    var reqCappedCode = collectUi(reqCappedCard, "code", [])[0];
    assert(reqCappedCode && reqCappedCode.props.content.length === 24000, "raw request JSON should be capped at 24,000 chars, got " + (reqCappedCode && reqCappedCode.props.content.length));
    assert(collectTexts(reqCappedCard).some(function (t) { return /^Showing first 24,000 of [\d,]+ chars \([\d,]+ hidden; JSON truncated\)\.$/.test(t); }), "raw request truncation note missing");
    var reqCappedToolbar = collectUi(reqCappedCard, "row", []).filter(function (n) { return n.props && n.props.key === "raw-request-toolbar"; })[0];
    assert(reqCappedToolbar && findButtonByKey(reqCappedToolbar, "raw-request-toggle-full") && findButtonByKey(reqCappedToolbar, "raw-request-copy"), "raw request Show full and Copy JSON should share the selector row");
    findButtonByKey(reqCappedCard, "raw-request-toggle-full").props.onPress();
    var reqFullTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var reqFullCard = findCard(reqFullTree, "raw-request");
    var reqFullCode = collectUi(reqFullCard, "code", [])[0];
    var reqFullExpected = JSON.stringify(reqHugePromptData.parts[0], null, 2).length;
    assert(reqFullCode && reqFullCode.props.content.length === reqFullExpected, "raw request Show full should render the complete part, got " + (reqFullCode && reqFullCode.props.content.length) + " expected " + reqFullExpected);
    assert(collectTexts(reqFullCard).indexOf("Showing full JSON (" + String(reqFullExpected).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " chars).") >= 0, "raw request full-view note missing");
    copiedTexts.length = 0;
    toasts.length = 0;
    findButtonByKey(reqFullCard, "raw-request-copy").props.onPress();
    assert(copiedTexts.length === 1 && copiedTexts[0].length > 30000 && copiedTexts[0].charAt(copiedTexts[0].length - 1) === "}", "raw request Copy JSON should bypass the display cap");
    assert(toasts.length === 1 && toasts[0].description.indexOf("Part #0") === 0, "raw request capped Copy JSON toast missing");
    findButtonByKey(reqFullCard, "raw-request-toggle-full").props.onPress();
    var reqLessTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(collectUi(findCard(reqLessTree, "raw-request"), "code", [])[0].props.content.length === 24000, "raw request Show less should restore the capped view");
    reqPromptFixture.data = reqSavedPromptData;

    // Request signature change resets selection, expansion, and prompt text.
    var reqIndexFixture = fixtures[rawRequestPath];
    var reqSavedIndexData = reqIndexFixture.data;
    var reqResetTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var reqResetCard = findCard(reqResetTree, "raw-request");
    var reqResetSelect = collectUi(reqResetCard, "select", [])[0];
    assert(reqResetSelect && reqResetSelect.props.value === "0" && findButtonByKey(reqResetCard, "raw-request-prompt").props.text === "Hide prompt text", "raw request state before signature reset unexpected");
    var reqChangedIndex = JSON.parse(JSON.stringify(reqSavedIndexData));
    reqChangedIndex.throughSeq = 43;
    reqIndexFixture.data = reqChangedIndex;
    var reqSigTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var reqSigCard = findCard(reqSigTree, "raw-request");
    var reqSigSelect = collectUi(reqSigCard, "select", [])[0];
    assert(reqSigSelect && reqSigSelect.props.value === "4" && !findButtonByKey(reqSigCard, "raw-request-prompt"), "request signature change should reset selection to newest and clear prompt text");
    var reqSigTexts = collectTexts(reqSigCard);
    assert(reqSigTexts.indexOf("opencode/deepseek-v4.1-flash-free") >= 0 && reqSigTexts.indexOf("through seq 43 \u00b7 live \u00b7 prompt 156,137 tok") >= 0, "raw request model/summary should update after signature change: " + reqSigTexts.join(" | "));
    reqIndexFixture.data = reqSavedIndexData;
    var reqRestoredTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(collectUi(findCard(reqRestoredTree, "raw-request"), "select", [])[0].props.value === "4", "raw request should stay on the newest part after restoring the fixture");

    // Empty raw request context.
    var reqEmptyData = JSON.parse(JSON.stringify(reqSavedIndexData));
    reqEmptyData.parts = [];
    reqIndexFixture.data = reqEmptyData;
    var reqEmptyTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(collectTexts(reqEmptyTree).indexOf("No request context yet.") >= 0, "empty raw request placeholder missing");
    reqIndexFixture.data = reqSavedIndexData;
    copiedTexts.length = 0;
    toasts.length = 0;
    captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });

    // Refresh button should bump tick and fire signal; resource paths should include new version.
    var refreshBtn = allNodes.filter(function (n) { return n.__ui === "button" && n.props && n.props.text === "Refresh"; })[0];
    assert(refreshBtn && typeof refreshBtn.props.onPress === "function", "refresh button handler missing");
    var beforeCalls = resourceCalls.length;
    refreshBtn.props.onPress();
    assert(fireCount >= 1, "refresh did not fire signal");
    captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(resourceCalls.length > beforeCalls, "resources not re-requested");
    var refreshCalls = resourceCalls.slice(beforeCalls);
    assert(refreshCalls.every(function (c) { return c.version.indexOf(":1") >= 0 || c.path === callsOlderPath; }), "refresh tick not in versions: " + refreshCalls.map(function (c) { return c.path + "@" + c.version; }).join(", "));
    var refreshedTimingCalls = resourceCalls.filter(function (c) { return c.path === timingPath && c.version === sid + ":idle:msg_test0000000000000000000::1"; });
    assert(refreshedTimingCalls.length === 1, "refresh did not re-key the timing resource");
    var refreshedRawRequest = resourceCalls.filter(function (c) { return c.path === rawRequestPath && c.version === sid + ":idle:msg_test0000000000000000000::1"; });
    assert(refreshedRawRequest.length === 1, "refresh did not re-key the raw request resource");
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
    assert(loadingTexts.indexOf("Raw request") >= 0, "raw request card missing in loading state");
    assert(loadingTexts.indexOf("Tool Timing") >= 0, "tool timing card missing in loading state");

    window.__resourceMode = "error";
    var errorTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var errorTexts = collectTexts(errorTree);
    assert(errorTexts.filter(function (t) { return t.indexOf("Could not load: synthetic failure") === 0; }).length >= 6, "error placeholders missing");
    assert(errorTexts.indexOf("Raw responses") >= 0, "raw responses card missing in error state");
    assert(errorTexts.indexOf("Raw request") >= 0, "raw request card missing in error state");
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
    var busyRawRequestCalls = resourceCalls.slice(busyBefore).filter(function (c) { return c.path === rawRequestPath; });
    assert(busyRawRequestCalls.length === 1 && busyRawRequestCalls[0].version === sid + ":busy:msg_test0000000000000000000::1", "busy raw request version not used, got " + (busyRawRequestCalls[0] && busyRawRequestCalls[0].version));
    assert(busyTexts.some(function (t) { return t.indexOf("Turn in progress \u2014 request context updates when it finishes") === 0; }), "raw request busy note missing");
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
    var truncatedRawSelect = findSelectIn(findCard(truncatedTree, "raw"));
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
    var rawCappedCard = findCard(rawCappedTree, "raw");
    var rawCappedCode = collectUi(rawCappedCard, "code", [])[0];
    var rawCappedTexts = collectTexts(rawCappedCard);
    assert(rawCappedCode && rawCappedCode.props.content.length === 24000, "raw JSON should be capped at 24,000 chars, got " + (rawCappedCode && rawCappedCode.props.content.length));
    var rawCappedSelect = findSelectIn(rawCappedCard);
    assert(rawCappedSelect && rawCappedSelect.props.value === "0" && rawCappedSelect.props.options.length === 1, "raw capped step select missing");
    assert(rawCappedTexts.some(function (t) { return /^Showing first 24,000 of [\d,]+ chars \([\d,]+ hidden; JSON truncated\)\.$/.test(t); }), "raw JSON truncation note missing: " + rawCappedTexts.join(" | "));
    var cappedToolbar = collectUi(rawCappedCard, "row", []).filter(function (n) { return n.props && n.props.key === "raw-toolbar"; })[0];
    assert(cappedToolbar && findSelectIn(cappedToolbar) && findButtonIn(cappedToolbar, "Show full") && findButtonIn(cappedToolbar, "Copy JSON"), "step selector, Show full, and Copy JSON should share the raw toolbar row");
    var showFullBtn = findButtonIn(rawCappedCard, "Show full");
    assert(showFullBtn && typeof showFullBtn.props.onPress === "function", "Show full button missing for capped JSON");
    var copyBtn = findButtonIn(rawCappedCard, "Copy JSON");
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
    var rawFullCard = findCard(rawFullTree, "raw");
    var rawFullCode = collectUi(rawFullCard, "code", [])[0];
    var rawFullTexts = collectTexts(rawFullCard);
    var rawFullExpected = JSON.stringify(hugeRawStep, null, 2).length;
    assert(rawFullCode && rawFullCode.props.content.length === rawFullExpected, "Show full should render the complete step, got " + (rawFullCode && rawFullCode.props.content.length) + " expected " + rawFullExpected);
    assert(rawFullTexts.indexOf("Showing full JSON (" + String(rawFullExpected).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " chars).") >= 0, "full-view note missing: " + rawFullTexts.join(" | "));
    assert(!rawFullTexts.some(function (t) { return t.indexOf("JSON truncated") > 0; }), "full view should not show the truncated note");
    assert(findButtonIn(rawFullCard, "Show less") && !findButtonIn(rawFullCard, "Show full"), "Show full should toggle to Show less");
    assert(findButtonIn(rawFullCard, "Copy JSON"), "Copy JSON button missing in full view");
    findButtonIn(rawFullCard, "Show less").props.onPress();
    var rawCappedAgain = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    assert(collectUi(findCard(rawCappedAgain, "raw"), "code", [])[0].props.content.length === 24000, "Show less did not restore the 24,000-char view");

    // Ceiling: Show full stops at 500,000 chars; Copy JSON still copies everything.
    var hugeCeilingStep = JSON.parse(JSON.stringify(savedTimingData.filter(function (m) { return m.id === "msg_step_final"; })[0]));
    hugeCeilingStep.content = [{ type: "text", text: new Array(520001).join("y") }];
    timingFixture.data = [hugeCeilingStep];
    var ceilingCappedTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var ceilingCappedCard = findCard(ceilingCappedTree, "raw");
    assert(collectUi(ceilingCappedCard, "code", [])[0].props.content.length === 24000, "new step should reset to the capped view");
    findButtonIn(ceilingCappedCard, "Show full").props.onPress();
    var ceilingFullTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var ceilingFullCard = findCard(ceilingFullTree, "raw");
    var ceilingFullCode = collectUi(ceilingFullCard, "code", [])[0];
    var ceilingFullTexts = collectTexts(ceilingFullCard);
    assert(ceilingFullCode && ceilingFullCode.props.content.length === 500000, "Show full should stop at the 500,000-char display limit, got " + (ceilingFullCode && ceilingFullCode.props.content.length));
    assert(ceilingFullTexts.some(function (t) { return t.indexOf("Showing first 500,000 of ") === 0 && t.indexOf("500,000-char display limit") > 0 && t.indexOf("Copy JSON") > 0; }), "display-ceiling note missing: " + ceilingFullTexts.join(" | "));
    copiedTexts.length = 0;
    findButtonIn(ceilingFullCard, "Copy JSON").props.onPress();
    assert(copiedTexts.length === 1 && copiedTexts[0].length > 520000, "Copy JSON should bypass the 500,000-char display limit, got length " + (copiedTexts[0] && copiedTexts[0].length));
    findButtonIn(ceilingFullCard, "Show less").props.onPress();
    captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    timingFixture.data = savedTimingData;
    var rawResetTree = captured.panel.render(mockView, { sessionId: sid, directory: "C:/tmp", active: true, placement: "side" });
    var rawResetCard = findCard(rawResetTree, "raw");
    assert(!findButtonIn(rawResetCard, "Show full") && findButtonIn(rawResetCard, "Copy JSON"), "restored short step should hide Show full and keep Copy JSON");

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
