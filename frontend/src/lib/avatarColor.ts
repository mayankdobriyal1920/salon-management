/** Fallback avatar palette — records without a photo get a solid colour
 *  derived from their id. The hash keeps the colour stable across renders
 *  and pages (no jumping around on refetch) while looking random. */
const AVATAR_COLORS = [
  "#7C3AED", // violet
  "#2563EB", // blue
  "#0D9488", // teal
  "#16A34A", // green
  "#D97706", // amber
  "#E11D48", // rose
  "#DB2777", // pink
  "#4F46E5", // indigo
];

export function avatarColor(seed: string): string {
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) + hash + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}