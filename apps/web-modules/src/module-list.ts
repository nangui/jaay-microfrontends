import { defineComponent, h, ref, type PropType } from 'vue';
import { priceLine } from '@jaay/web-kit/format.js';
import { icon } from '@jaay/web-kit/icons.js';
import type { ModuleKey, ShopModule } from './types.js';

/** The active modules in app order: drag a row, or use the arrows (keyboard). */
export default defineComponent({
  name: 'ModuleList',
  props: {
    modules: { type: Array as PropType<ShopModule[]>, required: true },
    canEdit: { type: Boolean, required: true },
    fresh: { type: String as PropType<ModuleKey | null>, default: null },
  },
  emits: { move: (_key: ModuleKey, _delta: -1 | 1) => true, reorder: (_keys: ModuleKey[]) => true },
  setup(props, { emit }) {
    const dragged = ref<ModuleKey | null>(null);
    const over = ref<ModuleKey | null>(null);

    function drop(target: ModuleKey) {
      const from = dragged.value;
      dragged.value = over.value = null;
      if (!from || from === target) return;
      const keys = props.modules.map((m) => m.key).filter((k) => k !== from);
      keys.splice(keys.indexOf(target) + (props.modules.findIndex((m) => m.key === from) < props.modules.findIndex((m) => m.key === target) ? 1 : 0), 0, from);
      emit('reorder', keys);
    }

    return () =>
      h('ol', { class: 'jm-list', 'aria-label': 'Ordre des modules dans l’app' }, props.modules.map((m, i) => {
        const small = m.key === props.fresh ? `acheté à l’instant · ${priceLine(m)}` : m.source === 'admin' ? 'Activé par Jaay' : priceLine(m);
        const handlers = props.canEdit
          ? {
              draggable: 'true',
              onDragstart: (e: DragEvent) => { dragged.value = m.key; e.dataTransfer?.setData('text/plain', m.key); },
              onDragover: (e: DragEvent) => { e.preventDefault(); over.value = m.key; },
              onDragleave: () => { if (over.value === m.key) over.value = null; },
              onDrop: (e: DragEvent) => { e.preventDefault(); drop(m.key); },
              onDragend: () => { dragged.value = over.value = null; },
            }
          : {};
        return h('li', {
          key: m.key,
          class: ['card', 'jm-row', { ro: !props.canEdit, new: m.key === props.fresh, dragging: dragged.value === m.key, over: over.value === m.key && dragged.value !== m.key }],
          ...handlers,
        }, [
          props.canEdit && h('span', { class: 'jm-grip', 'aria-hidden': 'true' }, icon('grip')),
          h('span', { class: ['ico', { on: m.key === props.fresh }] }, icon(m.key)),
          h('span', [h('span', { 'data-name': '' }, m.name), h('small', small)]),
          props.canEdit && h('span', { class: 'jm-moves' }, ([[-1, 'Monter', 'up'], [1, 'Descendre', 'down']] as const).map(([delta, verb, ic]) =>
            h('button', {
              type: 'button', class: 'jm-iconbtn', 'aria-label': `${verb} ${m.name}`, 'data-move': `${m.key}:${delta}`,
              disabled: delta === -1 ? i === 0 : i === props.modules.length - 1,
              onClick: () => emit('move', m.key, delta),
            }, icon(ic)))),
          h('span', { class: 'jm-state' }, [icon('check'), 'Actif']),
        ]);
      }));
  },
});
