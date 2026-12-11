/**
 * 184500 → "184 500", thousands separated by a no-break space (U+00A0), as the tokens require.
 * Intl's fr-FR format uses a narrow no-break space (U+202F) instead, so it is not used.
 */
export function formatFcfa(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return sign + String(Math.abs(Math.round(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
