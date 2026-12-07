# Privacy

Algol has no account, ads, analytics, telemetry, crash reporting or tracking. It has no server of its own and runs no remote code. All of its code ships inside the extension package.

## What Algol stores

Your settings stay in your browser's local extension storage. The latest status of each service is stored there too: its status, the title, link and time of a current incident, when it was last checked and how many checks failed in a row.

While you type in the prompt box of ChatGPT, Claude or Gemini, Algol saves the unsent text (up to 100,000 characters) and the time it was saved. The draft is kept in the browser's session storage, which stays in memory and is erased when the browser closes. Each draft belongs to one site in one tab, and only that site in that tab can get it back. Algol deletes a draft when the text appears in the conversation as a sent message, when you choose Dismiss on the restore notice, when you close the tab, or when you close the browser. Drafts are never sent anywhere and never written to logs. You can turn this off in Settings ("Save what I type so I can restore it"): Algol then saves nothing you type and deletes the drafts it kept. Moving a prompt still works; it reads the prompt box at that moment.

When a chat page shows an error, a usage limit or a warning that a limit is near (see Chat pages), Algol stores, for that service, only the kind of message, the time it saw it, and, when the page states them, the time the limit resets and how many messages are left. It never stores the message's text. This record is in local extension storage. Algol deletes an error after 10 minutes, a limit at its reset time (or after 12 hours when the page names none), and a warning at its reset time (or after 1 hour). An answer to a prompt you sent on that site deletes its error and limit at once. You can turn this off in Settings ("Notice errors and usage limits on chat pages"): Algol then watches no messages on chat pages and deletes what it had noticed.

When you move a prompt to another AI, Algol keeps the text (up to 100,000 characters), the AI it came from and the time in session storage, for the one new tab it opens. Only that tab can take it, and taking it deletes it. If the tab does not take it, Algol deletes it after 60 seconds, or sooner when the tab closes. The text is never sent anywhere and never written to logs; it goes only into the prompt box of that tab, where nothing is sent until you press send.

If you turn on alerts in Settings, Algol also stores, for each pinned AI, whether it last told you that the AI was down or back, and when, so it notifies at most once every 30 minutes. When a usage limit names its reset time, Algol sets a browser alarm for that time, named after the AI; an answer on that site cancels it. Algol also stores that it has shown the welcome page, so it opens only once.

Settings has a "Reset everything" button. After you confirm, Algol deletes everything it keeps in local and session storage, including drafts, a prompt being moved, statuses and what it noticed on chat pages, puts the default settings back, and starts its status checks again.

## Network requests

The only network requests Algol makes are GET requests to these official status feeds:

- `https://status.openai.com/api/v2/summary.json` (ChatGPT)
- `https://status.claude.com/api/v2/summary.json` (Claude)
- `https://www.google.com/appsstatus/dashboard/incidents.json` (Gemini)
- `https://status.perplexity.com/api/v2/summary.json` (Perplexity)

Algol checks them when the browser starts or the extension is installed, then every 5 minutes, or every 2, 10 or 15 minutes if you choose so in Settings. It also checks them when you press refresh in the popup, and when you open the popup and the last check is older than that interval. It skips a check while your device is offline. If a feed keeps failing, Algol waits longer between attempts, up to 30 minutes.

The popup itself makes no network requests and loads no remote fonts or images. When the active tab is ChatGPT, Claude or Gemini, the popup asks Algol's script on that page for the prompt box text, or the tab's saved draft, and shows its length and the start of it. The preview exists only while the popup is open and is never sent or logged; the popup learns no other tab's address or content. Clicking a service in the popup opens its chat page in a new tab, as any link does. The Settings page makes no network requests either; its "View source on GitHub" link opens GitHub in a new tab only when you click it. Moving a prompt opens the new-chat page of the AI you move it to, in a new tab, in the same way; the prompt is not part of that page's address.

These requests carry no cookies, prompts, drafts, settings or browsing data.

The welcome page that opens after you install Algol, and its notifications, make no network requests. A notification is made by your browser on your device, from what Algol already stored; nothing is sent anywhere to show it. The status page provider can see your IP address and the request, as with any website you visit.

## Chat pages

On chatgpt.com, claude.ai and gemini.google.com, Algol reads the prompt box to save your draft, and looks for your sent message to know when to delete it. After a reload it offers to restore the draft, showing only its length and when it was saved. When the official status of the site is degraded or down, when the page has just shown an error, or when you have reached its usage limit, it shows a notice above the prompt box offering to move your prompt; that notice uses what Algol already stored and makes no request. When you move a prompt, Algol reads the prompt box of that tab once, and pastes the text into the new tab's prompt box.

Unless you turn off chat page detection in Settings, Algol also watches the visible messages these pages add, to notice a failed send, an error message, a usage limit and its reset time, or a warning that a limit is near. It reads short messages that are shown on screen and appear after the page has loaded, not the conversation history the page shows when it opens, and skips the AI's answers, your own messages, the prompt box, the side bars and hidden text. It ignores errors while your device is offline, because then the cause is your connection. To know that the site works again, it notes when an answer appears after you send a prompt, without reading the answer. Algol never reads a site's settings or usage pages, and never calls a site's own usage services: it only sees what the chat page shows you. Nothing Algol reads on these pages leaves your browser.

## Permissions

- `storage`: keeps your settings, the latest status of each service, and the errors and limits noticed on chat pages on your device.
- `alarms`: schedules the status checks, and the notification when a usage limit resets.
- `notifications` (optional): asked for only when you turn on an alert in Settings, so the browser can show it. You can refuse it, or remove it later in your browser's extension settings; the alerts then stay off. When you turn both alerts off, Algol gives the permission back, and asks again if you turn one on.

Algol has no host permissions. Its content script runs only on chatgpt.com, claude.ai and gemini.google.com, in the top frame of the page, to save, restore and move your prompt and to notice errors and usage limits; your browser lists this as access to those three sites. The status feeds above allow requests from any site, so reading them needs no extra permission.
