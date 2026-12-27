<script setup lang="ts">
import { computed } from 'vue';
import { t } from '../i18n';
import type {
    GraphAxis,
    ViewerView,
    VisibleGraphs,
} from '../parameters';

const props = defineProps<{
    view: ViewerView;
    graphs: VisibleGraphs;
}>();

const emit = defineEmits<{
    'update:view': [value: ViewerView];
    'update:graphs': [value: VisibleGraphs];
}>();

const enabledGraphCount = computed(
    () => Number(props.graphs.x)
        + Number(props.graphs.y)
        + Number(props.graphs.z),
);

function updateView(event: Event): void {
    emit('update:view', (event.target as HTMLInputElement).value as ViewerView);
}

function updateGraph(axis: GraphAxis, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (!checked && enabledGraphCount.value === 1) {
        return;
    }
    emit('update:graphs', { ...props.graphs, [axis]: checked });
}
</script>

<template>
    <fieldset class="view-control">
        <legend>{{ t('View') }}</legend>
        <label>
            <input
                id="view-3d"
                type="radio"
                name="view"
                value="3d"
                :checked="view === '3d'"
                @change="updateView"
            >
            {{ t('3D') }}
        </label>
        <label>
            <input
                id="view-1d"
                type="radio"
                name="view"
                value="1d"
                :checked="view === '1d'"
                @change="updateView"
            >
            {{ t('1D: over time') }}
        </label>
    </fieldset>
    <fieldset v-if="view === '1d'" class="graph-control">
        <legend>{{ t('Graphs') }}</legend>
        <label v-for="axis in (['x', 'y', 'z'] as const)" :key="axis">
            <input
                :id="`graph-${axis}`"
                type="checkbox"
                :checked="graphs[axis]"
                :disabled="graphs[axis] && enabledGraphCount === 1"
                @change="updateGraph(axis, $event)"
            >
            {{ t(`${axis}(t)`) }}
        </label>
    </fieldset>
</template>
