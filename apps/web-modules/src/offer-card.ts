import { defineComponent, h, type PropType } from 'vue';
import { DESCRIPTION, formatCharge, formatFcfa } from '@jaay/web-kit/format.js';
import { icon } from '@jaay/web-kit/icons.js';
import type { ShopModule } from './types.js';

export type PurchaseState = 'idle' | 'starting' | 'pending' | 'slow' | 'failed' | 'error';

/**
 * A module to buy, in three steps: to buy → « Paiement reçu, activation… » after Polar → active
 * (the row then leaves this list for the app order). Shows the FCFA price and what Polar charges.
 */
export default defineComponent({
  name: 'OfferCard',
  props: {
    module: { type: Object as PropType<ShopModule>, required: true },
    state: { type: String as PropType<PurchaseState>, default: 'idle' },
  },
  emits: { buy: () => true },
  setup(props, { emit }) {
    return () => {
      const m = props.module;
      const waiting = props.state === 'pending' || props.state === 'slow';
      return h('section', { class: 'card jm-offer', 'aria-label': m.name }, [
        h('header', [h('span', { class: 'ico' }, icon(m.key)), h('h3', m.name)]),
        h('p', { class: 'eyebrow' }, DESCRIPTION[m.key]),
        m.priceFcfa && h('p', { class: 'jm-price' }, [h('span', { class: 'num' }, formatFcfa(m.priceFcfa)), ' ', h('small', { style: 'display:inline' }, 'FCFA / mois')]),
        m.charged && h('small', `Prélevé par Polar : ${formatCharge(m.charged)} / mois.`),
        waiting
          ? h('p', { class: 'jm-pending' }, [h('span', { class: 'jm-dot' }), 'Paiement reçu, activation…'])
          : null,
        props.state === 'slow'
          ? h('small', 'L’activation prend plus de temps que prévu. Elle se fera dès que Polar confirme le paiement ; vous pouvez quitter cette page.')
          : null,
        props.state === 'failed' ? h('p', { class: 'form-error', role: 'alert' }, 'Paiement non abouti, rien n’a été débité.') : null,
        props.state === 'error' ? h('p', { class: 'form-error', role: 'alert' }, 'Le paiement n’a pas pu démarrer. Réessayez dans un instant.') : null,
        waiting
          ? null
          : h('button', {
              type: 'button', class: 'btn primary inline', 'aria-label': `Acheter ${m.name}`,
              disabled: props.state === 'starting', onClick: () => emit('buy'),
            }, props.state === 'starting' ? 'Ouverture de Polar…' : 'Acheter'),
      ]);
    };
  },
});
