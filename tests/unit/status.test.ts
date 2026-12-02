import { describe, expect, it } from "vitest";
import { worstStatus, type Status } from "@/core/status";

describe("worstStatus", () => {
  it("returns unknown for an empty list", () => {
    expect(worstStatus([])).toBe("unknown");
  });

  it.each<Status>(["ok", "degraded", "down", "unknown"])("returns %s for a single status", (s) => {
    expect(worstStatus([s])).toBe(s);
  });

  it.each<[Status[], Status]>([
    [["ok", "ok"], "ok"],
    [["ok", "unknown"], "unknown"],
    [["unknown", "degraded"], "degraded"],
    [["degraded", "down"], "down"],
    [["down", "ok", "unknown", "degraded"], "down"],
    [["ok", "degraded", "unknown", "ok"], "degraded"],
  ])("returns the most severe of %j", (statuses, expected) => {
    expect(worstStatus(statuses)).toBe(expected);
  });

  it("does not depend on order", () => {
    expect(worstStatus(["down", "ok"])).toBe(worstStatus(["ok", "down"]));
  });
});
