/** Also used by the graph. Keep the executable bundle off the initial render path. */
export const V2_STAGES = [
  "discovery",
  "architecture",
  "planning",
  "implementation",
  "review",
  "security",
  "live-qa",
] as const;

/** Separate from selectable roles, including the general Review pool. */
export const SECURITY_TARGET = Object.freeze({
  providerInstanceId: "claudeAgent",
  model: "claude-mythos-5-2",
});
