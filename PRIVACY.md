# Privacy

Algol has no account, ads, analytics, telemetry, crash reporting or tracking. It has no server of its own and runs no remote code. All of its code ships inside the extension package.

## What Algol stores

Your settings stay in your browser's local extension storage. The latest status of each service is stored there too: its status, the title, link and time of a current incident, when it was last checked and how many checks failed in a row. Prompt drafts are kept in session storage and are deleted when you close the browser. If you turn on keeping drafts across restarts, they are kept in local extension storage until you send the prompt or remove the extension. Algol deletes a draft once you send it.

## Network requests

The only network requests Algol makes are GET requests to these official status feeds:

- `https://status.openai.com/api/v2/summary.json` (ChatGPT)
- `https://status.claude.com/api/v2/summary.json` (Claude)
- `https://www.google.com/appsstatus/dashboard/incidents.json` (Gemini)
- `https://status.perplexity.com/api/v2/summary.json` (Perplexity)
- `https://status.mistral.ai/api/v2/summary.json` (Le Chat)

Algol checks them when the browser starts or the extension is installed, then every 5 minutes. It skips a check while your device is offline. If a feed keeps failing, Algol waits longer between attempts, up to 30 minutes.

These requests carry no cookies, prompts, drafts, settings or browsing data. The status page provider can see your IP address and the request, as with any website you visit.

## Chat pages

On the supported chat sites, Algol reads the prompt box to save your draft and looks for error and usage-limit messages on the page. These signals stay in your browser and are never sent anywhere.

When you move a prompt to another AI, Algol opens that service in a tab and pastes the text into its prompt box. Nothing is sent until you press send, unless you turn on auto-send. If you turn on "Bring context", Algol also copies the last few messages of the current conversation into the new prompt, only when you click to switch.

## Permissions

- `storage`: keeps your settings and the latest status of each service on your device.
- `alarms`: schedules the status checks.
- Access to the five status feeds above: lets Algol read them. Browsers grant this access for the whole site, so your browser may list it as access to status.openai.com, status.claude.com, www.google.com, status.perplexity.com and status.mistral.ai. Algol requests only the feed URLs.

Notifications are optional. Algol asks for that permission only when you turn notifications on in Settings.
