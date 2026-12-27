<script setup lang="ts">
import { computed } from 'vue';
import { ATTRACTOR_KEYS, ATTRACTORS } from '../attractors';
import type { AttractorKey } from '../attractors';
import { t } from '../i18n';
import type { LanguagePreference } from '../i18n';
import { PALETTES, PALETTE_KEYS, paletteColor } from '../palettes';
import type { PaletteKey } from '../palettes';
import {
    DEFAULT_DT,
    DEFAULT_PARTICLE_COUNT,
    DEFAULT_TAIL,
    isFiniteNumber,
    isParticleCount,
    isPositiveDt,
    isTailLength,
} from '../parameters';
import type { AttractorParameterValues, TrajectoryMode, ViewerParameters } from '../parameters';
import DisplayOptions from './DisplayOptions.vue';
import SettingsDialog from './SettingsDialog.vue';
import SliderControl from './SliderControl.vue';
import TrajectoryControl from './TrajectoryControl.vue';
import EquationDialog from '../equation/EquationDialog.vue';
import EquationDisplay from '../equation/EquationDisplay.vue';
import type { PolynomialStart } from '../equation/polynomial';
import type { SimulationDiagnostic } from '../simulation';

const props = defineProps<{
    attractor: AttractorKey;
    parameters: Record<string, number>;
    dt: number;
    particleCount: number;
    tail: number;
    autoRotate: boolean; coordinateGrid: boolean;
    palette: PaletteKey; singleColor: string; trajectory: TrajectoryMode;
    paused: boolean; hasStarted: boolean; autostart: boolean;
    language: LanguagePreference; frameRateLimit: number;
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
    'update:coordinateGrid': [value: boolean];
    'update:palette': [value: PaletteKey];
    'update:singleColor': [value: string];
    'update:trajectory': [value: TrajectoryMode];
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
    return (event.target as HTMLSelectElement).value as AttractorKey;
}

function inputPalette(event: Event): PaletteKey {
    return (event.target as HTMLSelectElement).value as PaletteKey;
}

function inputSingleColor(event: Event): string {
    return (event.target as HTMLInputElement).value;
}

const previewColors = computed(() => {
    const count = Math.min(props.particleCount, 64);
    return Array.from({ length: count }, (_, index) => {
        const particleIndex = count === props.particleCount
            ? index
            : Math.floor(index * props.particleCount / count);
        const color = paletteColor(
            props.palette,
            particleIndex,
            props.singleColor,
        );
        return `rgb(${Math.round(color.r * 255)} ${Math.round(color.g * 255)} ${Math.round(color.b * 255)})`;
    });
});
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

        <div class="sec">{{ t('Parameters') }}</div>
        <div id="params">
            <EquationDialog
                v-if="attractor === 'custom'" :parameters="parameters"
                :start="customStart" :source-parameters="allParameters"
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
        <label class="palette-label" for="palette">{{ t('Palette') }}</label>
        <select id="palette" :value="palette" @change="emit('update:palette', inputPalette($event))">
            <option v-for="key in PALETTE_KEYS" :key="key" :value="key">
                {{ t(PALETTES[key].name) }}
            </option>
        </select>
        <div
            class="palette-preview"
            role="img"
            :aria-label="t('Particle colour preview')"
        >
            <span
                v-for="(color, index) in previewColors"
                :key="index"
                :style="{ backgroundColor: color }"
            ></span>
        </div>
        <div v-if="palette === 'single'" class="single-color-control">
            <label for="single-color">{{ t('Single colour') }}</label>
            <input
                id="single-color"
                type="color"
                :value="singleColor"
                @input="emit('update:singleColor', inputSingleColor($event))"
            >
        </div>

        <TrajectoryControl
            :model-value="trajectory"
            @update:model-value="emit('update:trajectory', $event)"
        />

        <SliderControl
            id="dt"
            :label="t('Integration step dt')"
            :model-value="dt"
            :min="0.001"
            :max="0.02"
            :step="0.0005"
            :default-value="DEFAULT_DT"
            :is-valid="isPositiveDt"
            @update:model-value="emit('update:dt', $event)"
        />

        <SliderControl
            id="n"
            :label="t('Particles')"
            :model-value="particleCount"
            :min="1"
            :max="Math.max(20, particleCount)"
            :step="1"
            :default-value="DEFAULT_PARTICLE_COUNT"
            integer
            :is-valid="isParticleCount"
            @update:model-value="emit('update:particleCount', $event)"
        />

        <SliderControl
            id="tail"
            :label="t('Tail length (points)')"
            :model-value="tail"
            :min="100"
            :max="4000"
            :step="50"
            :default-value="DEFAULT_TAIL"
            integer
            :is-valid="isTailLength"
            @update:model-value="emit('update:tail', $event)"
        />

        <DisplayOptions
            :auto-rotate="autoRotate"
            :coordinate-grid="coordinateGrid"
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
            :autostart="autostart" :language="language" :frame-rate-limit="frameRateLimit"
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
