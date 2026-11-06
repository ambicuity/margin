// Where dropped embeds go: a content block must be alone on its line, so a drop
// inside a line goes after that line instead of splitting it. Shared by the drop
// itself (features/document/fileDrop.ts) and the drop indicator
// (editor/extensions/dropTarget.ts), so the two never disagree.

export function embedTarget(text: string, at: number): number {
  const pos = Math.max(0, Math.min(at, text.length));
  const lineStart = text.lastIndexOf('\n', pos - 1) + 1;
  if (pos === lineStart) return pos;
  const nextLine = text.indexOf('\n', pos);
  return nextLine === -1 ? text.length : nextLine + 1;
}
