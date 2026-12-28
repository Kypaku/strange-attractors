<script setup lang="ts">
import { computed, ref } from 'vue';
import { variableName } from '../../attractors/equation/polynomial';
import { t } from '../../i18n/index';
import type {
    RenderAxes,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
} from '../../parameters/schema';

const props = defineProps<{
    view: ViewerView;
    dimensions: number;
    axes: RenderAxes;
    graphs: VisibleGraphs;
    projections: VisibleProjections;
}>();

const emit = defineEmits<{
    'update:view': [value: ViewerView];
    'update:axes': [value: RenderAxes];
    'update:graphs': [value: VisibleGraphs];
    'update:projections': [value: VisibleProjections];
}>();

const pairHorizontal = ref(0);
const pairVertical = ref(1);
const coordinates = computed(() =>
    Array.from({ length: props.dimensions }, (_, index) => index),
);

function updateView(event: Event): void {
    emit('update:view', (event.target as HTMLInputElement).value as ViewerView);
}

function updateAxis(position: 0 | 1 | 2, event: Event): void {
    const axes = [...props.axes] as RenderAxes;
    axes[position] = Number((event.target as HTMLSelectElement).value);
    emit('update:axes', axes);
}

function updateGraph(axis: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const graphs = checked
        ? [...props.graphs, axis]
        : props.graphs.filter(value => value !== axis);
    if (graphs.length > 0) emit('update:graphs', graphs);
}

function removeProjection(index: number): void {
    if (props.projections.length <= 1) return;
    emit('update:projections', props.projections.filter(
        (_pair, pairIndex) => pairIndex !== index,
    ));
}

function addProjection(): void {
    const pair: [number, number] = [
        pairHorizontal.value,
        pairVertical.value,
    ];
    if (pair[0] === pair[1]) return;
    if (props.projections.some(
        item => item[0] === pair[0] && item[1] === pair[1],
    )) return;
    emit('update:projections', [...props.projections, pair]);
}

function pairLabel(pair: readonly [number, number]): string {
    return `${variableName(pair[0])}${variableName(pair[1])}`;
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
    <fieldset v-if="view === '3d' && dimensions > 3" class="graph-control axes-control">
        <legend>{{ t('Axes') }}</legend>
        <label v-for="position in ([0, 1, 2] as const)" :key="position">
            <span>{{
                t(position === 0 ? 'Horizontal' : position === 1 ? 'Vertical' : 'Depth')
            }}</span>
            <select
                :id="`axis-${position}`"
                :value="axes[position]"
                @change="updateAxis(position, $event)"
            >
                <option
                    v-for="coordinate in coordinates"
                    :key="coordinate"
                    :value="coordinate"
                >{{ variableName(coordinate) }}</option>
            </select>
        </label>
    </fieldset>
    <fieldset v-if="view === '2d'" class="graph-control projection-control">
        <legend>{{ t('Projections') }}</legend>
        <div
            v-for="(pair, index) in projections"
            :key="pair.join('-')"
            class="projection-choice"
        >
            <label>
                <input
                    :id="`projection-${pair.join('')}`"
                    type="checkbox"
                    checked
                    :disabled="projections.length === 1"
                    @change="removeProjection(index)"
                >
                {{ pairLabel(pair) }}
            </label>
        </div>
        <div v-if="dimensions > 2" class="projection-add">
            <select v-model.number="pairHorizontal" :aria-label="t('Horizontal axis')">
                <option
                    v-for="coordinate in coordinates"
                    :key="coordinate"
                    :value="coordinate"
                >{{ variableName(coordinate) }}</option>
            </select>
            <select v-model.number="pairVertical" :aria-label="t('Vertical axis')">
                <option
                    v-for="coordinate in coordinates"
                    :key="coordinate"
                    :value="coordinate"
                >{{ variableName(coordinate) }}</option>
            </select>
            <button type="button" @click="addProjection">{{ t('Add pair') }}</button>
        </div>
    </fieldset>
    <fieldset v-if="view === '1d'" class="graph-control">
        <legend>{{ t('Graphs') }}</legend>
        <label v-for="axis in coordinates" :key="axis">
            <input
                :id="`graph-${variableName(axis)}`"
                type="checkbox"
                :checked="graphs.includes(axis)"
                :disabled="graphs.length === 1 && graphs.includes(axis)"
                @change="updateGraph(axis, $event)"
            >
            {{ t(`${variableName(axis)}(t)`) }}
        </label>
    </fieldset>
</template>
