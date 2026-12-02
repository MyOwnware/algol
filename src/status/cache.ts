import { storage } from "wxt/utils/storage";
import type { ServiceId } from "@/core/services";
import type { FeedResult } from "./types";

export interface StatusEntry extends FeedResult {
  fetchedAt: number;
  failures: number;
}

export type StatusCache = Partial<Record<ServiceId, StatusEntry>>;

export const statusCacheItem = storage.defineItem<StatusCache>("local:statusCache", {
  fallback: {},
  version: 1,
});
