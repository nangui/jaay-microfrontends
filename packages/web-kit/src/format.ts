import type { components } from '@jaay/contract/schema';

type ShopModule = components['schemas']['ShopModule'];

/** 184500 → "184 500" with a no-break space (U+00A0), as in the host. */
export function formatFcfa(amount: number): string {
  // Whole francs; a value that is not a number reads 0 rather than "NaN". BigInt avoids "1e+21".
  const whole = Number.isFinite(amount) ? Math.round(amount) : 0;
  return (whole < 0 ? '-' : '') + BigInt(Math.abs(whole)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** The thousand groups of formatFcfa, for FcfaAmount.vue: 1204000 → ["1", "204", "000"]. */
export function fcfaGroups(amount: number): string[] {
  return formatFcfa(amount).split('\u00a0');
}

/** Polar's amount in minor units → "7,62 €". */
export function formatCharge({ amount, currency }: NonNullable<ShopModule['charged']>): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: currency.toUpperCase() }).format(amount / 100);
}

export function formatSeconds(ms: number): string {
  return ms < 100 ? 'moins de 0,1 s' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
}

export function priceLine(m: ShopModule): string {
  return m.priceFcfa ? `${formatFcfa(m.priceFcfa)} FCFA / mois` : 'Inclus';
}

export const DESCRIPTION: Record<ShopModule['key'], string> = {
  till: 'Ventes, panier, total du jour.',
  catalog: 'Produits, quantités, alertes.',
  credit: 'Le carnet des dettes, relié à la caisse.',
};
