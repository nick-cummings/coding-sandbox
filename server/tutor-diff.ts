/** A compact, bounded line-based diff for consecutive tutor-submission snapshots. */
export function summarizeRevisionDiff(previous: string, current: string): string {
  if (previous === current) return "No code edits since the previous tutor question.";
  const oldLines = previous.split(/\r?\n/);
  const newLines = current.split(/\r?\n/);
  let start = 0;
  while (
    start < oldLines.length &&
    start < newLines.length &&
    oldLines[start] === newLines[start]
  ) start++;
  let oldEnd = oldLines.length;
  let newEnd = newLines.length;
  while (
    oldEnd > start &&
    newEnd > start &&
    oldLines[oldEnd - 1] === newLines[newEnd - 1]
  ) {
    oldEnd--;
    newEnd--;
  }
  function lines(prefix: "-" | "+", changed: string[]): string[] {
    if (changed.length <= 12) return changed.map((value) => prefix + value);
    return [
      ...changed.slice(0, 6).map((value) => prefix + value),
      prefix + `... (${changed.length - 12} changed lines omitted)`,
      ...changed.slice(-6).map((value) => prefix + value),
    ];
  }
  const removed = oldLines.slice(start, oldEnd);
  const added = newLines.slice(start, newEnd);
  const diff = [
    `Compared with previous tutor question, starting at old line ${start + 1}:`,
    ...lines("-", removed),
    ...lines("+", added),
  ].join("\n");
  return diff.length <= 3_000 ? diff : diff.slice(0, 3_000) + "\n... (diff truncated)";
}
