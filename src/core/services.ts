export type ServiceId =
  "chatgpt" | "claude" | "gemini" | "perplexity" | "grok" | "deepseek" | "mistral" | "copilot";

export type Feed =
  | { format: "statuspage"; url: string }
  | { format: "google-workspace"; url: string; productId: string };

export interface Service {
  id: ServiceId;
  name: string;
  statusPageUrl: string;
  feed?: Feed;
}

const GOOGLE_WORKSPACE_INCIDENTS = "https://www.google.com/appsstatus/dashboard/incidents.json";

// Feeds are documented in docs/STATUS_SOURCES.md.
export const services: readonly Service[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    statusPageUrl: "https://status.openai.com/",
    feed: { format: "statuspage", url: "https://status.openai.com/api/v2/summary.json" },
  },
  {
    id: "claude",
    name: "Claude",
    statusPageUrl: "https://status.claude.com/",
    feed: { format: "statuspage", url: "https://status.claude.com/api/v2/summary.json" },
  },
  {
    id: "gemini",
    name: "Gemini",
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
    statusPageUrl: "https://status.perplexity.com/",
    feed: { format: "statuspage", url: "https://status.perplexity.com/api/v2/summary.json" },
  },
  { id: "grok", name: "Grok", statusPageUrl: "https://status.x.ai/" },
  { id: "deepseek", name: "DeepSeek", statusPageUrl: "https://status.deepseek.com/" },
  {
    id: "mistral",
    name: "Le Chat",
    statusPageUrl: "https://status.mistral.ai/",
    feed: { format: "statuspage", url: "https://status.mistral.ai/api/v2/summary.json" },
  },
  { id: "copilot", name: "Copilot", statusPageUrl: "https://status.cloud.microsoft/" },
];

export function serviceName(id: ServiceId): string {
  return services.find((service) => service.id === id)?.name ?? id;
}
