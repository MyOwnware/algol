import type { Site } from "./site";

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
};
