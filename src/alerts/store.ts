import { storage } from "wxt/utils/storage";
import type { ToldRecord } from "./outage";

// What the user was last told about each AI, and when: the 30-minute limit needs it.
export const toldItem = storage.defineItem<ToldRecord>("local:alertsTold", {
  fallback: {},
  version: 1,
});
