/** Existing catalog aliases, shared by local and online planning. No fuzzy address matching. */
const OWNED_PLACE_ALIASES: Record<string, string> = {
  '日月贝': 'ZS-004', '珠海大剧院': 'ZS-004', '爱情邮局': 'ZS-014', '城市客厅': 'ZS-014', '唐家湾': 'ZS-019',
};

export function matchesOwnedPlace(text: string, attractionId: string, name: string): boolean {
  const token = text.trim();
  return attractionId === token || name === token || attractionId === OWNED_PLACE_ALIASES[token];
}
