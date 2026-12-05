// execCommand is deprecated, but it is the one way to add text that editors such as
// ProseMirror and Quill handle as typing, with each line break as a new paragraph.
export function insertText(box: HTMLElement, text: string): void {
  box.focus();
  const selection = getSelection();
  if (box instanceof HTMLTextAreaElement) box.select();
  else selection?.selectAllChildren(box);
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- no replacement exists for this
  if (!document.execCommand("insertText", false, text)) {
    throw new Error("The browser refused to insert the draft");
  }
  if (box instanceof HTMLTextAreaElement) box.setSelectionRange(box.value.length, box.value.length);
  else selection?.collapseToEnd();
}
