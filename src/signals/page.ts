import type { Site } from "@/sites/site";
import { MAX_NOTICE_LENGTH, classifyNotice, type PageSignal } from "./notice";

// The sidebar holds chat titles, tooltips repeat button names, and Algol's own dock says
// things of its own.
const NEVER_READ = [
  "nav",
  "aside",
  "algol-dock",
  '[role="tooltip"]',
  "textarea",
  '[contenteditable="true"]',
];

// A notice's sentence can be split across a few nested elements.
const NOTICE_DEPTH = 3;

export interface Found {
  element: Element;
  signal: PageSignal;
  // The site is retrying: an error only if the element stays.
  recovering?: true;
}

// Screen-reader-only text is 1 px wide and high.
export function isVisible(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect();
  return width > 1 && height > 1 && element.checkVisibility({ visibilityProperty: true });
}

// The answer, the user's own messages and the prompt box are never read.
export function isExcluded(site: Site, element: Element): boolean {
  const selector = [...site.answerText, ...site.userMessage, ...site.promptBox, ...NEVER_READ];
  return element.closest(selector.join(", ")) !== null;
}

// A marker may sit on the user's message, which is how Claude shows a failed send.
function isMarkerExcluded(site: Site, element: Element): boolean {
  return element.closest([...site.answerText, ...site.promptBox, "algol-dock"].join(", ")) !== null;
}

// The signals in elements the site has just added or marked.
export function signalsIn(site: Site, records: readonly MutationRecord[], now: number): Found[] {
  const markers = new Set<Element>();
  const texts = new Set<Element>();
  for (const record of records) {
    if (record.type === "attributes" && record.target instanceof Element)
      markers.add(record.target);
    if (record.type === "characterData" && record.target.parentElement) {
      texts.add(record.target.parentElement);
    }
    for (const node of record.addedNodes) collect(site, node, markers, texts);
  }
  return [...markerSignals(site, markers), ...noticeSignals(site, texts, now)];
}

function collect(site: Site, node: Node, markers: Set<Element>, texts: Set<Element>): void {
  if (node instanceof Text && node.parentElement) texts.add(node.parentElement);
  if (!(node instanceof Element)) return;
  const selector = [...site.errorMarkers, ...site.recoveryMarkers].join(", ");
  const marked = node.closest(selector);
  if (marked) markers.add(marked);
  for (const inside of node.querySelectorAll(selector)) markers.add(inside);
  if (isExcluded(site, node)) return;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (text.parentElement && text.nodeValue?.trim()) texts.add(text.parentElement);
  }
}

function markerSignals(site: Site, candidates: Set<Element>): Found[] {
  const failed = site.errorMarkers.join(", ");
  const recovering = site.recoveryMarkers.join(", ");
  const found: Found[] = [];
  for (const element of candidates) {
    const isRecovering = recovering !== "" && element.matches(recovering);
    if (!(isRecovering || element.matches(failed)) || isMarkerExcluded(site, element)) continue;
    if (!showsAnything(element)) continue;
    found.push({ element, signal: { kind: "error" }, ...(isRecovering && { recovering: true }) });
  }
  return found;
}

// A custom element can be laid out as an empty inline box around what it shows.
function showsAnything(element: Element): boolean {
  return isVisible(element) || [...element.querySelectorAll("*")].some(isVisible);
}

function noticeSignals(site: Site, candidates: Set<Element>, now: number): Found[] {
  const found: Found[] = [];
  for (const start of candidates) {
    if (isExcluded(site, start)) continue;
    // The text itself must show, not only an element around it.
    const notice = noticeAround(site, start, now);
    if (notice && isVisible(start) && isVisible(notice.element)) found.push(notice);
  }
  return found;
}

// The outermost of the nearby elements whose whole text is a known notice, so that a
// message split across elements is read with its reset time. An ignored one ends the search.
function noticeAround(site: Site, start: Element, now: number): Found | undefined {
  let found: Found | undefined;
  let element: Element | null = start;
  for (let depth = 0; element && depth < NOTICE_DEPTH; depth++, element = element.parentElement) {
    if (element.textContent.length >= MAX_NOTICE_LENGTH) break;
    const signal = classifyNotice(site.notices, element.textContent, now);
    if (signal === "ignore") return undefined;
    if (signal === "recovering") found = { element, signal: { kind: "error" }, recovering: true };
    else if (signal) found = { element, signal };
  }
  return found;
}
