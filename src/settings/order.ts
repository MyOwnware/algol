import type { ServiceId } from "@/core/services";
import type { Settings } from "@/core/settings";

type Order = Pick<Settings, "order" | "pinned">;

// Moves an AI one place up (-1) or down (+1) in the list. The pinned ones follow the list.
export function moveService(settings: Order, id: ServiceId, step: -1 | 1): Order {
  const from = settings.order.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= settings.order.length) return settings;
  const order = [...settings.order];
  [order[from], order[to]] = [order[to] as ServiceId, id];
  return { order, pinned: order.filter((s) => settings.pinned.includes(s)) };
}

// Pinning keeps the AI where it is in the list. The last pinned AI stays pinned:
// undefined says the change was refused.
export function setPinned(settings: Order, id: ServiceId, pinned: boolean): Order | undefined {
  const others = settings.pinned.filter((s) => s !== id);
  if (!pinned && others.length === 0) return undefined;
  const chosen = pinned ? [...others, id] : others;
  return { order: settings.order, pinned: settings.order.filter((s) => chosen.includes(s)) };
}
