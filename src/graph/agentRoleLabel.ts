import { msg } from "gt-react";
import type { MessageResolver } from "~/i18n/messages";

import type { SubagentRoleInfo } from "./agentGraphModel";

/** The team role a delegated child ran as, in the words the Orchestration panel uses. */
export function agentRoleLabel(info: SubagentRoleInfo | null, resolve: MessageResolver) {
  if (info === null) return null;
  const label = (() => {
    switch (info.role) {
      case "analyst":
        return resolve(msg({ context: "agent graph node, an SDD role" })`Analyst`);
      case "architect":
        return resolve(msg({ context: "agent graph node, an SDD role" })`Architect`);
      case "planner":
        return resolve(msg({ context: "agent graph node, an SDD role" })`Planner`);
      case "implementation":
        return resolve(msg({ context: "agent graph node, a team role" })`Worker`);
      case "review":
        return resolve(msg({ context: "agent graph node, a team role" })`Review`);
      case "design":
        return resolve(msg({ context: "agent graph node, a team role" })`UI`);
      case "test":
        return resolve(msg({ context: "agent graph node, a team role" })`QA`);
      case "research":
        return resolve(msg({ context: "agent graph node, a team role" })`Research`);
    }
  })();
  return info.degraded
    ? resolve(msg({ context: "agent graph node, a role that had no model" })`${{ label }} (degraded)`)
    : label;
}
