import type { Site } from "./site";

// Verified on the signed-out page on 2026-12-05, offline and with a blocked request: the
// answer text, the recovery marker and its two messages. Verified signed in on 2026-12-06
// with a blocked request: the connection recovery status and its message, and the answer
// text. The other notices come from OpenAI's help centre and user reports and are
// UNVERIFIED.
export const chatgpt: Site = {
  service: "chatgpt",
  origin: "https://chatgpt.com",
  newChatUrl: "https://chatgpt.com/",
  promptBox: [
    '[data-composer-input] [contenteditable="true"][role="textbox"]',
    'div.ProseMirror[contenteditable="true"][data-composer-markdown]',
    // Signed out, ChatGPT serves a lighter page with a plain textarea.
    'textarea[name="prompt"]',
  ],
  userMessage: ['[data-user-message-bubble="true"]', '[data-markdown-text-tone="user-message"]'],
  conversation: ["main"],
  answerText: [
    // Signed in.
    '[data-markdown-text-style="assistant-message"]',
    // Signed out.
    "[data-assistant-markdown-root]",
    // UNVERIFIED: an older signed-in layout.
    '[data-message-author-role="assistant"] .markdown',
  ],
  // "stalled" comes first and only says the answer is slow to start.
  errorMarkers: ['[data-conversation-recovery-status="failed"]'],
  // Signed in, ChatGPT says the connection was interrupted and waits to resume.
  recoveryMarkers: ['[role="status"] .text-chatgpt-recovery'],
  markerAttributes: ["data-conversation-recovery-status"],
  notices: [
    { kind: "ignore", match: /^There was a problem preparing your chat\b/i },
    { kind: "ignore", match: /^(We detect suspicious activity|Unusual activity detected)\b/i },
    { kind: "ignore", match: /^You've reached the maximum length for this conversation\b/i },
    { kind: "error", match: /^(Chat stopped unexpectedly|Unable to connect)$/i },
    { kind: "recovering", match: /^Connection interrupted\. Waiting for the complete answer\b/i },
    { kind: "error", match: /^Something went wrong\.?$/i },
    { kind: "error", match: /^A network error occurred\.?$/i },
    { kind: "error", match: /^An error occurred while connecting to the websocket\.?$/i },
    { kind: "error", match: /^There was an error generating a response\.?$/i },
    { kind: "error", match: /^Hmm\.\.\. ?something seems to have gone wrong\b/i },
    // Another model keeps answering until the reset.
    { kind: "warning", match: /^You've hit the .+ plan limit for .+$/i },
    { kind: "limit", match: /^You've hit your limit\. Please try again later\.?$/i },
    { kind: "limit", match: /^You've reached your usage limit\.?$/i },
    { kind: "limit", match: /^Your message limit will reset .+$/i },
  ],
};
