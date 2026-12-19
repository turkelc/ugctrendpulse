// How a topic / hashtag name is stored. Pure functions, tested in src/test/topicName.test.ts.

// Stray at either end: punctuation, brackets, spaces, symbols and emoji (with their
// joiners and variation marks). Letters, digits and the accents attached to them stay.
const EDGE = "[\\p{P}\\p{S}\\p{Z}\\p{C}\\s\\uFE0E\\uFE0F\\u20E3]+";
const EDGE_RE = new RegExp(`^${EDGE}|${EDGE}$`, "gu");

/** A topic name without "#", brackets, other punctuation or emoji at its start or end ("türkdizisi]" -> "türkdizisi"). */
export function cleanTopicName(raw: unknown): string {
  return String(raw ?? "").replace(EDGE_RE, "");
}

/**
 * Cleans the name of every row, drops rows left without a name and merges rows
 * that now share a key: the best-ranked row stays and takes the larger counts.
 */
export function mergeTopicRows<T extends Record<string, any>>(
  rows: T[],
  nameField: keyof T & string,
  keyOf: (row: T) => string,
): T[] {
  const merged = new Map<string, T>();
  for (const raw of rows) {
    const name = cleanTopicName(raw[nameField]);
    if (!name) continue;
    const row = { ...raw, [nameField]: name } as T;
    const key = keyOf(row);
    const kept = merged.get(key);
    if (!kept) { merged.set(key, row); continue; }
    const better = (row.rank ?? Infinity) < (kept.rank ?? Infinity) ? row : kept;
    const other = better === row ? kept : row;
    merged.set(key, {
      ...better,
      view_count: Math.max(better.view_count ?? 0, other.view_count ?? 0),
      video_count: Math.max(better.video_count ?? 0, other.video_count ?? 0),
    });
  }
  return [...merged.values()];
}
