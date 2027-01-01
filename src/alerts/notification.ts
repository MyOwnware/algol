import type { Text } from "@/core/i18n";
import { services, serviceName, type ServiceId } from "@/core/services";
import { sites } from "@/sites/site";
import type { OutageKind } from "./outage";

export type AlertKind = OutageKind | "limit";

export interface AlertNotification {
  id: string;
  title: Text;
  message: Text;
}

const titles: Record<AlertKind, Text["key"]> = {
  limit: "alertLimitTitle",
  down: "alertDownTitle",
  back: "alertBackTitle",
};

const messages: Record<AlertKind, Text["key"]> = {
  limit: "alertLimitMessage",
  down: "alertDownMessage",
  back: "alertBackMessage",
};

// The id says what a click opens, so the background keeps nothing in memory.
export function alertNotification(service: ServiceId, kind: AlertKind): AlertNotification {
  const name = serviceName(service);
  return {
    id: `${kind}:${service}`,
    title: { key: titles[kind], substitutions: [name] },
    message: { key: messages[kind], substitutions: [name] },
  };
}

// A reset limit or a service that is back opens a new chat; an outage opens the status page.
export function alertTarget(id: string): string | undefined {
  const [kind, serviceId] = id.split(":");
  const service = services.find((s) => s.id === serviceId);
  if (service === undefined) return undefined;
  if (kind === "down") return service.statusPageUrl;
  if (kind !== "limit" && kind !== "back") return undefined;
  return sites.find((site) => site.service === service.id)?.newChatUrl ?? service.chatUrl;
}
