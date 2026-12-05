<h1 align="center">Algol</h1>

<p align="center">Know when ChatGPT, Claude or Gemini is down or rate-limited, and move your prompt to one that works.</p>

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
- Move your prompt to another AI in one click or with `Alt+Shift+S`. Algol pastes it into the new chat and lets you review it before sending.
- Notice errors and usage limits on the page, often before the status page does, and see when a limit resets.
- Choose your own failover order, such as Claude, then ChatGPT, then Gemini.
- Get notified when a pinned service goes down, recovers or its limit resets. Notifications are off by default.

## Privacy

Algol has no account, server, analytics, telemetry or remote code. Your settings and drafts stay in your browser. The only network requests it makes are GET requests to official AI status pages. Errors and limits it notices on a chat page never leave your browser. Algol will never be sold. [Privacy details](PRIVACY.md)

## Development

Algol is built with [WXT](https://wxt.dev) and TypeScript. With Node 26 and npm, run `npm ci`, then `npm run dev` for Chrome or `npm run dev:firefox` for Firefox. `npm run build` and `npm run build:firefox` write the extension to `.output/`. See [CONTRIBUTING.md](CONTRIBUTING.md) for checks and conventions.

## License

Algol is licensed under [GPL-3.0](LICENSE). ChatGPT, Claude, Gemini and the other service names are trademarks of their owners. Algol is not affiliated with them.

<p align="center">Made by <a href="https://github.com/MyOwnware">MyOwnware</a></p>
