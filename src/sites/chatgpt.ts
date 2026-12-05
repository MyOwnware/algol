import type { Site } from "./site";

export const chatgpt: Site = {
  service: "chatgpt",
  origin: "https://chatgpt.com",
  promptBox: [
    '[data-composer-input] [contenteditable="true"][role="textbox"]',
    '#prompt-textarea[contenteditable="true"]',
    // Signed out, ChatGPT serves a lighter page with a plain textarea.
    'textarea[name="prompt"]',
  ],
  userMessage: ['[data-message-author-role="user"]'],
};
