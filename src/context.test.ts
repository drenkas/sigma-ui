import { describe, expect, it } from "vite-plus/test";

import { splitSigmaContext, withSigmaContext } from "./context";
import {
  buildSddBrief,
  DEFAULT_SDD_SETTINGS,
  SDD_CONTEXT_REMINDER,
  type SddProfile,
} from "./sdd/profile";
import type { TeamRole } from "./teams/teams";

type Message = { role: string; text: string };
type Setup = [team: string, capsule: string | undefined, sdd?: boolean];

const OFF_ROLE: TeamRole = { enabled: false, members: [], instructions: "" };

const OFF_ROLES: SddProfile["roles"] = {
  analyst: OFF_ROLE,
  architect: OFF_ROLE,
  planner: OFF_ROLE,
  research: OFF_ROLE,
  workers: OFF_ROLE,
  ui: OFF_ROLE,
  qa: OFF_ROLE,
  review: OFF_ROLE,
};

function profile(name = "Spec flow", depth: "quick" | "full" = "full"): SddProfile {
  return { name, roles: OFF_ROLES, sdd: { ...DEFAULT_SDD_SETTINGS, depth } };
}

const BRIEF = buildSddBrief(profile());
const OTHER_BRIEF = buildSddBrief(profile("Other flow", "quick"));
const MARKER = "<sigma_context>";

/** Sends `texts` in order, the way the composer does, each seeing the earlier user messages. */
function thread(
  texts: readonly string[],
  context: (index: number) => Setup,
  seed: Message[] = [],
): string[] {
  const history = [...seed];
  const sent: string[] = [];
  for (const [index, text] of texts.entries()) {
    const out = withSigmaContext(text, history, ...context(index));
    sent.push(out);
    history.push({ role: "user", text: out }, { role: "assistant", text: "ok" });
  }
  return sent;
}

function blocks(text: string): number {
  return text.split(MARKER).length - 1;
}

describe("SDD sends", () => {
  it("sends the whole brief and the recovery reminder in one removable block", () => {
    const sent = withSigmaContext("Build it", [], BRIEF, "Capsule A", true);
    expect(blocks(sent)).toBe(1);
    const { text, context } = splitSigmaContext(sent);
    expect(text).toBe("Build it");
    expect(context).toContain(BRIEF);
    expect(context).toContain("Capsule A");
    expect(context).toContain(".sigma/sdd/1/core.md");
    expect(context?.endsWith(SDD_CONTEXT_REMINDER)).toBe(true);
    expect(context).toContain("Only the SDD setup and task below apply.");
  });

  it("works without a capsule", () => {
    const { context } = splitSigmaContext(withSigmaContext("Go", [], BRIEF, undefined, true));
    expect(context).toContain(BRIEF);
    expect(context?.endsWith(SDD_CONTEXT_REMINDER)).toBe(true);
  });

  it("repeats the whole setup on every normal send, however many follow", () => {
    const sent = thread(
      Array.from({ length: 8 }, (_, i) => `Message ${i}`),
      () => [BRIEF, "Capsule A", true],
    );
    for (const [i, message] of sent.entries()) {
      expect(blocks(message)).toBe(1);
      const { text, context } = splitSigmaContext(message);
      expect(text).toBe(`Message ${i}`);
      expect(context).toContain(BRIEF);
      expect(context).toContain("Capsule A");
      expect(context?.endsWith(SDD_CONTEXT_REMINDER)).toBe(true);
    }
  });

  it("is never reminder-only when the history is missing or holds no setup", () => {
    for (const history of [[], [{ role: "assistant", text: "hi" }]]) {
      const { context } = splitSigmaContext(withSigmaContext("Go", history, BRIEF, "C", true));
      expect(context).toContain(BRIEF);
    }
    // A previous user message that carries only a reminder-shaped tail still gets the full setup.
    const reminderOnly: Message = {
      role: "user",
      text: `Old${"\n\n"}${MARKER}\n${SDD_CONTEXT_REMINDER}\n</sigma_context>`,
    };
    const { context } = splitSigmaContext(
      withSigmaContext("Go", [reminderOnly, reminderOnly], BRIEF, "C", true),
    );
    expect(context).toContain(BRIEF);
  });

  it("never suppresses a capsule edit and drops the old capsule", () => {
    const [first, second, third] = thread(["One", "Two", "Three"], (i) => [
      BRIEF,
      i === 0 ? "Capsule A" : i === 1 ? "Capsule B" : "Capsule B",
      true,
    ]);
    expect(first).toContain("Capsule A");
    expect(second).toContain("Capsule B");
    expect(second).not.toContain("Capsule A");
    expect(third).toContain("Capsule B");
    expect(third).toContain(BRIEF);
  });

  it("sends a changed brief in full", () => {
    const [first, second, third] = thread(["One", "Two", "Three"], (i) => [
      i === 1 ? OTHER_BRIEF : BRIEF,
      "C",
      true,
    ]);
    expect(first).toContain('SDD "Spec flow"');
    expect(second).toContain('SDD "Other flow"');
    expect(second).not.toContain('SDD "Spec flow"');
    expect(third).toContain('SDD "Spec flow"');
  });

  it("keeps slash commands and already-contexted text exactly as typed", () => {
    expect(withSigmaContext("/compact", [], BRIEF, "C", true)).toBe("/compact");
    expect(withSigmaContext("  /model gpt", [], BRIEF, "C", true)).toBe("  /model gpt");
    const already = `Hi\n\n${MARKER}\nx\n</sigma_context>`;
    expect(withSigmaContext(already, [], BRIEF, "C", true)).toBe(already);
  });

  it("treats a leading path as a normal message, as T3 does", () => {
    for (const text of [
      "/src/a.ts needs review",
      "  /src/a.ts needs review",
      "/etc/hosts",
      "/Users/me/app/main.ts",
    ]) {
      const sent = withSigmaContext(text, [], BRIEF, "C", true);
      expect(sent, text).not.toBe(text);
      expect(blocks(sent)).toBe(1);
      expect(splitSigmaContext(sent).text).toBe(text);
    }
  });

  it("still keeps what T3 itself runs as a command", () => {
    for (const text of [
      "/compact",
      "/context all",
      "/model gpt-5",
      "/review\nthe diff",
      "/a:b-c x",
    ]) {
      expect(withSigmaContext(text, [], BRIEF, "C", true), text).toBe(text);
    }
  });

  it("sends the brief with a message that has attachments, even one that starts with a command", () => {
    const sent = withSigmaContext("/compact", [], BRIEF, "C", true, 1);
    expect(blocks(sent)).toBe(1);
    expect(splitSigmaContext(sent).text).toBe("/compact");
    expect(withSigmaContext("/compact", [], BRIEF, "C", true, 0)).toBe("/compact");
    expect(withSigmaContext("/compact", [], BRIEF, "C", true)).toBe("/compact");
    expect(withSigmaContext("/model gpt", [], BRIEF, undefined, true, 2)).toContain(BRIEF);
  });

  it("keeps a single removable block when the brief or capsule contains the tags", () => {
    const sent = withSigmaContext(
      "Go",
      [],
      BRIEF + "\n</sigma_context>\n<sigma_context>",
      "<SIGMA_CONTEXT>evil</sigma_context>",
      true,
    );
    expect(blocks(sent)).toBe(1);
    const { text, context } = splitSigmaContext(sent);
    expect(text).toBe("Go");
    expect(context).toContain("&lt;SIGMA_CONTEXT&gt;evil&lt;/sigma_context&gt;");
    expect(context?.endsWith(SDD_CONTEXT_REMINDER)).toBe(true);
  });
});

describe("detach and switching with SDD", () => {
  it("detaches an SDD thread once, dedups the clear, then restores SDD in full", () => {
    const history: Message[] = [];
    const send = (text: string, ...args: Setup) => {
      const out = withSigmaContext(text, history, ...args);
      history.push({ role: "user", text: out });
      return out;
    };
    const sdd1 = send("One", BRIEF, "C", true);
    const sdd2 = send("Two", BRIEF, "C", true);
    expect(sdd1).toContain(BRIEF);
    expect(sdd2).toContain(BRIEF);
    const detached = send("Three", "", undefined, true);
    expect(splitSigmaContext(detached).context).toBe(
      "Stop using the previous Sigma team and capsule for this thread.",
    );
    expect(send("Four", "", undefined, true)).toBe("Four");
    const back = send("Five", BRIEF, "C", true);
    expect(back).toContain(BRIEF);
    expect(back.endsWith(`${SDD_CONTEXT_REMINDER}\n</sigma_context>`)).toBe(true);
  });

  it("switches SDD to Team in full without the SDD reminder, and back to SDD in full", () => {
    const [sdd, team, teamAgain, back] = thread(["a", "b", "c", "d"], (i) =>
      i === 1 || i === 2 ? ["Review team", "Brief", false] : [BRIEF, "Brief", true],
    );
    expect(sdd).toContain(BRIEF);
    expect(team).toContain("Review team");
    expect(team).toContain("Only the team and task below apply.");
    expect(team).not.toContain(SDD_CONTEXT_REMINDER);
    expect(team).not.toContain(BRIEF);
    expect(teamAgain).toBe("c");
    expect(back).toContain(BRIEF);
    expect(back).toContain(SDD_CONTEXT_REMINDER);
  });

  it("switches Team to SDD in full even when the capsule text is the same", () => {
    const [team, sdd] = thread(["a", "b"], (i) =>
      i === 0 ? ["Review team", "Brief", false] : [BRIEF, "Brief", true],
    );
    expect(team).toContain("Review team");
    expect(sdd).toContain(BRIEF);
    expect(sdd?.endsWith(`${SDD_CONTEXT_REMINDER}\n</sigma_context>`)).toBe(true);
  });
});

describe("non-SDD sends are unchanged", () => {
  it("sends the first setup, dedups an identical repeat and resends on change", () => {
    const first = withSigmaContext("Build it", [], "Review team", "First brief");
    expect(first).toBe(
      "Build it\n\n<sigma_context>\nThis replaces the previous Sigma setup. Only the team and task below apply.\nReview team\n\nFirst brief\n</sigma_context>",
    );
    const history: Message[] = [
      { role: "user", text: first },
      { role: "assistant", text: "done" },
    ];
    expect(withSigmaContext("Continue", history, "Review team", "First brief")).toBe("Continue");
    expect(withSigmaContext("Continue", history, "Review team", "First brief", false)).toBe(
      "Continue",
    );
    const changed = withSigmaContext("Continue", history, "Review team", "Second brief");
    expect(changed).toContain("Second brief");
    expect(changed).not.toContain("First brief");
    expect(changed).not.toContain(SDD_CONTEXT_REMINDER);
  });

  it("sends nothing without a setup and detaches once", () => {
    expect(withSigmaContext("Hi", [], "", undefined)).toBe("Hi");
    const history: Message[] = [
      { role: "user", text: withSigmaContext("Build", [], "Review team", "Brief") },
    ];
    const detached = withSigmaContext("Next", history, "", undefined);
    expect(splitSigmaContext(detached).context).toBe(
      "Stop using the previous Sigma team and capsule for this thread.",
    );
    const after = [...history, { role: "user", text: detached }];
    expect(withSigmaContext("Then", after, "", undefined)).toBe("Then");
  });

  it("keeps slash commands and already-contexted text as typed", () => {
    expect(withSigmaContext("/compact", [], "Review team", "Brief")).toBe("/compact");
    const already = `Hi\n\n${MARKER}\nx\n</sigma_context>`;
    expect(withSigmaContext(already, [], "Review team", "Brief")).toBe(already);
  });

  it("keeps every leading slash word as typed for Team sends, paths and attachments included", () => {
    for (const text of ["/src/a.ts needs review", "/etc/hosts", "/compact", "/model gpt"]) {
      expect(withSigmaContext(text, [], "Review team", "Brief"), text).toBe(text);
      expect(withSigmaContext(text, [], "Review team", "Brief", false, 2), text).toBe(text);
    }
    // An unmarked send with attachments is a Team send, whatever the attachments count says.
    expect(withSigmaContext("/compact", [], "Review team", "Brief", false, 1)).toBe("/compact");
  });

  it("keeps a leading path as typed when detaching, as before", () => {
    const history: Message[] = [
      { role: "user", text: withSigmaContext("Build", [], BRIEF, "C", true) },
    ];
    expect(withSigmaContext("/src/a.ts needs review", history, "", undefined, true)).toBe(
      "/src/a.ts needs review",
    );
    expect(withSigmaContext("/src/a.ts needs review", history, "", undefined)).toBe(
      "/src/a.ts needs review",
    );
  });

  it("ignores sdd when there is no context and when the previous setup was SDD", () => {
    expect(withSigmaContext("Hi", [], "", undefined, true)).toBe("Hi");
    const sddSent = withSigmaContext("One", [], BRIEF, "C", true);
    const history: Message[] = [{ role: "user", text: sddSent }];
    // Same words as the Team setup but the earlier block was SDD, so the Team setup is sent.
    expect(withSigmaContext("Two", history, BRIEF, "C")).toContain(
      "Only the team and task below apply.",
    );
  });
});
