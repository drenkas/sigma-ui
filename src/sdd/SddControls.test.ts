import { describe, expect, it } from "vite-plus/test";

import {
  ORCHESTRATION_MODES,
  pickToggleValue,
  SDD_ARTIFACT_LANGUAGES,
  SDD_DEPTHS,
  STAGES,
} from "./SddControls";

describe("pickToggleValue", () => {
  it("returns the newly pressed option", () => {
    expect(pickToggleValue(["sdd"], ORCHESTRATION_MODES)).toBe("sdd");
    expect(pickToggleValue(["full"], SDD_DEPTHS)).toBe("full");
    expect(pickToggleValue(["uk"], SDD_ARTIFACT_LANGUAGES)).toBe("uk");
  });

  it("keeps the current choice when the pressed option is released", () => {
    expect(pickToggleValue([], SDD_DEPTHS)).toBeNull();
  });

  it("ignores values outside the allowed options", () => {
    expect(pickToggleValue(["deep"], SDD_DEPTHS)).toBeNull();
    expect(pickToggleValue([1], ORCHESTRATION_MODES)).toBeNull();
  });
});

describe("SDD option lists", () => {
  it("shows discovery through live QA with a distinct security review", () => {
    expect(STAGES.map(({ id }) => id)).toEqual([
      "discovery", "architecture", "planning", "implementation", "review", "security", "live-qa",
    ]);
  });

  it("lists every option once in display order", () => {
    expect(ORCHESTRATION_MODES).toEqual(["team", "sdd"]);
    expect(SDD_DEPTHS).toEqual(["quick", "standard", "full"]);
    expect(SDD_ARTIFACT_LANGUAGES).toEqual(["en", "uk"]);
  });
});
