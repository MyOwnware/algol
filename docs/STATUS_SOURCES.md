# Status sources

Algol reads only official, public, machine-readable status feeds. It never scrapes HTML status pages. A service without a reliable feed shows "Unknown". Checked on 2 December 2026.

| Service    | Feed URL                                                     | Format             | Notes                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------ | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ChatGPT    | `https://status.openai.com/api/v2/summary.json`              | `statuspage`       | Hosted on incident.io, which serves a Statuspage-compatible summary. The page also covers the OpenAI API. Incidents have no shortlink, so they link to the status page.                 |
| Claude     | `https://status.claude.com/api/v2/summary.json`              | `statuspage`       | Atlassian Statuspage. `status.anthropic.com` redirects here. The page also covers the Claude API and Claude Code.                                                                       |
| Gemini     | `https://www.google.com/appsstatus/dashboard/incidents.json` | `google-workspace` | Google Workspace Status Dashboard, linked from the dashboard with a published JSON schema. Filtered to the Gemini product by its stable id `npdyhgECDJ6tB66MxXyo`. About 32 KB gzipped. |
| Perplexity | `https://status.perplexity.com/api/v2/summary.json`          | `statuspage`       | Hosted on incident.io (Statuspage-compatible).                                                                                                                                          |
| Grok       | none                                                         | none               | `status.x.ai` offers only an RSS incident history. The current status is inside HTML descriptions, and the JSON API returns 403.                                                        |
| DeepSeek   | none                                                         | none               | `status.deepseek.com` offers only RSS and Atom incident history, with no current status field.                                                                                          |
| Le Chat    | `https://status.mistral.ai/api/v2/summary.json`              | `statuspage`       | Statuspage-compatible. The page lists the Mistral API, Console and Vibe, with no separate Le Chat component.                                                                            |
| Copilot    | none                                                         | none               | `status.cloud.microsoft` loads its data from an undocumented API that the page does not link.                                                                                           |

## Formats

- `statuspage`: `status.indicator` maps `none` to Working, `minor` and `maintenance` to Slow / some errors, and `major` and `critical` to Down. The first entry in `incidents` is shown as the current incident.
- `google-workspace`: an incident without `end` is ongoing. `SERVICE_OUTAGE` is Down, `SERVICE_DISRUPTION` is Slow / some errors and `SERVICE_INFORMATION` is Working.

Any other value, or a response that does not match these structures, is Unknown. Real responses are saved in `tests/fixtures/status/`.
