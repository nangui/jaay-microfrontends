import { defineComponent, h, ref, watch, type PropType } from 'vue';
import AppPreview from '@jaay/web-kit/app-preview.js';
import { icon } from '@jaay/web-kit/icons.js';
import type { AdminShop, Api, ShopModule } from './types.js';

/**
 * One shop's modules with on/off switches (also the kill switch in an incident) and a read-only
 * preview of its app. The back-office has no live connection: it shows the state after its own change.
 */
export default defineComponent({
  name: 'ShopPanel',
  props: {
    api: { type: Object as PropType<Api>, required: true },
    shop: { type: Object as PropType<AdminShop>, required: true },
    readOnly: { type: Boolean, required: true },
  },
  emits: { changed: (_shopId: string, _key: string, _active: boolean) => true },
  setup(props, { emit }) {
    const modules = ref<ShopModule[] | null>(null);
    const saving = ref<string | null>(null);
    const error = ref('');
    const notice = ref('');
    const fresh = ref<ShopModule['key'] | null>(null);

    async function load(id: string) {
      modules.value = null;
      error.value = notice.value = '';
      fresh.value = null;
      const { data } = await props.api.GET('/admin/shops/{shopId}/modules', { params: { path: { shopId: id } } }).catch(() => ({ data: undefined }));
      if (props.shop.id !== id) return;
      if (data) modules.value = data.modules;
      else error.value = 'Les modules de ce commerce n’ont pas pu être chargés.';
    }
    watch(() => props.shop.id, load, { immediate: true });

    async function toggle(m: ShopModule) {
      if (props.readOnly || saving.value) return;
      // The shop this change is for: the user may pick another shop before the answer comes.
      const shop = props.shop;
      saving.value = m.key;
      error.value = '';
      notice.value = 'Enregistrement…';
      const { data } = await props.api
        .PATCH('/admin/shops/{shopId}/modules/{key}', { params: { path: { shopId: shop.id, key: m.key } }, body: { active: !m.active } })
        .catch(() => ({ data: undefined }));
      saving.value = null;
      if (data) emit('changed', shop.id, m.key, data.active);
      if (props.shop.id !== shop.id) return;
      if (!data) {
        notice.value = '';
        error.value = `${m.name} n’a pas été modifié. Réessayez.`;
        return;
      }
      // The answer carries the module's new position (turned on: last, as for a purchase).
      modules.value = (modules.value ?? [])
        .map((x) => (x.key === data.key ? data : x))
        .sort((a, b) => Number(b.active) - Number(a.active) || a.position - b.position);
      fresh.value = data.active ? data.key : null;
      notice.value = `${m.name} ${data.active ? 'activé' : 'désactivé'} pour ${shop.name}.`;
    }

    return () => {
      const list = modules.value;
      return [
        h('section', { class: 'card ja-panel', 'aria-labelledby': 'ja-shop-title' }, [
          h('h2', { id: 'ja-shop-title' }, props.shop.name),
          list === null && !error.value ? h('p', { class: 'eyebrow' }, 'Chargement…') : null,
          ...(list ?? []).map((m) => h('div', { key: m.key, class: ['ja-mod', { fresh: m.key === fresh.value }] }, [
            h('span', { class: ['ico', { on: m.active && !m.included }] }, icon(m.key)),
            h('span', [m.name, h('small', { class: 'eyebrow', style: 'display:block' }, m.active ? (m.source === 'subscription' ? 'Abonnement' : m.source === 'admin' ? 'Activé par Jaay' : 'Inclus') : 'Inactif')]),
            h('button', {
              type: 'button', class: 'ja-switch', role: 'switch', 'aria-checked': String(m.active), 'aria-label': m.name,
              disabled: props.readOnly || saving.value === m.key, 'aria-busy': String(saving.value === m.key), onClick: () => toggle(m),
            }, h('span', { class: 'ja-sw' })),
          ])),
          h('p', { class: 'ja-saved', 'aria-live': 'polite' }, notice.value),
          error.value ? h('p', { class: 'form-error', role: 'alert' }, error.value) : null,
          h('p', { class: 'ja-note' }, 'Désactiver un module sert aussi d’interrupteur d’arrêt en cas d’incident : il disparaît des téléphones aussitôt.'),
        ]),
        list ? h(AppPreview, { modules: list.filter((m) => m.active), shopName: props.shop.name, fresh: fresh.value, caption: 'Aperçu en lecture seule. L’ordre est choisi par la gérante.' }) : null,
      ];
    };
  },
});
