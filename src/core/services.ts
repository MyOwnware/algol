export type ServiceId =
  "chatgpt" | "claude" | "gemini" | "perplexity" | "grok" | "deepseek" | "mistral" | "copilot";

export type Feed =
  | { format: "statuspage"; url: string; components?: readonly string[] }
  | { format: "google-workspace"; url: string; productId: string };

export interface Service {
  id: ServiceId;
  name: string;
  chatUrl: string;
  statusPageUrl: string;
  feed?: Feed;
}

const GOOGLE_WORKSPACE_INCIDENTS = "https://www.google.com/appsstatus/dashboard/incidents.json";

// Feeds are documented in docs/STATUS_SOURCES.md. Components are matched by id, because
// names can change. Every feed must allow CORS: the extension has no host permissions.
export const services: readonly Service[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    chatUrl: "https://chatgpt.com/",
    statusPageUrl: "https://status.openai.com/",
    feed: {
      format: "statuspage",
      url: "https://status.openai.com/api/v2/summary.json",
      // "Conversations" and the ChatGPT "Login" (the API has its own Login component).
      components: ["01JMXBNJXGV1T5GT2M9XA83XNG", "01JMXBNJXG1S2D9V65P1ZZTD94"],
    },
  },
  {
    id: "claude",
    name: "Claude",
    chatUrl: "https://claude.ai/",
    statusPageUrl: "https://status.claude.com/",
    feed: {
      format: "statuspage",
      url: "https://status.claude.com/api/v2/summary.json",
      // "claude.ai"
      components: ["rwppv331jlwc"],
    },
  },
  {
    id: "gemini",
    name: "Gemini",
    chatUrl: "https://gemini.google.com/",
    statusPageUrl: "https://www.google.com/appsstatus/dashboard/",
    // Google documents the product id as stable and the product title as unstable.
    feed: {
      format: "google-workspace",
      url: GOOGLE_WORKSPACE_INCIDENTS,
      productId: "npdyhgECDJ6tB66MxXyo",
    },
  },
  {
    id: "perplexity",
    name: "Perplexity",
    chatUrl: "https://www.perplexity.ai/",
    statusPageUrl: "https://status.perplexity.com/",
    feed: {
      format: "statuspage",
      url: "https://status.perplexity.com/api/v2/summary.json",
      // "Website", which is www.perplexity.ai.
      components: ["01KZSFD424KQ6VQYV4R0KCA30P"],
    },
  },
  {
    id: "grok",
    name: "Grok",
    chatUrl: "https://grok.com/",
    statusPageUrl: "https://status.x.ai/",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    chatUrl: "https://chat.deepseek.com/",
    statusPageUrl: "https://status.deepseek.com/",
  },
  {
    id: "mistral",
    name: "Le Chat",
    chatUrl: "https://chat.mistral.ai/",
    statusPageUrl: "https://status.mistral.ai/",
  },
  {
    id: "copilot",
    name: "Copilot",
    chatUrl: "https://copilot.microsoft.com/",
    statusPageUrl: "https://status.cloud.microsoft/",
  },
];

export function hasFeed(id: ServiceId): boolean {
  return services.some((service) => service.id === id && service.feed !== undefined);
}

export function serviceName(id: ServiceId): string {
  return services.find((service) => service.id === id)?.name ?? id;
}

// The only hosts Algol contacts on its own.
export function statusHosts(): string[] {
  const hosts = services.flatMap((service) =>
    service.feed ? [new URL(service.feed.url).host] : [],
  );
  return [...new Set(hosts)];
}
