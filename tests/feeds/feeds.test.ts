import { beforeAll, describe, expect, it } from "vitest";
import { services, type Feed } from "@/core/services";
import { fetchFeed, type FetchOutcome } from "@/status/fetch";

// Calls the real status servers, so it runs weekly and on demand, never in `npm run check`.

const ORIGIN = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";
// The incidents feed lists only products with recent incidents; this list has them all.
const GOOGLE_PRODUCTS = "https://www.google.com/appsstatus/dashboard/products.json";

interface Checked {
  outcome: FetchOutcome;
  response?: Response;
  json?: unknown;
}

async function check(feed: Feed): Promise<Checked> {
  const seen: { response?: Response } = {};
  const outcome = await fetchFeed(feed, async (url, init) => {
    const response = await fetch(url, { ...init, headers: { Origin: ORIGIN } });
    seen.response = response.clone();
    return response;
  });
  const json: unknown = seen.response?.ok ? await seen.response.json() : undefined;
  return { outcome, response: seen.response, json };
}

function idsIn(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((item: { id?: unknown }) => (typeof item.id === "string" ? [item.id] : []));
}

async function googleProductIds(): Promise<string[]> {
  const response = await fetch(GOOGLE_PRODUCTS);
  const body = (await response.json()) as { products?: unknown };
  return idsIn(body.products);
}

const withFeeds = services.flatMap(({ id, feed }) => (feed ? [{ id, feed }] : []));

describe.each(withFeeds)("$id", ({ id, feed }) => {
  let checked: Checked;

  beforeAll(async () => {
    checked = await check(feed);
  }, 30_000);

  it("answers 200 and allows any origin", () => {
    expect(checked.response?.status, `${id}: HTTP status of ${feed.url}`).toBe(200);
    const cors = checked.response?.headers.get("access-control-allow-origin");
    expect(cors, `${id}: Access-Control-Allow-Origin of ${feed.url}`).toBe("*");
  });

  it("parses to a known status", () => {
    const status = checked.outcome.ok ? checked.outcome.result.status : "request failed";
    expect(status, `${id}: parsed status of ${feed.url}`).not.toMatch(/^(unknown|request failed)$/);
  });

  if (feed.format === "statuspage" && feed.components) {
    const components = feed.components;
    it("contains every configured component", () => {
      const ids = idsIn((checked.json as { components?: unknown } | undefined)?.components);
      for (const component of components) {
        expect(ids.includes(component), `${id}: component ${component} not found in feed`).toBe(
          true,
        );
      }
    });
  }

  if (feed.format === "google-workspace") {
    const productId = feed.productId;
    it("uses a product id that Google lists", async () => {
      const ids = await googleProductIds();
      expect(
        ids.includes(productId),
        `${id}: product ${productId} not found in ${GOOGLE_PRODUCTS}`,
      ).toBe(true);
    }, 30_000);
  }
});
