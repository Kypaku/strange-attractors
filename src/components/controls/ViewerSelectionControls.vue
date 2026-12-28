<script setup lang="ts">
import { ATTRACTOR_KEYS, ATTRACTORS } from '../../attractors/definitions';
import type { AttractorKey } from '../../attractors/definitions';
import { t } from '../../i18n/index';
import type {
    RenderAxes,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
} from '../../parameters/schema';
import ViewControl from './ViewPicker.vue';

defineProps<{
    attractor: AttractorKey;
    dimensions: number;
    view: ViewerView;
    axes: RenderAxes;
    graphs: VisibleGraphs;
    projections: VisibleProjections;
}>();

const emit = defineEmits<{
    attractor: [value: AttractorKey];
    view: [value: ViewerView];
    axes: [value: RenderAxes];
    graphs: [value: VisibleGraphs];
    projections: [value: VisibleProjections];
}>();
</script>

<template>
    <div class="sec">{{ t('System') }}</div>
    <select
        id="attractor"
        :value="attractor"
        @change="emit('attractor', ($event.target as HTMLSelectElement).value as AttractorKey)"
    >
        <option v-for="key in ATTRACTOR_KEYS" :key="key" :value="key">
            {{ t(ATTRACTORS[key].name) }}
        </option>
    </select>
    <ViewControl
        :view="view"
        :dimensions="dimensions"
        :axes="axes"
        :graphs="graphs"
        :projections="projections"
        @update:view="emit('view', $event)"
        @update:axes="emit('axes', $event)"
        @update:graphs="emit('graphs', $event)"
        @update:projections="emit('projections', $event)"
    />
</template>
