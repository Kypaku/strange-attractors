<script setup lang="ts">
import { computed } from 'vue';
import { ATTRACTOR_KEYS, ATTRACTORS } from '../../attractors/definitions';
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
    isFiniteNumber,
    isParticleCount,
    isPositiveDt,
    isTailLength,
} from '../../parameters/schema';
import type {
    AttractorParameterValues,
    TrajectoryMode,
    ViewerParameters,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
} from '../../parameters/schema';
import DisplayOptions from './DisplayOptions.vue';
import SettingsDialog from '../dialogs/SettingsDialog.vue';
import PaletteSelect from '../palettes/SelectionPicker.vue';
import SliderControl from './RangeSlider.vue';
import TrajectoryControl from './TrajectoryMode.vue';
import ViewControl from './ViewPicker.vue';
import EquationDialog from '../../attractors/equation/EditorDialog.vue';
import EquationDisplay from '../../attractors/equation/FormulaDisplay.vue';
import type { PolynomialStart } from '../../attractors/equation/polynomial';
import type { SimulationDiagnostic } from '../../simulation/engine';

const props = defineProps<{
    attractor: AttractorKey;
    parameters: Record<string, number>;
    dt: number;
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
    diagnostic: SimulationDiagnostic;
}>();

const emit = defineEmits<{
    'update:attractor': [value: AttractorKey];
    'update:parameter': [key: string, value: number];
    'update:dt': [value: number];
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
}>();

const definition = computed(() => ATTRACTORS[props.attractor]);

function inputAttractor(event: Event): AttractorKey {
    return (event.target as HTMLSelectElement).value as AttractorKey; }
</script>

<template>
    <div id="panel">
        <h1>{{ t('Strange Attractors') }}</h1>
        <div class="sub">
            {{ t('Interactive visualization · fourth-order Runge–Kutta method') }}
        </div>

        <div class="sec">{{ t('System') }}</div>
        <select
            id="attractor"
            :value="attractor"
            @change="emit('update:attractor', inputAttractor($event))"
        >
            <option v-for="key in ATTRACTOR_KEYS" :key="key" :value="key">
                {{ t(ATTRACTORS[key].name) }}
            </option>
        </select>

        <ViewControl
            :view="view"
            :graphs="graphs"
            :projections="projections"
            @update:view="emit('update:view', $event)"
            @update:graphs="emit('update:graphs', $event)"
            @update:projections="emit('update:projections', $event)"
        />

        <div class="sec">{{ t('Parameters') }}</div>
        <div id="params">
            <EquationDialog
                v-if="attractor === 'custom'"
                :parameters="parameters"
                :start="customStart"
                :source-parameters="allParameters"
                @apply="(value, start) => emit('update:customEquation', value, start)"
            />
            <SliderControl
                v-for="parameter in definition.spec"
                :id="`parameter-${parameter.key}`"
                :key="parameter.key"
                :label="parameter.label"
                :model-value="parameters[parameter.key]"
                :min="parameter.min"
                :max="parameter.max"
                :step="parameter.step"
                :default-value="parameter.defaultValue"
                :is-valid="isFiniteNumber"
                @update:model-value="emit('update:parameter', parameter.key, $event)"
            />
        </div>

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

        <TrajectoryControl :model-value="trajectory"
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

        <SettingsDialog
            :autostart="autostart"
            :language="language"
            :frame-rate-limit="frameRateLimit"
            @update:autostart="emit('update:autostart', $event)"
            @update:language="emit('update:language', $event)"
            @save-parameters="emit('saveParameters')"
            @load-parameters="(value, onResult) => emit('loadParameters', value, onResult)"
            @restore-parameters="emit('restoreParameters')"
            @update:frame-rate-limit="emit('update:frameRateLimit', $event)"
        />

        <EquationDisplay v-if="attractor === 'custom'" :parameters="parameters" :diagnostic="diagnostic" />
        <div v-else id="eq">
            <span class="nm">{{ t(definition.name) }}</span>
            <span v-html="definition.equation"></span>
            <span class="ds">{{ t(definition.description) }}</span>
        </div>
    </div>
</template>
