import { describe, expect, it } from "vitest";
import { ALERT_INTERVAL, outageAlerts, type ToldRecord } from "@/alerts/outage";
import type { Status } from "@/core/status";
import type { StatusCache } from "@/status/cache";

const NOW = 10 * ALERT_INTERVAL;
const ON = { pinned: ["claude", "chatgpt"] as const, outageAlerts: true };
const settings = { ...ON, pinned: [...ON.pinned] };

function cache(statuses: Partial<Record<"claude" | "chatgpt" | "gemini", Status>>) {
  const result: StatusCache = {};
  for (const [id, status] of Object.entries(statuses)) {
    result[id as "claude"] = { status, fetchedAt: 0, failures: 0 };
  }
  return result;
}

describe("outageAlerts", () => {
  it("tells when a pinned AI goes down, and remembers it", () => {
    expect(
      outageAlerts(cache({ claude: "ok" }), cache({ claude: "down" }), settings, {}, NOW),
    ).toEqual({
      alerts: [{ service: "claude", kind: "down" }],
      told: { claude: { kind: "down", at: NOW } },
    });
  });

  it("tells when it is back after the user was told it was down", () => {
    const told: ToldRecord = { claude: { kind: "down", at: NOW - ALERT_INTERVAL } };
    const decision = outageAlerts(
      cache({ claude: "down" }),
      cache({ claude: "ok" }),
      settings,
      told,
      NOW,
    );
    expect(decision.alerts).toEqual([{ service: "claude", kind: "back" }]);
    expect(decision.told.claude).toEqual({ kind: "back", at: NOW });
  });

  it("says nothing about a slow AI, or one back without a down first", () => {
    expect(
      outageAlerts(cache({ claude: "ok" }), cache({ claude: "degraded" }), settings, {}, NOW)
        .alerts,
    ).toEqual([]);
    expect(
      outageAlerts(cache({ claude: "down" }), cache({ claude: "ok" }), settings, {}, NOW).alerts,
    ).toEqual([]);
  });

  it("tells at most once every 30 minutes for each AI, and catches up afterwards", () => {
    const told: ToldRecord = { claude: { kind: "down", at: NOW - ALERT_INTERVAL + 1 } };
    const early = outageAlerts(
      cache({ claude: "down" }),
      cache({ claude: "ok" }),
      settings,
      told,
      NOW,
    );
    expect(early).toEqual({ alerts: [], told });
    const later = outageAlerts(
      cache({ claude: "ok" }),
      cache({ claude: "ok" }),
      settings,
      told,
      NOW + 1,
    );
    expect(later.alerts).toEqual([{ service: "claude", kind: "back" }]);
  });

  it("tells about a down that was held back by the 30 minutes", () => {
    const told: ToldRecord = { claude: { kind: "back", at: NOW - ALERT_INTERVAL } };
    const decision = outageAlerts(
      cache({ claude: "down" }),
      cache({ claude: "down" }),
      settings,
      told,
      NOW,
    );
    expect(decision.alerts).toEqual([{ service: "claude", kind: "down" }]);
  });

  it("drops a down held back by the 30 minutes once the AI has recovered", () => {
    const told: ToldRecord = { claude: { kind: "back", at: NOW } };
    const held = outageAlerts(
      cache({ claude: "ok" }),
      cache({ claude: "down" }),
      settings,
      told,
      NOW + 60_000,
    );
    expect(held).toEqual({ alerts: [], told });
    const later = NOW + ALERT_INTERVAL;
    expect(
      outageAlerts(cache({ claude: "down" }), cache({ claude: "ok" }), settings, told, later),
    ).toEqual({
      alerts: [],
      told,
    });
    expect(
      outageAlerts(
        cache({ claude: "ok" }),
        cache({ claude: "degraded" }),
        settings,
        told,
        later + 1,
      ).alerts,
    ).toEqual([]);
  });

  it("sends a down held back by the 30 minutes once they are over, if the AI is still down", () => {
    const told: ToldRecord = { claude: { kind: "back", at: NOW } };
    const held = outageAlerts(
      cache({ claude: "ok" }),
      cache({ claude: "down" }),
      settings,
      told,
      NOW + 60_000,
    );
    expect(held.alerts).toEqual([]);
    const later = NOW + ALERT_INTERVAL;
    expect(
      outageAlerts(cache({ claude: "down" }), cache({ claude: "down" }), settings, told, later),
    ).toEqual({
      alerts: [{ service: "claude", kind: "down" }],
      told: { claude: { kind: "down", at: later } },
    });
  });

  it("does not tell about an AI that was already down before anything was said", () => {
    expect(
      outageAlerts(cache({ claude: "down" }), cache({ claude: "down" }), settings, {}, NOW).alerts,
    ).toEqual([]);
  });

  it("ignores an AI that is not pinned", () => {
    expect(
      outageAlerts(cache({ gemini: "ok" }), cache({ gemini: "down" }), settings, {}, NOW).alerts,
    ).toEqual([]);
  });

  it("tells nothing and forgets everything while the switch is off", () => {
    const told: ToldRecord = { claude: { kind: "down", at: 0 } };
    const off = { ...settings, outageAlerts: false };
    expect(
      outageAlerts(cache({ claude: "ok" }), cache({ claude: "down" }), off, told, NOW),
    ).toEqual({
      alerts: [],
      told: {},
    });
  });
});
