/** Saves a file as the browser saves any download. */
export function saveFile(name: string, content: Blob): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function csvFile<Column extends string>(
  columns: readonly Column[],
  rows: readonly Readonly<Record<Column, string | null>>[],
): Blob {
  const lines = [columns, ...rows.map((row) => columns.map((column) => row[column] ?? ''))];
  return new Blob([lines.map((cells) => `${cells.map(quoted).join(',')}\n`).join('')], {
    type: 'text/csv',
  });
}

function quoted(cell: string): string {
  return `"${cell.replaceAll('"', '""')}"`;
}
