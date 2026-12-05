// A shadow root keeps the page's styles out of Algol's UI and ours out of the page.
// Nothing here assigns innerHTML, which pages with Trusted Types (Gemini) would refuse.
export interface ShadowMount {
  host: HTMLElement;
  root: HTMLElement;
}

export function mountInShadow(tag: string, css: string, parent: HTMLElement): ShadowMount {
  for (const old of document.querySelectorAll(tag)) old.remove();
  const host = document.createElement(tag);
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = css;
  const root = document.createElement("div");
  shadow.append(style, root);
  parent.append(host);
  return { host, root };
}
