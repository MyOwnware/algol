import { afterEach, describe, expect, it, vi } from "vitest";
import type { Feed } from "@/core/services";
import { fetchFeed } from "@/status/fetch";
import claude from "../fixtures/status/statuspage-claude.json";
import google from "../fixtures/status/google-workspace.json";

const statuspage: Feed = { format: "statuspage", url: "https://status.example/summary.json" };
const workspace: Feed = {
  format: "google-workspace",
  url: "https://status.example/incidents.json",
  productId: "npdyhgECDJ6tB66MxXyo",
};

function respond(body: string, status = 200) {
  return vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { status }));
}

afterEach(() => {
  vi.useRealTimers();
});

describe("fetchFeed", () => {
  it("parses a Statuspage feed", async () => {
    const fetchFn = respond(JSON.stringify(claude));
    expect(await fetchFeed(statuspage, fetchFn)).toEqual({ ok: true, result: { status: "ok" } });
    expect(fetchFn).toHaveBeenCalledWith(statuspage.url, {
      cache: "no-store",
      credentials: "omit",
      signal: expect.any(AbortSignal) as AbortSignal,
    });
  });

  it("passes the selected components to the Statuspage parser", async () => {
    const feed: Feed = { ...statuspage, components: ["rwppv331jlwc"] };
    const down = {
      ...claude,
      components: claude.components.map((c) => ({ ...c, status: "major_outage" })),
    };
    const outcome = await fetchFeed(feed, respond(JSON.stringify(down)));
    expect(outcome).toEqual({ ok: true, result: { status: "down" } });
  });

  it("parses a Google Workspace feed", async () => {
    const fetchFn = respond(JSON.stringify(google));
    expect(await fetchFeed(workspace, fetchFn)).toEqual({ ok: true, result: { status: "ok" } });
  });

  it("fails on an HTTP error", async () => {
    expect(await fetchFeed(statuspage, respond("oops", 500))).toEqual({ ok: false });
  });

  it("fails on invalid JSON", async () => {
    expect(await fetchFeed(statuspage, respond("<html>"))).toEqual({ ok: false });
  });

  it("fails on a network error", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await fetchFeed(statuspage, fetchFn)).toEqual({ ok: false });
  });

  it("aborts after 8 seconds", async () => {
    vi.useFakeTimers();
    const fetchFn = vi.fn<typeof fetch>(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    const outcome = fetchFeed(statuspage, fetchFn);
    await vi.advanceTimersByTimeAsync(7999);
    expect(fetchFn.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await outcome).toEqual({ ok: false });
  });
});
