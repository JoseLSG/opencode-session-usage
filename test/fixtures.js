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
  "/api/experimental/session/stats": {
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
        mode: "summary",
        totals: { calls: 855, succeeded: 837, failed: 17, unfinished: 1 }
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
