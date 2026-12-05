import type { Site } from "./site";

export const chatgpt: Site = {
  service: "chatgpt",
  origin: "https://chatgpt.com",
  promptBox: [
    '[data-composer-input] [contenteditable="true"][role="textbox"]',
    'div.ProseMirror[contenteditable="true"][data-composer-markdown]',
    // Signed out, ChatGPT serves a lighter page with a plain textarea.
    'textarea[name="prompt"]',
  ],
  userMessage: ['[data-user-message-bubble="true"]', '[data-markdown-text-tone="user-message"]'],
  // UNVERIFIED: assumed page structure, not yet seen on the signed-in site.
  conversation: ["main"],
};
