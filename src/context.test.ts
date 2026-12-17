import { describe, expect, it } from "vite-plus/test";

import { splitSigmaContext, withSigmaContext } from "./context";
import {
  buildSddBrief,
  DEFAULT_SDD_SETTINGS,
  SDD_CONTEXT_REMINDER,
  type SddProfile,
} from "./sdd/profile";
import { SDD_WORKSPACE_INSTRUCTIONS } from "./sdd/workspace";
import type { TeamRole } from "./teams/teams";

type Message = { role: string; text: string };
type Setup = [
  team: string,
  capsule: string | undefined,
  sdd?: boolean,
  attachments?: number,
  workspaceProject?: boolean,
  forceSddRefresh?: boolean,
];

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
const CLEARED = "Stop using the previous Sigma team and capsule for this thread.";
const SDD_ENDED = "The previous SDD setup, its reminder and its task no longer apply.";
const CLEARED_SDD = `${CLEARED} ${SDD_ENDED}`;
const PATH = "/src/a.ts needs review";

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

  it("omits the unchanged block across ordinary sends, including repeated replies", () => {
    const [first, ...later] = thread(["1", "1", "Continue", "1"], () => [BRIEF, "Capsule A", true]);
    expect(first).toContain(BRIEF);
    expect(later).toEqual(["1", "Continue", "1"]);
  });

  it("refreshes once after an intervening user compact and ignores assistant compact text", () => {
    const first = withSigmaContext("Start", [], BRIEF, "C", true);
    const [before, compact, refreshed, after] = thread(
      ["1", "  /Compact  ", "1", "1"],
      () => [BRIEF, "C", true],
      [
        { role: "user", text: first },
        { role: "assistant", text: "/compact" },
      ],
    );
    expect(before).toBe("1");
    expect(compact).toBe("  /Compact  ");
    expect(blocks(refreshed ?? "")).toBe(1);
    expect(splitSigmaContext(refreshed ?? "").context).toBe(splitSigmaContext(first).context);
    expect(after).toBe("1");
  });

  it("refreshes when the host forces it, then resumes omitting the same block", () => {
    const [first, omitted, refreshed, after] = thread(["1", "1", "1", "1"], (i) => [
      BRIEF,
      "C",
      true,
      0,
      false,
      i === 2,
    ]);
    expect(omitted).toBe("1");
    expect(refreshed).toBe(first);
    expect(after).toBe("1");
  });

  it("ignores assistant copies of the intended setup", () => {
    const first = withSigmaContext("Start", [], BRIEF, "C", true);
    expect(withSigmaContext("Go", [{ role: "assistant", text: first }], BRIEF, "C", true)).toBe(
      withSigmaContext("Go", [], BRIEF, "C", true),
    );
  });

  it("treats a compact-looking prompt with attachments as an ordinary send", () => {
    const first = withSigmaContext("Start", [], BRIEF, "C", true);
    const history = [{ role: "user", text: first }];
    expect(withSigmaContext("/compact", history, BRIEF, "C", true, 1)).toBe("/compact");
    const attached = { role: "user", text: "/compact", attachments: [{}] };
    expect(withSigmaContext("1", [...history, attached], BRIEF, "C", true)).toBe("1");
  });

  it("is never reminder-only when the history is missing or holds no setup", () => {
    for (const history of [[], [{ role: "assistant", text: "hi" }]]) {
      const { context } = splitSigmaContext(withSigmaContext("Go", history, BRIEF, "C", true));
      expect(context).toContain(BRIEF);
    }
    // A previous user message that carries only a reminder-shaped tail still gets the full setup.
    const reminderOnly: Message = {
      role: "user",
      text: `Old\n\n${MARKER}\n${SDD_CONTEXT_REMINDER}\n</sigma_context>`,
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
    expect(third).toBe("Three");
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

describe("workspace SDD sends", () => {
  it("includes the authoritative workspace rules when the task changes", () => {
    const sent = thread(["Start", PATH, "Resume"], (i) => [
      BRIEF,
      `Workspace task ${i}`,
      true,
      0,
      true,
    ]);
    for (const [i, message] of sent.entries()) {
      const { context } = splitSigmaContext(message);
      expect(blocks(message)).toBe(1);
      expect(context).toContain(
        `${BRIEF}\n\nWorkspace task ${i}\n\n${SDD_WORKSPACE_INSTRUCTIONS}\n\n${SDD_CONTEXT_REMINDER}`,
      );
      expect(context).toContain("The capsule working directory is the administrative root");
      expect(context).toContain("Workspace member order confers no primary repository");
      expect(context).toContain(
        "That is expected and does not block planning, implementation or review",
      );
      expect(context).toContain("explicit consent for this feature, repository and branch");
    }
  });

  it("refreshes on workspace mode changes and omits the unchanged workspace block", () => {
    const [plain, workspace, omitted, back] = thread(["1", "1", "1", "1"], (i) => [
      BRIEF,
      "Task",
      true,
      0,
      i === 1 || i === 2,
    ]);
    expect(workspace).toContain(SDD_WORKSPACE_INSTRUCTIONS);
    expect(omitted).toBe("1");
    expect(back).toBe(plain);
  });

  it("drops workspace rules when switching to single-checkout SDD, Team or Off", () => {
    const workspace = withSigmaContext("Start", [], BRIEF, "Task", true, 0, true);
    const history = [{ role: "user", text: workspace }];
    expect(withSigmaContext("Go", history, BRIEF, "Task", true, 0, false)).toBe(
      withSigmaContext("Go", history, BRIEF, "Task", true),
    );
    expect(withSigmaContext("Go", history, BRIEF, "Task", true)).not.toContain(
      SDD_WORKSPACE_INSTRUCTIONS,
    );
    expect(withSigmaContext("Go", history, "Team", "Task", false, 0, true)).toBe(
      withSigmaContext("Go", history, "Team", "Task"),
    );
    expect(
      splitSigmaContext(withSigmaContext("Go", history, "", undefined, false, 0, true)).context,
    ).toBe(CLEARED_SDD);
  });

  it("overrides discovery freshness and command detection only in workspace SDD", () => {
    const workspace = splitSigmaContext(
      withSigmaContext("Resume", [], BRIEF, "Task", true, 0, true),
    ).context;
    expect(workspace).toContain("Override the discovery guide and architecture-map template");
    expect(workspace).toContain("each checkout's reflects_commit");
    expect(workspace).toContain("compare the current membership and selected checkout set");
    expect(workspace).toContain(
      "Verify ancestry and committed, staged, unstaged and untracked changes separately",
    );
    expect(workspace).toContain("Override the commands.md cache and detection scope");
    expect(workspace).toContain(".sdd.json at checkouts.<checkout>.commands");
    expect(workspace).toContain(
      "Each affected checkout must independently satisfy its required gates",
    );

    const plain = splitSigmaContext(withSigmaContext("Resume", [], BRIEF, "Task", true)).context;
    expect(plain).not.toContain("Override the discovery guide");
    expect(plain).not.toContain("Override the commands.md cache");
  });

  it("preserves provider commands and applies workspace rules to sends with attachments", () => {
    expect(withSigmaContext("/compact", [], BRIEF, "Task", true, 0, true)).toBe("/compact");
    const sent = withSigmaContext("/compact", [], BRIEF, "Task", true, 1, true);
    expect(splitSigmaContext(sent).text).toBe("/compact");
    expect(splitSigmaContext(sent).context).toContain(SDD_WORKSPACE_INSTRUCTIONS);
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
    expect(sdd2).toBe("Two");
    const detached = send("Three", "", undefined, true);
    expect(splitSigmaContext(detached).context).toBe(CLEARED_SDD);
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

describe("leaving SDD with a message that looks like a command", () => {
  const afterSdd = (): Message[] => [
    { role: "user", text: withSigmaContext("Build", [], BRIEF, "C", true) },
    { role: "assistant", text: "ok" },
  ];

  it("clears SDD by name for a leading path, whether SDD is switched off or left on", () => {
    for (const sdd of [false, true]) {
      const sent = withSigmaContext(PATH, afterSdd(), "", undefined, sdd);
      expect(blocks(sent), String(sdd)).toBe(1);
      const { text, context } = splitSigmaContext(sent);
      expect(text).toBe(PATH);
      expect(context).toBe(CLEARED_SDD);
      expect(context?.startsWith("Stop using the previous Sigma team")).toBe(true);
      expect(context).toContain("SDD");
      expect(context).not.toContain(BRIEF);
    }
  });

  it("replaces SDD with Team in one block that names SDD and drops the brief", () => {
    const sent = withSigmaContext(PATH, afterSdd(), "Review team", "Brief");
    expect(blocks(sent)).toBe(1);
    const { text, context } = splitSigmaContext(sent);
    expect(text).toBe(PATH);
    expect(context).toContain("This replaces the previous Sigma setup.");
    expect(context).toContain(SDD_ENDED);
    expect(context).toContain("Only the team and task below apply.");
    expect(context).toContain("Review team");
    expect(context).not.toContain(BRIEF);
    expect(context).not.toContain(SDD_CONTEXT_REMINDER);
  });

  it("replaces SDD with a capsule alone in one block that names SDD", () => {
    const sent = withSigmaContext(PATH, afterSdd(), "", "Only capsule");
    expect(blocks(sent)).toBe(1);
    const { context } = splitSigmaContext(sent);
    expect(context).toContain(SDD_ENDED);
    expect(context).toContain("Only capsule");
    expect(context).not.toContain(BRIEF);
  });

  it("clears for attachments even when the text is a real command", () => {
    const sent = withSigmaContext("/compact", afterSdd(), "", undefined, false, 1);
    expect(blocks(sent)).toBe(1);
    expect(splitSigmaContext(sent).text).toBe("/compact");
    expect(splitSigmaContext(sent).context).toBe(CLEARED_SDD);
  });

  it("keeps real commands as typed and clears on the next normal send", () => {
    const history = afterSdd();
    for (const text of ["/compact", "  /model gpt", "/review\nthe diff"]) {
      expect(withSigmaContext(text, history, "", undefined, false), text).toBe(text);
      expect(withSigmaContext(text, history, "Review team", "Brief"), text).toBe(text);
    }
    history.push({ role: "user", text: "/compact" }, { role: "assistant", text: "ok" });
    const next = withSigmaContext("Then a question", history, "", undefined);
    expect(splitSigmaContext(next).context).toBe(CLEARED_SDD);
  });

  it("dedups the clear and the replacement after they were sent once", () => {
    const [clearOnce, clearTwice, clearPath] = thread(
      ["Just a question", "Another", PATH],
      () => ["", undefined, false],
      afterSdd(),
    );
    expect(splitSigmaContext(clearOnce ?? "").context).toBe(CLEARED_SDD);
    expect(clearTwice).toBe("Another");
    expect(clearPath).toBe(PATH);

    const [team, teamAgain, teamPath] = thread(
      [PATH, "Next", PATH],
      () => ["Review team", "Brief", false],
      afterSdd(),
    );
    expect(blocks(team ?? "")).toBe(1);
    expect(teamAgain).toBe("Next");
    expect(teamPath).toBe(PATH);
  });

  it("restores SDD in full after leaving it with a path", () => {
    const [left, back] = thread(
      [PATH, "Again"],
      (i) => (i === 0 ? ["", undefined, false] : [BRIEF, "C", true]),
      afterSdd(),
    );
    expect(splitSigmaContext(left ?? "").context).toBe(CLEARED_SDD);
    expect(back).toContain(BRIEF);
    expect(back?.endsWith(`${SDD_CONTEXT_REMINDER}\n</sigma_context>`)).toBe(true);
  });
});

describe("self-contained sends for messages that queue", () => {
  /** Sends `text` the way a queued message is composed: it may be moved ahead of anything. */
  const queued = (text: string, history: Message[], ...setup: Setup) =>
    withSigmaContext(
      text,
      history,
      setup[0],
      setup[1],
      setup[2],
      setup[3],
      setup[4],
      setup[5],
      true,
    );
  const sddSent = withSigmaContext("Start", [], BRIEF, "C", true);
  const teamSent = withSigmaContext("Start", [], "Review team", "Brief");
  const afterSdd: Message[] = [{ role: "user", text: sddSent }];
  const afterTeam: Message[] = [{ role: "user", text: teamSent }];

  it("carries the whole SDD setup although the provider already read it", () => {
    expect(withSigmaContext("A", afterSdd, BRIEF, "C", true)).toBe("A");
    const carried = queued("A", afterSdd, BRIEF, "C", true);
    expect(blocks(carried)).toBe(1);
    expect(splitSigmaContext(carried).text).toBe("A");
    expect(splitSigmaContext(carried).context).toBe(splitSigmaContext(sddSent).context);
  });

  it("keeps each queued message true to its own setup whichever runs first", () => {
    // A was composed under the delivered setup; B after the setup changed. Moving B ahead leaves A
    // to run after B's setup, so A must name its own.
    const a = queued("A", afterSdd, BRIEF, "C", true);
    const b = queued("B", afterSdd, OTHER_BRIEF, "C", true);
    expect(splitSigmaContext(a).context).toContain(BRIEF);
    expect(splitSigmaContext(a).context).not.toContain(OTHER_BRIEF);
    expect(splitSigmaContext(b).context).toContain(OTHER_BRIEF);
    expect(splitSigmaContext(b).context).not.toContain(BRIEF);
    // Reading them in either order ends under the setup of the message read last.
    const readLast = (order: string[]) => splitSigmaContext(order.at(-1) ?? "").context;
    expect(readLast([a, b])).toBe(splitSigmaContext(b).context);
    expect(readLast([b, a])).toBe(splitSigmaContext(a).context);
  });

  it("carries the whole Team setup although the provider already read it", () => {
    expect(withSigmaContext("A", afterTeam, "Review team", "Brief")).toBe("A");
    const carried = queued("A", afterTeam, "Review team", "Brief", false);
    expect(blocks(carried)).toBe(1);
    expect(splitSigmaContext(carried).context).toBe(splitSigmaContext(teamSent).context);
    expect(splitSigmaContext(carried).context).not.toContain(SDD_ENDED);
  });

  it("names an SDD setup it replaces anywhere in the history, not only the newest setup", () => {
    const team = queued("A", afterSdd, "Review team", "Brief", false);
    expect(splitSigmaContext(team).context).toContain(SDD_ENDED);
    // SDD, then a delivered clear, then Team: the clear was the newest setup.
    const cleared: Message[] = [
      ...afterSdd,
      { role: "user", text: withSigmaContext("Off", afterSdd, "", undefined) },
    ];
    expect(
      splitSigmaContext(queued("A", cleared, "Review team", "Brief", false)).context,
    ).toContain(SDD_ENDED);
  });

  it("carries the clear when leaving SDD, even if a clear was already sent", () => {
    expect(splitSigmaContext(queued("A", afterSdd, "", undefined, false)).context).toBe(
      CLEARED_SDD,
    );
    const cleared: Message[] = [
      ...afterSdd,
      { role: "user", text: withSigmaContext("Off", afterSdd, "", undefined) },
    ];
    // An ordinary send after it leaves the repeated clear out; a queued one cannot.
    expect(withSigmaContext("A", cleared, "", undefined)).toBe("A");
    expect(splitSigmaContext(queued("A", cleared, "", undefined, false)).context).toBe(CLEARED_SDD);
  });

  it("clears for a Team setup that is only queued ahead, without naming SDD", () => {
    const ahead: Message[] = [{ role: "user", text: teamSent }];
    expect(splitSigmaContext(queued("A", ahead, "", undefined, false)).context).toBe(CLEARED);
  });

  it("adds nothing to a chat that never held a setup", () => {
    for (const history of [
      [],
      [{ role: "user", text: "hi" }],
      [
        { role: "user", text: "hi" },
        { role: "assistant", text: "hello" },
      ],
    ]) {
      expect(queued("A", history, "", undefined, false)).toBe("A");
      expect(queued("A", history, "", undefined, true)).toBe("A");
    }
  });

  it("keeps provider commands and already-contexted text as typed", () => {
    expect(queued("/compact", afterSdd, BRIEF, "C", true)).toBe("/compact");
    expect(queued("/compact", afterTeam, "Review team", "Brief", false)).toBe("/compact");
    const already = `Hi\n\n${MARKER}\nx\n</sigma_context>`;
    expect(queued(already, afterSdd, BRIEF, "C", true)).toBe(already);
  });

  it("still tells a path from a command when it leaves SDD", () => {
    const sent = queued(PATH, afterSdd, "", undefined, false);
    expect(splitSigmaContext(sent).text).toBe(PATH);
    expect(splitSigmaContext(sent).context).toBe(CLEARED_SDD);
  });

  it("judges a path by any SDD setup in the history, not only the newest setup", () => {
    // SDD was read, then a Team was queued: SDD is still in force until the Team runs.
    const teamQueued: Message[] = [...afterSdd, { role: "user", text: teamSent }];
    const sddEnded = `${CLEARED} ${SDD_ENDED}`;
    const off = queued(PATH, teamQueued, "", undefined, false);
    expect(splitSigmaContext(off).text).toBe(PATH);
    expect(splitSigmaContext(off).context).toBe(sddEnded);
    const team = queued(PATH, teamQueued, "Review team", "Brief", false);
    expect(splitSigmaContext(team).text).toBe(PATH);
    expect(splitSigmaContext(team).context).toContain(SDD_ENDED);
    // Real commands stay exactly as typed, with and without attachments naming a setup.
    for (const text of ["/compact", "  /model gpt-5", "/review\nthe diff"]) {
      expect(queued(text, teamQueued, "", undefined, false), text).toBe(text);
      expect(queued(text, teamQueued, "Review team", "Brief", false), text).toBe(text);
    }
    // Without any SDD setup, a path stays a command as it did, and a clean chat stays clean.
    expect(queued(PATH, afterTeam, "", undefined, false)).toBe(PATH);
    expect(queued(PATH, [{ role: "user", text: "hi" }], "", undefined, false)).toBe(PATH);
    expect(queued(PATH, [], "", undefined, false)).toBe(PATH);
  });

  it("does not change an ordinary send", () => {
    expect(withSigmaContext("A", afterSdd, BRIEF, "C", true, 0, false, false, false)).toBe("A");
    expect(withSigmaContext("A", afterTeam, "Review team", "Brief", false, 0, false, false)).toBe(
      "A",
    );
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

  it("keeps a leading path as typed when detaching a Team that never involved SDD", () => {
    const history: Message[] = [
      { role: "user", text: withSigmaContext("Build", [], "Review team", "Brief") },
    ];
    for (const sdd of [false, true]) {
      expect(withSigmaContext("/src/a.ts needs review", history, "", undefined, sdd)).toBe(
        "/src/a.ts needs review",
      );
    }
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
