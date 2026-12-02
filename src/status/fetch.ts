import type { Feed } from "@/core/services";
import { parseGoogleWorkspace } from "./parsers/google-workspace";
import { parseStatuspage } from "./parsers/statuspage";
import type { FeedResult } from "./types";

export type FetchOutcome = { ok: true; result: FeedResult } | { ok: false };

const TIMEOUT_MS = 8000;

export async function fetchFeed(feed: Feed, fetchFn: typeof fetch = fetch): Promise<FetchOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, TIMEOUT_MS);
  try {
    // Requests carry no cookies, so a status host cannot link them to an account.
    const response = await fetchFn(feed.url, {
      cache: "no-store",
      credentials: "omit",
      signal: controller.signal,
    });
    if (!response.ok) return { ok: false };
    const json: unknown = await response.json();
    return { ok: true, result: parseFeed(feed, json) };
  } catch {
    // Network errors, timeouts and invalid JSON all mean the status is unknown for now.
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

function parseFeed(feed: Feed, json: unknown): FeedResult {
  switch (feed.format) {
    case "statuspage":
      return parseStatuspage(json, feed.components);
    case "google-workspace":
      return parseGoogleWorkspace(json, feed.productId);
  }
}
