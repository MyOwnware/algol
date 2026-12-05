import type { Site } from "./site";

export const gemini: Site = {
  service: "gemini",
  origin: "https://gemini.google.com",
  promptBox: [
    'rich-textarea .ql-editor[contenteditable="true"]',
    '[data-test-id="textarea-inner"] [contenteditable="true"][role="textbox"]',
    'rich-textarea [contenteditable="true"][role="textbox"]',
  ],
  userMessage: ["user-query-content", "user-query"],
  // UNVERIFIED: from an open-source chat exporter, not yet seen on the signed-in site.
  conversation: ["#chat-history", "main"],
};
