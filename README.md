<h1 align="center">Algol</h1>

<p align="center">Know when ChatGPT, Claude or Gemini is down, keep a copy of your unsent prompt, and move it to an AI that works.</p>

<p align="center">
  <a href="https://github.com/MyOwnware/algol/actions/workflows/ci.yml"><img src="https://github.com/MyOwnware/algol/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/MyOwnware/algol"><img src="https://api.scorecard.dev/projects/github.com/MyOwnware/algol/badge" alt="OpenSSF Scorecard"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue" alt="GPL-3.0 license"></a>
</p>

**Status: in development.** There is no release yet. Algol will be available for Chrome and Firefox.

## Features

- See at a glance whether ChatGPT, Claude, Gemini, Perplexity, Grok, DeepSeek, Le Chat and Copilot are working. The toolbar icon shows the worst status among the services you pin.
- Open the popup for each service's status, the current incident and a link to its official status page.
- Keep your unsent prompt on ChatGPT, Claude and Gemini: after a reload or a crash, Algol offers to put it back.
- Move your prompt to another AI when the one you are on has problems: a notice above the prompt box offers the next working AI among ChatGPT, Claude and Gemini, and `Alt+Shift+S` does the same at any time. Algol pastes the prompt into a new chat in a new tab; you review it and press send.
- From the popup, see the prompt of the chat tab you are on and send it to the AI you pick, or copy it.
- Notice errors and usage limits on ChatGPT, Claude and Gemini as they show on the page. An error marks the service as slow for 10 minutes or until it answers again. A reached limit shows a countdown to its reset in the popup, a notice to switch on that page, and Algol leaves that AI out when it picks where to move a prompt. A warning that a limit is near shows in the popup.
- Choose in Settings which AIs you pin and in what order: the order of your pinned AIs is the order Algol tries when it moves a prompt. You can also set how often Algol checks the status pages (2, 5, 10 or 15 minutes), turn off saving what you type or noticing errors on chat pages, see your shortcut, and reset everything. Open Settings from the gear in the popup.
- Optional notifications, off until you turn them on in Settings: when a usage limit resets, and when a pinned AI goes down or comes back on its official status page (at most once every 30 minutes for each AI). Clicking one opens a new chat, or the status page for an outage. Turning one on asks for the browser's notifications permission.
- A welcome page after you install Algol: pinning its icon, your AIs and their order, and how to move a prompt.

## Privacy

Algol has no account, server, analytics, telemetry or remote code. Your settings and drafts stay in your browser. The only network requests it makes are GET requests to official AI status pages. What it reads on a chat page to save or move your prompt never leaves your browser. Algol will never be sold. [Privacy details](PRIVACY.md)

## Development

Algol is built with [WXT](https://wxt.dev) and TypeScript. With Node 26 and npm, run `npm ci`, then `npm run dev` for Chrome or `npm run dev:firefox` for Firefox. `npm run build` and `npm run build:firefox` write the extension to `.output/`. See [CONTRIBUTING.md](CONTRIBUTING.md) for checks and conventions.

## License

Algol is licensed under [GPL-3.0](LICENSE). ChatGPT, Claude, Gemini and the other service names are trademarks of their owners. Algol is not affiliated with them.

<p align="center">Made by <a href="https://github.com/MyOwnware">MyOwnware</a></p>
