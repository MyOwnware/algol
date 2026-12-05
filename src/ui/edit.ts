// execCommand is deprecated, but it is the one way to add text that editors such as
// ProseMirror and Quill handle as typing, with each line break as a new paragraph.
export function insertText(box: HTMLElement, text: string): void {
  box.focus();
  const selection = getSelection();
  if (box instanceof HTMLTextAreaElement) box.select();
  else selection?.selectAllChildren(box);
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- no replacement exists for this
  if (!document.execCommand("insertText", false, text)) {
    throw new Error("The browser refused to insert the text");
  }
  if (box instanceof HTMLTextAreaElement) box.setSelectionRange(box.value.length, box.value.length);
  else selection?.collapseToEnd();
}

// claude.ai turns the Clipboard API off with Permissions-Policy, which does not cover the
// copy command. It must run inside the click that asked for it.
export function copyText(text: string): void {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("aria-hidden", "true");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- no replacement exists for this
  const copied = document.execCommand("copy");
  area.remove();
  if (!copied) throw new Error("The browser refused to copy the text");
}
