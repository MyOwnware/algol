import type { Site } from "./site";

// Verified on claude.ai on 2026-12-05 with a blocked request: the answer selectors and
// the failed-send markers. The notices come from Claude's help centre and user reports
// and are UNVERIFIED.
export const claude: Site = {
  service: "claude",
  origin: "https://claude.ai",
  newChatUrl: "https://claude.ai/new",
  promptBox: [
    '[data-testid="chat-input"][contenteditable="true"]',
    '[data-composer-editor][contenteditable="true"]',
    '[data-cds="ChatComposerEditor"] [contenteditable="true"][role="textbox"]',
  ],
  userMessage: ['[data-testid="user-message"]'],
  // Claude's <main> does not hold the conversation, so the whole page is searched.
  conversation: [],
  // UNVERIFIED: .font-claude-response, an older class.
  answerText: ["[data-reply-words]", ".standard-markdown", ".font-claude-response"],
  errorMarkers: [
    '[data-cds="UserMessage"][data-state="failed"]',
    '[data-testid="failed-send-retry"]',
  ],
  recoveryMarkers: [],
  markerAttributes: ["data-state"],
  notices: [
    { kind: "ignore", match: /^Your message will exceed the length limit for this chat\b/i },
    {
      kind: "error",
      match: /^Due to unexpected capacity constraints, Claude is unable to respond\b/i,
    },
    { kind: "error", match: /^Claude's response could not be fully generated\.?$/i },
    // Usage credits keep Claude answering past the plan limit.
    { kind: "warning", match: /^5-hour limit resets .+ - continuing with usage credits$/i },
    { kind: "warning", match: /^Now using credits\. Your plan limit resets .+$/i },
    { kind: "warning", match: /^Approaching (session|weekly) limit$/i },
    { kind: "warning", match: /^You've used \d+% of your (session|weekly) limit\.?$/i },
    { kind: "warning", match: /^(?<remaining>\d+) messages? remaining until .+$/i },
    { kind: "limit", match: /^5-hour limit reached(?: - resets .+)?$/i },
    { kind: "limit", match: /^You've reached your weekly limit\.(?: It resets .+)?$/i },
    { kind: "limit", match: /^Claude usage limit reached\.(?: Your limit will reset .+)?$/i },
  ],
};
