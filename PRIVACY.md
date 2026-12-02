# Privacy

Algol has no account, ads, analytics, telemetry, crash reporting or tracking. It has no server of its own and runs no remote code. All of its code ships inside the extension package.

## What Algol stores

Your settings stay in your browser's local extension storage. Prompt drafts are kept in session storage and are deleted when you close the browser. If you turn on keeping drafts across restarts, they are kept in local extension storage until you send the prompt or remove the extension. Algol deletes a draft once you send it.

## Network requests

The only network requests Algol makes are GET requests to the official status pages of the AI services it supports. These requests carry no prompts, drafts, settings or browsing data. The status page provider can see your IP address and the request, as with any website you visit.

## Chat pages

On the supported chat sites, Algol reads the prompt box to save your draft and looks for error and usage-limit messages on the page. These signals stay in your browser and are never sent anywhere.

When you move a prompt to another AI, Algol opens that service in a tab and pastes the text into its prompt box. Nothing is sent until you press send, unless you turn on auto-send. If you turn on "Bring context", Algol also copies the last few messages of the current conversation into the new prompt, only when you click to switch.

## Permissions

Notifications are optional. Algol asks for that permission only when you turn notifications on in Settings.
