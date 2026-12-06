import type { Site } from "./site";

// Verified on the signed-out page on 2026-12-05, offline and with a blocked request: the
// answer text, the error snack bar and "Something went wrong (4)". The limit notices come
// from Google's community forum and are UNVERIFIED.
export const gemini: Site = {
  service: "gemini",
  origin: "https://gemini.google.com",
  newChatUrl: "https://gemini.google.com/app",
  promptBox: [
    'rich-textarea .ql-editor[contenteditable="true"]',
    '[data-test-id="textarea-inner"] [contenteditable="true"][role="textbox"]',
    'rich-textarea [contenteditable="true"][role="textbox"]',
  ],
  userMessage: ["user-query-content", "user-query"],
  conversation: ["main"],
  answerText: ["message-content"],
  // The snack bar with "Learn more" and "Send feedback"; the plain one also says "Copied".
  errorMarkers: ["bard-multi-action-snack-bar"],
  recoveryMarkers: [],
  markerAttributes: [],
  notices: [
    { kind: "ignore", match: /^You've reached your limit for chats with files\b/i },
    {
      kind: "error",
      match: /^Something went wrong(?: \(\d+\))?\.?(?: (?:Please )?try again later\.?)?$/i,
    },
    // A limit on one model: Gemini answers with another one.
    { kind: "warning", match: /^You've reached your limit on .+ until .+$/i },
    { kind: "limit", match: /^You've reached your usage limit\.?$/i },
  ],
};
