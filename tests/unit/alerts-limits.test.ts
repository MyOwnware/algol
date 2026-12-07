import { describe, expect, it } from "vitest";
import { limitAlarm, limitAlarmService, planLimitAlarms } from "@/alerts/limits";
import type { PageSignals } from "@/signals/store";

const NOW = 1_000_000;
const RESET = NOW + 3_600_000;
const limited: PageSignals = { claude: { limit: { seenAt: NOW, resetAt: RESET } } };

describe("planLimitAlarms", () => {
  it("schedules an alarm at the reset time of a stored limit", () => {
    expect(planLimitAlarms(limited, [], NOW)).toEqual({
      create: [{ name: "limit-reset:claude", scheduledTime: RESET }],
      clear: [],
    });
  });

  it("leaves an alarm that is already at that time, and moves one that is not", () => {
    const same = [{ name: "limit-reset:claude", scheduledTime: RESET }];
    expect(planLimitAlarms(limited, same, NOW)).toEqual({ create: [], clear: [] });
    const other = [{ name: "limit-reset:claude", scheduledTime: RESET - 1 }];
    expect(planLimitAlarms(limited, other, NOW).create).toEqual([
      { name: "limit-reset:claude", scheduledTime: RESET },
    ]);
  });

  it("cancels the alarm when the limit goes before its reset, as after an answer", () => {
    const alarms = [{ name: "limit-reset:claude", scheduledTime: RESET }];
    expect(planLimitAlarms({}, alarms, NOW)).toEqual({ create: [], clear: ["limit-reset:claude"] });
  });

  it("keeps an alarm that is due, and other alarms, and limits without a reset time", () => {
    const alarms = [
      { name: "limit-reset:claude", scheduledTime: NOW },
      { name: "status-poll", scheduledTime: RESET },
    ];
    const noReset: PageSignals = {
      chatgpt: { limit: { seenAt: NOW } },
      gemini: { error: { seenAt: NOW } },
    };
    expect(planLimitAlarms(noReset, alarms, NOW)).toEqual({ create: [], clear: [] });
  });
});

describe("limit alarm names", () => {
  it("name the service, and other alarms name none", () => {
    expect(limitAlarmService(limitAlarm("gemini"))).toBe("gemini");
    expect(limitAlarmService("status-poll")).toBeUndefined();
  });
});
