<script setup lang="ts">
import { ref, type FunctionalComponent } from 'vue';
import { priceLine } from '@jaay/web-kit/format.js';
import { icon } from '@jaay/web-kit/icons.js';
import type { ModuleKey, ShopModule } from './types.js';

/** The active modules in app order: drag a row, or use the arrows (keyboard). */
const props = withDefaults(defineProps<{ modules: ShopModule[]; canEdit: boolean; fresh?: ModuleKey | null }>(), { fresh: null });
const emit = defineEmits<{ move: [key: ModuleKey, delta: -1 | 1]; reorder: [keys: ModuleKey[]] }>();
const MOVES = [[-1, 'Monter', 'up'], [1, 'Descendre', 'down']] as const;
const Icon: FunctionalComponent<{ name: string }> = (p) => icon(p.name);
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

const small = (m: ShopModule) => (m.key === props.fresh ? `acheté à l’instant · ${priceLine(m)}` : m.source === 'admin' ? 'Activé par Jaay' : priceLine(m));

/** Only the manager's rows can be dragged. */
function dragHandlers(m: ShopModule) {
  if (!props.canEdit) return {};
  return {
    draggable: 'true' as const,
    onDragstart: (e: DragEvent) => { dragged.value = m.key; e.dataTransfer?.setData('text/plain', m.key); },
    onDragover: (e: DragEvent) => { e.preventDefault(); over.value = m.key; },
    onDragleave: () => { if (over.value === m.key) over.value = null; },
    onDrop: (e: DragEvent) => { e.preventDefault(); drop(m.key); },
    onDragend: () => { dragged.value = over.value = null; },
  };
}
</script>

<template>
  <ol class="jm-list" aria-label="Ordre des modules dans l’app">
    <li
      v-for="(m, i) in modules" :key="m.key"
      class="card jm-row"
      :class="{ ro: !canEdit, new: m.key === fresh, dragging: dragged === m.key, over: over === m.key && dragged !== m.key }"
      v-bind="dragHandlers(m)"
    >
      <span v-if="canEdit" class="jm-grip" aria-hidden="true"><Icon name="grip" /></span>
      <span class="ico" :class="{ on: m.key === fresh }"><Icon :name="m.key" /></span>
      <span><span data-name>{{ m.name }}</span><small>{{ small(m) }}</small></span>
      <span v-if="canEdit" class="jm-moves">
        <button
          v-for="[delta, verb, ic] in MOVES" :key="delta"
          type="button" class="jm-iconbtn" :aria-label="`${verb} ${m.name}`" :data-move="`${m.key}:${delta}`"
          :disabled="delta === -1 ? i === 0 : i === modules.length - 1"
          @click="emit('move', m.key, delta)"
        ><Icon :name="ic" /></button>
      </span>
      <span class="jm-state"><Icon name="check" />Actif</span>
    </li>
  </ol>
</template>
