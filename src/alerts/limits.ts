import type { ServiceId } from "@/core/services";
import type { PageSignals } from "@/signals/store";

const PREFIX = "limit-reset:";

export interface Alarm {
  name: string;
  scheduledTime: number;
}

export interface LimitAlarmPlan {
  create: Alarm[];
  clear: string[];
}

export function limitAlarm(service: ServiceId): string {
  return `${PREFIX}${service}`;
}

export function limitAlarmService(name: string): ServiceId | undefined {
  return name.startsWith(PREFIX) ? (name.slice(PREFIX.length) as ServiceId) : undefined;
}

// One alarm per limit that names its reset time. A limit that goes before its reset, as
// after an answer, cancels its alarm; one that ends at its reset leaves the alarm to fire.
export function planLimitAlarms(
  signals: PageSignals,
  alarms: readonly Alarm[],
  now: number,
): LimitAlarmPlan {
  const wanted: Alarm[] = [];
  for (const [service, kinds] of Object.entries(signals) as [ServiceId, PageSignals[ServiceId]][]) {
    const resetAt = kinds?.limit?.resetAt;
    if (resetAt !== undefined) wanted.push({ name: limitAlarm(service), scheduledTime: resetAt });
  }
  const existing = alarms.filter((alarm) => limitAlarmService(alarm.name) !== undefined);
  return {
    create: wanted.filter(
      (alarm) =>
        !existing.some((e) => e.name === alarm.name && e.scheduledTime === alarm.scheduledTime),
    ),
    clear: existing
      .filter((e) => e.scheduledTime > now && !wanted.some((alarm) => alarm.name === e.name))
      .map((e) => e.name),
  };
}
