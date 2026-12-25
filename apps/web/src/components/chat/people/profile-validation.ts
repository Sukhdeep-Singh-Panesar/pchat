export function normalizeSearch(value: string): string {
  return value.trim().replace(/^@/u, "").trim().replace(/\s+/gu, " ");
}

export function searchError(query: string): string | undefined {
  const length = [...query].length;
  if (length < 2 || length > 80 || query.includes("\0")) {
    return "Enter 2–80 characters with no null characters.";
  }
}

export function displayNameError(name: string): string | undefined {
  if (!name || [...name].length > 80) {
    return "Enter a display name between 1 and 80 characters.";
  }
}
