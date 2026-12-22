/** Older and newer spellings of the same place. */
const ALIASES: Record<string, string> = {
  barisal: 'barishal', chittagong: 'chattogram', comilla: 'cumilla', jessore: 'jashore', bogra: 'bogura',
};
export function normalize(text: string): string {
  const key = text.normalize('NFKC').toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{M}\p{N}+]/gu, '');
  return ALIASES[key] ?? key;
}
/** Index of the one option that means the same thing, or -1. Two different matches count as none. */
export function findOption(options: { value: string; text: string }[], wanted: string): number {
  const usable = options.map((o, i) => ({ value: o.value, text: o.text, i })).filter((o) => o.value !== '');
  const exact = usable.filter((o) => o.text.trim() === wanted.trim());
  if (exact.length) return exact[0].i;
  const key = normalize(wanted);
  const same = usable.filter((o) => key !== '' && normalize(o.text) === key);
  return new Set(same.map((o) => o.value)).size === 1 ? same[0].i : -1;
}
