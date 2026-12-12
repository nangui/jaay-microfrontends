import { computed, defineComponent, h, onMounted, ref, shallowRef, type PropType } from 'vue';
import { formatFcfa } from '@jaay/web-kit/format.js';
import type { Api, Sale } from './types.js';

const ROW = 44;
const VIEW = 560;
const OVERSCAN = 10;
const LIMIT = 200;
/** Fetch the next page when the window gets this close to the last loaded row. */
const AHEAD = 40;

const when = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Dakar' });

/**
 * Every sale, newest first (120,000 in the demo): pages of 200 by nextCursor, and only the rows in
 * view (about 33) are in the DOM.
 */
export default defineComponent({
  name: 'SalesHistory',
  props: { api: { type: Object as PropType<Api>, required: true } },
  setup(props) {
    const items = shallowRef<Sale[]>([]);
    const next = ref<string | null | undefined>(undefined); // undefined: first page not loaded yet
    const loading = ref(false);
    const error = ref('');
    const top = ref(0);

    async function more() {
      if (loading.value || next.value === null) return;
      loading.value = true;
      error.value = '';
      const query = next.value ? { cursor: next.value, limit: LIMIT } : { limit: LIMIT };
      const { data } = await props.api.GET('/admin/sales', { params: { query } }).catch(() => ({ data: undefined }));
      loading.value = false;
      if (!data) return void (error.value = 'Les ventes n’ont pas pu être chargées.');
      items.value = [...items.value, ...data.items];
      next.value = data.nextCursor;
    }

    const range = computed(() => {
      const first = Math.max(0, Math.floor(top.value / ROW) - OVERSCAN);
      const last = Math.min(items.value.length, Math.ceil((top.value + VIEW) / ROW) + OVERSCAN);
      return { first, last };
    });

    function onScroll(e: Event) {
      top.value = (e.target as HTMLElement).scrollTop;
      if (range.value.last >= items.value.length - AHEAD) void more();
    }

    onMounted(more);

    return () => {
      const { first, last } = range.value;
      return h('section', { class: 'card ja-panel', 'aria-labelledby': 'ja-sales' }, [
        h('header', { class: 'ja-head' }, [
          h('h2', { id: 'ja-sales' }, 'Historique des ventes'),
          h('span', { class: 'ja-note' }, `${formatFcfa(items.value.length)} chargées${next.value === null ? ', tout est là' : ', la suite au défilement'}`),
        ]),
        h('div', { class: 'ja-sale ja-cols', 'aria-hidden': 'true' }, [h('span', { class: 'ja-when' }, 'Date'), h('span', 'Commerce'), h('span', 'Montant')]),
        h('div', { class: 'ja-scroller', tabindex: 0, onScroll }, h('ul', {
          class: 'ja-rows', 'aria-label': 'Historique des ventes', style: { height: `${items.value.length * ROW}px` },
        }, items.value.slice(first, last).map((s, i) => h('li', {
          key: s.id, class: 'ja-sale', style: { top: `${(first + i) * ROW}px` },
          'aria-posinset': first + i + 1, 'aria-setsize': next.value === null ? items.value.length : -1,
        }, [
          h('span', { class: 'ja-when eyebrow' }, when.format(new Date(s.createdAt))),
          h('span', s.shopName),
          h('span', { class: 'ja-amount' }, [h('span', { class: 'num' }, formatFcfa(s.totalFcfa)), h('small', ' FCFA')]),
        ])))),
        loading.value ? h('p', { class: 'eyebrow', 'aria-live': 'polite' }, 'Chargement des ventes…') : null,
        error.value ? h('p', { class: 'form-error', role: 'alert' }, [error.value, ' ', h('button', { type: 'button', class: 'link', onClick: more }, 'Réessayer')]) : null,
      ]);
    };
  },
});
