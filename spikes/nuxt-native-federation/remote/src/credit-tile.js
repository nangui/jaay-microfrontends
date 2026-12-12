// Plain render function: the esbuild adapter documents no .vue (SFC) loader.
import { defineComponent, h, ref } from 'vue';

export default defineComponent({
  name: 'CreditTile',
  props: { shop: { type: String, required: true } },
  setup(props) {
    const count = ref(0);
    return () => h('button', { class: 'credit-tile', onClick: () => count.value++ },
      `Crédit client (${props.shop}) · clics : ${count.value}`);
  },
});
