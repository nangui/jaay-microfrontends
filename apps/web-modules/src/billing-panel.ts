import { defineComponent, h, ref, type PropType } from 'vue';
import { formatCharge, priceLine } from '@jaay/web-kit/format.js';
import type { Api, Navigate, ShopModule } from './types.js';

/** Subscriptions in progress; invoices, card and cancellation are on Polar's customer portal. */
export default defineComponent({
  name: 'BillingPanel',
  props: {
    api: { type: Object as PropType<Api>, required: true },
    modules: { type: Array as PropType<ShopModule[]>, required: true },
    navigate: { type: Function as PropType<Navigate>, required: true },
    showModules: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const error = ref('');
    const opening = ref(false);
    // A shop that never bought has no portal: that is not an error, and retrying will not help.
    const noBilling = ref(false);

    async function open() {
      error.value = '';
      opening.value = true;
      try {
        const { data, error: refused } = await props.api.POST('/shops/me/billing/portal');
        if (data) return props.navigate(data.url);
        if (refused?.error.code === 'no_billing') noBilling.value = true;
        else error.value = 'Le portail n’a pas pu s’ouvrir. Réessayez.';
      } catch {
        error.value = 'Impossible de joindre Jaay. Vérifiez votre connexion et réessayez.';
      }
      opening.value = false;
    }

    return () => {
      const paid = props.modules.filter((m) => m.active && m.source === 'subscription');
      return h('section', { class: 'card jm-panel form', 'aria-labelledby': 'jm-billing' }, [
        h('h2', { id: 'jm-billing' }, 'Facturation'),
        paid.length
          ? h('ul', { class: 'jm-users' }, paid.map((m) => h('li', { key: m.key }, [
              h('span', m.name),
              h('span', { class: 'eyebrow num' }, m.charged ? `${priceLine(m)} · ${formatCharge(m.charged)} prélevés` : priceLine(m)),
            ])))
          : h('p', { class: 'eyebrow' }, 'Aucun abonnement en cours. Caisse et Catalogue & stock sont inclus.'),
        h('p', { class: 'eyebrow' }, 'Factures, carte de paiement et résiliation se gèrent sur Polar, notre prestataire de paiement.'),
        error.value ? h('p', { class: 'form-error', role: 'alert' }, error.value) : null,
        noBilling.value
          ? [
              h('p', { role: 'status' }, 'Aucune facture pour l’instant. Le portail Polar sera disponible après votre premier achat.'),
              h('button', { type: 'button', class: 'btn secondary inline', onClick: props.showModules }, 'Voir les modules'),
            ]
          : h('button', { type: 'button', class: 'btn primary inline', disabled: opening.value, onClick: open }, 'Ouvrir le portail Polar'),
      ]);
    };
  },
});
