export const MAX_NAME = 30;

/** Tidies a typed name: no stray spaces, not too long. May come back empty. */
export function cleanName(name: string, longest = MAX_NAME): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, longest).trim();
}
