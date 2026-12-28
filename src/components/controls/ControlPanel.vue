<script setup lang="ts">
import { computed } from 'vue';
import { ATTRACTORS } from '../../attractors/definitions';
import type { AttractorKey } from '../../attractors/definitions';
import { t } from '../../i18n/index';
import type { LanguagePreference } from '../../i18n/index';
import type {
    CustomPalette,
    PaletteSelection,
} from '../../palettes/catalog';
import {
    DEFAULT_DT,
    DEFAULT_PARTICLE_COUNT,
    DEFAULT_TAIL,
    isParticleCount,
    isPositiveDt,
    isTailLength,
} from '../../parameters/schema';
import type {
    AttractorParameterValues,
    TrajectoryMode,
    ViewerParameters,
    ViewerView,
    RenderAxes,
    VisibleGraphs,
    VisibleProjections,
} from '../../parameters/schema';
import DisplayOptions from './DisplayOptions.vue';
import ViewerDialogs from '../dialogs/ViewerDialogs.vue';
import PaletteSelect from '../palettes/SelectionPicker.vue';
import SliderControl from './RangeSlider.vue';
import TrajectoryControl from './TrajectoryMode.vue';
import ViewerSelectionControls from './ViewerSelectionControls.vue';
import ModelParameterControls from './ModelParameterControls.vue';
import SummaryDisplay from '../../attractors/equation/SummaryDisplay.vue';
import type { PolynomialStart } from '../../attractors/equation/polynomial';
import type { SimulationDiagnostic } from '../../simulation/engine';
import type { StillRenderSource } from '../../render/stillTypes';
import SpeedControl from './SpeedControl.vue';

const props = defineProps<{
    attractor: AttractorKey;
    parameters: Record<string, number>;
    dt: number;
    speed: number;
    maximumSpeed: boolean;
    stepsPerSecond: number;
    particleCount: number;
    tail: number;
    autoRotate: boolean;
    coordinateGrid: boolean;
    palette: PaletteSelection;
    customPalettes: readonly CustomPalette[];
    singleColor: string;
    trajectory: TrajectoryMode;
    view: ViewerView;
    graphs: VisibleGraphs;
    projections: VisibleProjections;
    paused: boolean;
    hasStarted: boolean;
    autostart: boolean;
    language: LanguagePreference;
    frameRateLimit: number;
    customStart: PolynomialStart; allParameters: AttractorParameterValues;
    customDimensions: number;
    renderAxes: RenderAxes;
    diagnostic: SimulationDiagnostic;
    getRenderSource: () => StillRenderSource | null; getLink: () => string;
}>();
const emit = defineEmits<{
    'update:attractor': [value: AttractorKey];
    'update:parameter': [key: string, value: number];
    'update:dt': [value: number];
    'update:speed': [value: number];
    'update:maximumSpeed': [value: boolean];
    'update:particleCount': [value: number];
    'update:tail': [value: number];
    'update:autoRotate': [value: boolean];
    'update:palette': [value: PaletteSelection];
    previewPalette: [value: CustomPalette];
    restorePalette: [];
    saveCustomPalette: [value: CustomPalette];
    deleteCustomPalette: [id: string];
    'update:coordinateGrid': [value: boolean];
    'update:singleColor': [value: string];
    'update:trajectory': [value: TrajectoryMode];
    'update:view': [value: ViewerView];
    'update:axes': [value: RenderAxes];
    'update:graphs': [value: VisibleGraphs];
    'update:projections': [value: VisibleProjections];
    saveParameters: [];
    loadParameters: [
        value: ViewerParameters,
        onResult: (success: boolean) => void,
    ];
    restoreParameters: [];
    'update:autostart': [value: boolean];
    'update:language': [value: LanguagePreference];
    'update:frameRateLimit': [value: number];
    togglePause: [];
    reset: [];
    'update:customEquation': [parameters: Record<string, number>, start: PolynomialStart];
    suspendRender: [value: boolean];
}>();
const definition = computed(() => ATTRACTORS[props.attractor]);
const dimensions = computed(() =>
    props.attractor === 'custom' ? props.customDimensions : 3,
);
</script>

<template>
    <div id="panel">
        <h1>{{ t('Strange Attractors') }}</h1>
        <div class="sub">
            {{ t('Interactive visualization · fourth-order Runge–Kutta method') }}
        </div>

        <ViewerSelectionControls
            :attractor="attractor"
            :view="view"
            :dimensions="dimensions"
            :axes="renderAxes"
            :graphs="graphs"
            :projections="projections"
            @attractor="emit('update:attractor', $event)"
            @view="emit('update:view', $event)"
            @axes="emit('update:axes', $event)"
            @graphs="emit('update:graphs', $event)"
            @projections="emit('update:projections', $event)"
        />

        <ModelParameterControls
            :custom="attractor === 'custom'"
            :definition="definition"
            :parameters="parameters"
            :custom-start="customStart"
            :all-parameters="allParameters"
            @custom-equation="(value, start) => emit('update:customEquation', value, start)"
            @parameter="(key, value) => emit('update:parameter', key, value)"
        />

        <div class="sec">{{ t('Simulation') }}</div>
        <PaletteSelect
            :palette="palette"
            :custom-palettes="customPalettes"
            :particle-count="particleCount"
            :single-color="singleColor"
            @update:palette="emit('update:palette', $event)"
            @update:single-color="emit('update:singleColor', $event)"
            @preview="emit('previewPalette', $event)"
            @restore="emit('restorePalette')"
            @save="emit('saveCustomPalette', $event)"
            @delete="emit('deleteCustomPalette', $event)"
        />

        <TrajectoryControl name="panel-trajectory" :model-value="trajectory"
                           @update:model-value="emit('update:trajectory', $event)"
        />

        <SliderControl id="dt" :label="t('Integration step dt')"
                       :model-value="dt"
                       :min="0.001"
                       :max="0.02"
                       :step="0.0005"
                       :default-value="DEFAULT_DT"
                       :is-valid="isPositiveDt"
                       @update:model-value="emit('update:dt', $event)"
        />

        <SpeedControl
            :speed="speed"
            :maximum="maximumSpeed"
            :steps-per-second="stepsPerSecond"
            @update:speed="emit('update:speed', $event)"
            @update:maximum="emit('update:maximumSpeed', $event)"
        />

        <SliderControl id="n" :label="t('Particles')"
                       :model-value="particleCount"
                       :min="1"
                       :max="Math.max(20, particleCount)"
                       :step="1"
                       :default-value="DEFAULT_PARTICLE_COUNT"
                       integer
                       :is-valid="isParticleCount"
                       @update:model-value="emit('update:particleCount', $event)"
        />

        <SliderControl id="tail" :label="t('Tail length (points)')"
                       :model-value="tail"
                       :min="100"
                       :max="Math.max(30000, tail)"
                       :step="50"
                       :default-value="DEFAULT_TAIL"
                       integer
                       :is-valid="isTailLength"
                       @update:model-value="emit('update:tail', $event)"
        />

        <DisplayOptions
            :auto-rotate="autoRotate"
            :coordinate-grid="coordinateGrid"
            :disabled="view !== '3d'"
            @update:auto-rotate="emit('update:autoRotate', $event)"
            @update:coordinate-grid="emit('update:coordinateGrid', $event)"
        />

        <div class="btns">
            <button id="pause" @click="emit('togglePause')">
                {{ t(!hasStarted ? 'Start' : paused ? 'Resume' : 'Pause') }}
            </button>
            <button id="reset" @click="emit('reset')">{{ t('Reset') }}</button>
        </div>

        <ViewerDialogs
            v-bind="props"
            @update:autostart="emit('update:autostart', $event)"
            @update:language="emit('update:language', $event)"
            @save-parameters="emit('saveParameters')"
            @load-parameters="(value, onResult) => emit('loadParameters', value, onResult)"
            @restore-parameters="emit('restoreParameters')"
            @update:frame-rate-limit="emit('update:frameRateLimit', $event)"
            @suspend-render="emit('suspendRender', $event)"
        />

        <SummaryDisplay
            :custom="attractor === 'custom'"
            :definition="definition"
            :parameters="parameters"
            :dimensions="dimensions"
            :diagnostic="diagnostic"
        />
    </div>
</template>
