import messages from "../../public/_locales/en/messages.json";

interface Entry {
  message: string;
  placeholders?: Record<string, { content: string }>;
}

// The fake browser has no i18n, so tests read the real English messages like the browser does.
export function getMessage(key: string, substitutions?: string | (string | number)[]): string {
  const entry = (messages as Record<string, Entry | undefined>)[key];
  if (entry === undefined) throw new Error(`Missing message "${key}"`);
  const values =
    typeof substitutions === "string" ? [substitutions] : (substitutions ?? []).map(String);
  return entry.message.replace(/\$(\w+)\$/g, (_, name: string) => {
    const content = entry.placeholders?.[name.toLowerCase()]?.content ?? "";
    return content.replace(/\$(\d)/g, (_match, index: string) => values[Number(index) - 1] ?? "");
  });
}
