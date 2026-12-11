import { defineComponent, h, onMounted, ref, shallowRef, type PropType } from 'vue';
import type { Api, User } from './types.js';

const ROLE: Record<User['role'], string> = { manager: 'gérant·e', cashier: 'caissier·ère', super_admin: 'super-admin', demo: 'démo' };

/** Every user, 100 at a time by nextCursor. */
export default defineComponent({
  name: 'UsersList',
  props: { api: { type: Object as PropType<Api>, required: true } },
  setup(props) {
    const users = shallowRef<User[]>([]);
    const next = ref<string | null | undefined>(undefined);
    const loading = ref(false);
    const error = ref('');

    async function more() {
      loading.value = true;
      error.value = '';
      const query = next.value ? { cursor: next.value } : {};
      const { data } = await props.api.GET('/admin/users', { params: { query } }).catch(() => ({ data: undefined }));
      loading.value = false;
      if (!data) return void (error.value = 'Les utilisateurs n’ont pas pu être chargés.');
      users.value = [...users.value, ...data.items];
      next.value = data.nextCursor;
    }
    onMounted(more);

    return () =>
      h('section', { class: 'card ja-panel', 'aria-labelledby': 'ja-users' }, [
        h('h2', { id: 'ja-users' }, 'Utilisateurs'),
        next.value === undefined && loading.value ? h('p', { class: 'eyebrow' }, 'Chargement…') : null,
        next.value !== undefined && !users.value.length ? h('p', { class: 'eyebrow' }, 'Aucun utilisateur.') : null,
        h('ul', { class: 'ja-users' }, users.value.map((u) => h('li', { key: u.id }, [
          h('span', u.login), h('span', { class: 'eyebrow' }, u.shopName ?? 'Plateforme'), h('span', { class: 'eyebrow' }, ROLE[u.role]),
        ]))),
        error.value ? h('p', { class: 'form-error', role: 'alert' }, error.value) : null,
        next.value ? h('button', { type: 'button', class: 'btn primary inline', disabled: loading.value, onClick: more }, 'Charger plus') : null,
      ]);
  },
});
