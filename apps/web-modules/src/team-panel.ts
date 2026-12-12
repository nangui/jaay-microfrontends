import { defineComponent, h, onMounted, reactive, ref, type PropType } from 'vue';
import type { Api, User } from './types.js';

const ROLE: Record<User['role'], string> = { manager: 'gérant·e', cashier: 'caissier·ère', super_admin: 'super-admin', demo: 'démo' };
const ERRORS: Record<number, string> = {
  409: 'Ce téléphone ou cet e-mail a déjà un compte.',
  422: 'Vérifiez le téléphone ou l’e-mail, et un mot de passe d’au moins 8 caractères.',
  403: 'Seul le compte gérant peut ajouter un compte caisse.',
};

/** The shop's team, and a form to add a cashier account. */
export default defineComponent({
  name: 'TeamPanel',
  props: { api: { type: Object as PropType<Api>, required: true } },
  setup(props) {
    const users = ref<User[] | null>(null);
    const form = reactive({ login: '', password: '' });
    const error = ref('');
    const notice = ref('');
    const sending = ref(false);

    onMounted(async () => {
      const { data } = await props.api.GET('/shops/me/users').catch(() => ({ data: undefined }));
      users.value = data?.users ?? [];
      if (!data) error.value = 'L’équipe n’a pas pu être chargée.';
    });

    async function submit(e: Event) {
      e.preventDefault();
      error.value = notice.value = '';
      sending.value = true;
      try {
        const { data, response } = await props.api.POST('/shops/me/users', { body: { ...form } });
        if (data) {
          users.value = [...(users.value ?? []), data];
          notice.value = `Compte caisse créé pour ${data.login}.`;
          form.login = form.password = '';
        } else error.value = ERRORS[response.status] ?? 'Le compte n’a pas pu être créé. Réessayez.';
      } catch {
        error.value = 'Impossible de joindre Jaay. Vérifiez votre connexion et réessayez.';
      } finally {
        sending.value = false;
      }
    }

    return () =>
      h('div', { class: 'jm-panel' }, [
        h('section', { class: 'card', 'aria-labelledby': 'jm-team' }, [
          h('h2', { id: 'jm-team' }, 'Équipe'),
          users.value === null
            ? h('p', { class: 'eyebrow' }, 'Chargement…')
            : h('ul', { class: 'jm-users' }, users.value.map((u) => h('li', { key: u.id }, [h('span', u.login), h('span', { class: 'eyebrow' }, ROLE[u.role])]))),
          users.value && !users.value.some((u) => u.role === 'cashier')
            ? h('p', { class: 'eyebrow' }, 'Aucun compte caisse pour l’instant. Ajoutez-en un pour chaque personne qui tient la caisse.')
            : null,
        ]),
        h('form', { class: 'card form', 'aria-labelledby': 'jm-add', onSubmit: submit }, [
          h('h2', { id: 'jm-add' }, 'Ajouter un compte caisse'),
          h('label', ['Téléphone ou e-mail', h('input', {
            class: 'field', name: 'login', required: true, autocomplete: 'off', value: form.login,
            onInput: (e: Event) => (form.login = (e.target as HTMLInputElement).value),
          })]),
          h('label', ['Mot de passe', h('input', {
            class: 'field', name: 'password', type: 'password', required: true, minlength: 8, autocomplete: 'new-password', value: form.password,
            onInput: (e: Event) => (form.password = (e.target as HTMLInputElement).value),
          })]),
          error.value ? h('p', { class: 'form-error', role: 'alert' }, error.value) : null,
          h('p', { class: 'jm-state', 'aria-live': 'polite' }, notice.value),
          h('button', { class: 'btn primary inline', type: 'submit', disabled: sending.value }, 'Ajouter le compte caisse'),
        ]),
      ]);
  },
});
