import { storage } from "wxt/utils/storage";

export const welcomedItem = storage.defineItem<boolean>("local:welcomed", { fallback: false });

// Chrome reports "install" again each time it starts with an extension loaded from the
// command line, so the stored flag is what keeps the welcome page to one time.
export function shouldWelcome(reason: string, welcomed: boolean): boolean {
  return reason === "install" && !welcomed;
}
