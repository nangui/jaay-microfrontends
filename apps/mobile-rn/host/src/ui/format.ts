// French formats of the mockups. Written out rather than Intl: same output on Hermes, iOS and Android.

const NBSP = ' ';
const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** 48500 → « 48 500 », thousands grouped with a non-breaking space. */
export function fcfa(amount: number): string {
  return String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** 48500 → ['48', '500']: the groups, for a separator drawn in another font (see Amount). */
export function fcfaGroups(amount: number): string[] {
  return fcfa(amount).split(NBSP);
}

/** « Mercredi 16 déc. », the phone's own day. */
export function frenchDay(date: Date): string {
  return `${DAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** « Aucune vente », « 1 vente », « 23 ventes ». */
export function count(n: number, words: { none: string; one: string; many: string }): string {
  if (n === 0) return words.none;
  return `${n} ${n === 1 ? words.one : words.many}`;
}
