import type { Site } from "./site";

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
};
