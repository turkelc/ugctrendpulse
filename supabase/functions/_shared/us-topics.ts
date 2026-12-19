// Shared US-presence rule for AI work: a topic is eligible when it occurs on
// at least one US list, including when the same topic also occurs in TR.

export interface TopicCountryRow {
  topic?: unknown;
  country_code?: unknown;
}

export const topicKey = (value: unknown): string => String(value ?? "").toLowerCase().trim();

/** Lowercased keys of topics present on at least one US list. */
export function usTopicKeys(rows: readonly TopicCountryRow[]): Set<string> {
  const keys = new Set<string>();
  for (const row of rows) {
    const key = topicKey(row.topic);
    if (String(row.country_code ?? "").toUpperCase() === "US" && key) keys.add(key);
  }
  return keys;
}
