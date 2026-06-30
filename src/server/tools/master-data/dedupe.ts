export function dedupeByKey<T>(rows: T[], keyOf: (row: T) => string): { kept: T[]; duplicates: T[] } {
  const seen = new Set<string>();
  const kept: T[] = [];
  const duplicates: T[] = [];
  for (const row of rows) {
    const k = keyOf(row);
    if (seen.has(k)) duplicates.push(row);
    else { seen.add(k); kept.push(row); }
  }
  return { kept, duplicates };
}
