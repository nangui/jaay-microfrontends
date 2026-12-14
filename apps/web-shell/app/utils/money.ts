/**
 * 184500 → "184 500", thousands separated by a no-break space (U+00A0), as the tokens require.
 * Intl's fr-FR format uses a narrow no-break space (U+202F) instead, so it is not used.
 */
export function formatFcfa(amount: number): string {
  // Whole francs; a value that is not a number reads 0 rather than "NaN". BigInt avoids "1e+21".
  const whole = Number.isFinite(amount) ? Math.round(amount) : 0;
  return (whole < 0 ? '-' : '') + BigInt(Math.abs(whole)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * The thousand groups of formatFcfa: 1204000 → ["1", "204", "000"]. In IBM Plex Mono a no-break
 * space is a full digit wide, so the template draws it in the body font (`.sep`), between groups.
 */
export function fcfaGroups(amount: number): string[] {
  return formatFcfa(amount).split('\u00a0');
}
