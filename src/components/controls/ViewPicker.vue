<script setup lang="ts">
import { computed } from 'vue';
import { t } from '../../i18n/index';
import type {
    GraphAxis,
    ProjectionKey,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
} from '../../parameters/schema';

const props = defineProps<{
    view: ViewerView;
    graphs: VisibleGraphs;
    projections: VisibleProjections;
}>();

const emit = defineEmits<{
    'update:view': [value: ViewerView];
    'update:graphs': [value: VisibleGraphs];
    'update:projections': [value: VisibleProjections];
}>();

const enabledGraphCount = computed(
    () => Number(props.graphs.x)
        + Number(props.graphs.y)
        + Number(props.graphs.z),
);
const enabledProjectionCount = computed(
    () => Number(props.projections.xy)
        + Number(props.projections.xz)
        + Number(props.projections.yz),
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

function updateProjection(projection: ProjectionKey, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (!checked && enabledProjectionCount.value === 1) {
        return;
    }
    emit('update:projections', {
        ...props.projections,
        [projection]: checked,
    });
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
                id="view-2d"
                type="radio"
                name="view"
                value="2d"
                :checked="view === '2d'"
                @change="updateView"
            >
            {{ t('2D: projections') }}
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
    <fieldset v-if="view === '2d'" class="graph-control projection-control">
        <legend>{{ t('Projections') }}</legend>
        <label
            v-for="projection in (['xy', 'xz', 'yz'] as const)"
            :key="projection"
        >
            <input
                :id="`projection-${projection}`"
                type="checkbox"
                :checked="projections[projection]"
                :disabled="projections[projection] && enabledProjectionCount === 1"
                @change="updateProjection(projection, $event)"
            >
            {{ projection }}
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
