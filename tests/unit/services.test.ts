import { describe, expect, it } from "vitest";
import { serviceName, services, type ServiceId } from "@/core/services";

describe("services", () => {
  it("has unique ids", () => {
    const ids = services.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses https for every chat, status page and feed", () => {
    const urls = services.flatMap((s) => [
      s.chatUrl,
      s.statusPageUrl,
      ...(s.feed ? [s.feed.url] : []),
    ]);
    expect(urls.every((url) => url.startsWith("https://"))).toBe(true);
  });

  it("returns the display name of a service", () => {
    expect(serviceName("mistral")).toBe("Le Chat");
  });

  it("falls back to the id for a service stored by an older version", () => {
    expect(serviceName("removed" as ServiceId)).toBe("removed");
  });
});
