// Sanitized fixtures shaped like OpenCode's session APIs.
// Session IDs, directories, titles, and message item content were removed.
window.__fixtures = {
  "/api/experimental/session/ses_test0000000000000000000/context/usage?topItems=1": {
    data: {
      sessionID: "ses_test0000000000000000000",
      compacted: true,
      compactionCount: 1,
      estimatedTotal: 157228,
      window: {
        measured: 156137,
        limit: 200000,
        compactionTrigger: 192000,
        reserve: 8000,
        lastOutput: 6676,
        lastReasoning: 3646,
        model: { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" }
      },
      cache: {
        last: { input: 489, cacheRead: 155648, cacheWrite: 0 },
        session: { input: 116453, cacheRead: 2872832, cacheWrite: 0 },
        misses: 0
      },
      buckets: [
        { id: "shell", tokens: 77014, count: 45 },
        { id: "reasoning", tokens: 30287, count: 26 },
        { id: "codemode", tokens: 23748, count: 4 },
        { id: "compaction", tokens: 17153, count: 1 },
        { id: "cm_catalog", tokens: 6021, count: 2 },
        { id: "agents_global", tokens: 1250, count: 1 },
        { id: "chat", tokens: 722, count: 2 },
        { id: "baseline", tokens: 592, count: 5 },
        { id: "skills", tokens: 388, count: 1 },
        { id: "mcp", tokens: 53, count: 1 }
      ]
    }
  },
  "/api/session/ses_test0000000000000000000": {
    data: {
      id: "ses_test0000000000000000000",
      model: { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" },
      cost: 0,
      tokens: {
        input: 393217,
        output: 39992,
        reasoning: 66391,
        cache: { read: 8410368, write: 0 }
      }
    }
  },
  "/api/session/ses_test0000000000000000000/message?order=desc&limit=100": {
    data: (function () {
      var b = 1800000000000;
      var model = { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" };
      function tool(id, name, created, ran, completed) {
        return {
          type: "tool",
          id: id,
          name: name,
          executed: true,
          state: { status: "completed", input: {}, content: [{ type: "text", text: "ok" }] },
          time: { created: created, ran: ran, completed: completed },
        };
      }
      // Newest first, as returned by order=desc. One closed V2 turn is bounded
      // by two idle markers: two timed steps (one with two tools, 800ms TTFT,
      // 80 tok/s) around one failed step, from the prompt at `b` to the final
      // step completed at `b + 7640`. Older messages must not affect the turn.
      return [
        { id: "msg_idle_latest", time: { created: b + 7650 }, type: "idle", outcome: "succeeded" },
        {
          id: "msg_step_final",
          time: { created: b + 4620, firstToken: b + 5620, streamed: b + 7620, completed: b + 7640 },
          type: "assistant",
          agent: "plan",
          model: model,
          cost: 0,
          finish: "stop",
          tokens: { input: 1000, output: 200, reasoning: 0, cache: { read: 5000, write: 0 } },
          content: [{ type: "text", text: "Done." }],
        },
        {
          id: "msg_step_failed",
          time: { created: b + 3840, completed: b + 4600 },
          type: "assistant",
          agent: "plan",
          model: model,
          cost: 0,
          finish: "error",
          error: { type: "provider", message: "Rate limited", status: 429 },
          content: [],
        },
        {
          id: "msg_step_tools",
          time: { created: b + 20, firstToken: b + 820, streamed: b + 2820, completed: b + 3820 },
          type: "assistant",
          agent: "plan",
          model: model,
          cost: 0,
          finish: "tool-calls",
          tokens: { input: 1000, output: 120, reasoning: 40, cache: { read: 5000, write: 0 } },
          content: [
            { type: "reasoning", text: "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", time: { created: b + 825, completed: b + 2000 } },
            tool("tool_test_1", "shell", b + 2100, b + 2822, b + 3400),
            tool("tool_test_2", "read", b + 2110, b + 2823, b + 3820),
          ],
        },
        { id: "msg_user_latest", time: { created: b }, type: "user", text: "Run the checks" },
        { id: "msg_idle_previous", time: { created: b - 5000 }, type: "idle", outcome: "succeeded" },
        {
          id: "msg_old_assistant",
          time: { created: b - 20000, firstToken: b - 19000, streamed: b - 8000, completed: b - 5500 },
          type: "assistant",
          agent: "plan",
          model: model,
          cost: 0,
          finish: "stop",
          tokens: { input: 900, output: 9000, reasoning: 0, cache: { read: 0, write: 0 } },
          content: [{ type: "text", text: "Earlier answer." }],
        },
        { id: "msg_old_user", time: { created: b - 21000 }, type: "user", text: "Earlier prompt" },
      ];
    })(),
    cursor: { previous: "cursor_test_previous", next: "cursor_test_next" },
  },
  // Assistant-only pages followed by Model calls (newest first, then one older
  // cursor page): 3 deepseek default calls (1 failed 429), 2 flint default
  // calls, and 1 deepseek #high call in the current session.
  "/api/session/ses_test0000000000000000000/message?order=desc&limit=200&type=assistant": {
    data: [
      { id: "call_step_final", type: "assistant", model: { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" }, finish: "stop" },
      { id: "call_step_failed", type: "assistant", model: { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" }, finish: "error", error: { type: "provider", message: "Rate limited", status: 429 } },
      { id: "call_step_tools", type: "assistant", model: { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" }, finish: "tool-calls" },
    ],
    cursor: { next: "cursor_calls_older" },
  },
  "/api/session/ses_test0000000000000000000/message?limit=200&type=assistant&cursor=cursor_calls_older": {
    data: [
      { id: "call_old_flint_1", type: "assistant", model: { id: "flint-v1.1-free", providerID: "opencode", variant: "default" }, finish: "stop" },
      { id: "call_old_deepseek_high", type: "assistant", model: { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "high" }, finish: "stop" },
      { id: "call_old_flint_2", type: "assistant", model: { id: "flint-v1.1-free", providerID: "opencode", variant: "default" }, finish: "tool-calls" },
    ],
    cursor: {},
  },
  // Raw request context index (experimental context/raw). The plain call omits
  // prompt text; the includePrompt=true call returns the same parts with
  // verbatim system/tool text. Message parts stay lazy and resolve from the
  // timing message page.
  "/api/experimental/session/ses_test0000000000000000000/context/raw": {
    data: (function () {
      var model = { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" };
      return {
        sessionID: "ses_test0000000000000000000",
        throughSeq: 42,
        source: "live",
        model: model,
        measuredPrompt: 156137,
        parts: [
          { index: 0, slot: "system", wire: "system", role: "system", category: "base", title: "Base prompt", chars: 4200, tokens: 1250, offsetTokens: 0 },
          { index: 1, slot: "tools", wire: "tools", role: "system", category: "tools", title: "Tool definitions", chars: 24100, tokens: 6021, offsetTokens: 1250 },
          { index: 2, slot: "messages", wire: "user", role: "user", category: "chat", title: "User prompt", chars: 2890, tokens: 722, offsetTokens: 7271, ref: { messageID: "msg_user_latest", kind: "message" } },
          { index: 3, slot: "messages", wire: "assistant", role: "assistant", category: "shell", title: "shell result", chars: 3400, tokens: 850, offsetTokens: 7993, ref: { messageID: "msg_step_tools", partID: "tool_test_1", kind: "part" } },
          { index: 4, slot: "messages", wire: "assistant", role: "assistant", category: "chat", title: "Assistant reply", chars: 1200, tokens: 300, offsetTokens: 8843, ref: { messageID: "msg_step_final", index: 0, kind: "part" } },
        ],
      };
    })(),
  },
  "/api/experimental/session/ses_test0000000000000000000/context/raw?includePrompt=true": {
    data: (function () {
      var model = { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" };
      return {
        sessionID: "ses_test0000000000000000000",
        throughSeq: 42,
        source: "live",
        model: model,
        measuredPrompt: 156137,
        parts: [
          { index: 0, slot: "system", wire: "system", role: "system", category: "base", title: "Base prompt", chars: 4200, tokens: 1250, offsetTokens: 0, text: "You are OpenCode, the coding agent." },
          { index: 1, slot: "tools", wire: "tools", role: "system", category: "tools", title: "Tool definitions", chars: 24100, tokens: 6021, offsetTokens: 1250, text: "{\"tools\":[{\"name\":\"shell\"}]}" },
          { index: 2, slot: "messages", wire: "user", role: "user", category: "chat", title: "User prompt", chars: 2890, tokens: 722, offsetTokens: 7271, ref: { messageID: "msg_user_latest", kind: "message" } },
          { index: 3, slot: "messages", wire: "assistant", role: "assistant", category: "shell", title: "shell result", chars: 3400, tokens: 850, offsetTokens: 7993, ref: { messageID: "msg_step_tools", partID: "tool_test_1", kind: "part" } },
          { index: 4, slot: "messages", wire: "assistant", role: "assistant", category: "chat", title: "Assistant reply", chars: 1200, tokens: 300, offsetTokens: 8843, ref: { messageID: "msg_step_final", index: 0, kind: "part" } },
        ],
      };
    })(),
  },
  "/api/experimental/session/stats?tools=detail": {
    data: {
      sessions: 17,
      subagents: 3,
      prompts: 200,
      steps: 791,
      tokens: {
        input: 2631939,
        output: 442398,
        reasoning: 282117,
        cache: { read: 41471217, write: 0 }
      },
      cost: 0,
      tools: {
        mode: "detail",
        totals: { calls: 370, succeeded: 365, failed: 3, unfinished: 2 },
        usage: [
          { name: "shell", calls: 120, succeeded: 118, failed: 1, unfinished: 1, durationP50: 666 },
          { name: "read", calls: 80, succeeded: 80, failed: 0, unfinished: 0, durationP50: 11 },
          { name: "mcp__very_long_tool_name_here", calls: 60, succeeded: 59, failed: 0, unfinished: 1 },
          { name: "write", calls: 50, succeeded: 48, failed: 2, unfinished: 0, durationP50: 12.5 },
          { name: "edit", calls: 40, succeeded: 40, failed: 0, unfinished: 0, durationP50: 46 },
          { name: "websearch", calls: 12, succeeded: 12, failed: 0, unfinished: 0, durationP50: 3129 },
          { name: "question", calls: 7, succeeded: 7, failed: 0, unfinished: 0, durationP50: 46044 },
          { name: "subagent", calls: 1, succeeded: 1, failed: 0, unfinished: 0, durationP50: 25 }
        ]
      },
      activeDays: 7,
      streak: 3,
      activity: [
        { date: "2026-12-19", steps: 88 },
        { date: "2026-12-20", steps: 51 },
        { date: "2026-12-23", steps: 242 },
        { date: "2026-12-24", steps: 23 },
        { date: "2026-12-26", steps: 94 },
        { date: "2026-12-27", steps: 107 },
        { date: "2026-12-28", steps: 186 }
      ],
      models: [
        { model: { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "default" }, steps: 499, tokens: { input: 1697797, output: 207654, reasoning: 269866, cache: { read: 36016512, write: 0 } }, cost: 0 },
        { model: { id: "flint-v1.1-free", providerID: "opencode", variant: "default" }, steps: 36, tokens: { input: 341749, output: 48979, reasoning: 0, cache: { read: 1704960, write: 0 } }, cost: 0 },
        { model: { id: "qwen3-14b", providerID: "llamacpp", variant: "medium" }, steps: 144, tokens: { input: 256149, output: 95356, reasoning: 0, cache: { read: 1716519, write: 0 } }, cost: 0 },
        { model: { id: "deepseek-v4.1-flash-free", providerID: "opencode", variant: "high" }, steps: 23, tokens: { input: 135823, output: 7704, reasoning: 9611, cache: { read: 1318656, write: 0 } }, cost: 0 },
        { model: { id: "qwen4-35b", providerID: "llamacpp", variant: "high" }, steps: 59, tokens: { input: 150976, output: 70704, reasoning: 0, cache: { read: 469642, write: 0 } }, cost: 0 },
        { model: { id: "qwen4-35b", providerID: "llamacpp", variant: "low" }, steps: 20, tokens: { input: 17847, output: 9855, reasoning: 0, cache: { read: 196174, write: 0 } }, cost: 0 },
        { model: { id: "big-pickle", providerID: "opencode", variant: "default" }, steps: 4, tokens: { input: 25475, output: 568, reasoning: 2640, cache: { read: 39424, write: 0 } }, cost: 0 },
        { model: { id: "qwen3-14b", providerID: "llamacpp", variant: "default" }, steps: 5, tokens: { input: 6123, output: 1578, reasoning: 0, cache: { read: 9330, write: 0 } }, cost: 0 },
        { model: { id: "qwen4-35b", providerID: "llamacpp", variant: "medium" }, steps: 1, tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } }, cost: 0 }
      ]
    }
  }
};
