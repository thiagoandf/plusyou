/**
 * A tag is a plain string. An optional "group:" prefix ("cuisine:thai",
 * "meal:dinner") lets the UI show related tags together.
 */
export function normalizeTag(raw: string): string {
  const clean = raw.toLowerCase().replace(/\s+/g, " ").trim();
  const colon = clean.indexOf(":");
  if (colon === -1) return clean;
  const group = clean.slice(0, colon).trim();
  const name = clean.slice(colon + 1).trim();
  return group && name ? `${group}:${name}` : group || name;
}

export function splitTag(tag: string): { group: string | null; name: string } {
  const colon = tag.indexOf(":");
  return colon === -1
    ? { group: null, name: tag }
    : { group: tag.slice(0, colon), name: tag.slice(colon + 1) };
}
