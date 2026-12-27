<script setup lang="ts">
import { computed } from 'vue';
import { ATTRACTOR_KEYS, ATTRACTORS } from '../attractors';
import type { AttractorKey } from '../attractors';
import { t } from '../i18n';
import type { LanguagePreference } from '../i18n';
import SettingsDialog from './SettingsDialog.vue';
import SliderControl from './SliderControl.vue';

const props = defineProps<{
    attractor: AttractorKey;
    parameters: Record<string, number>;
    dt: number;
    particleCount: number;
    tail: number;
    paused: boolean;
    hasStarted: boolean;
    autostart: boolean;
    language: LanguagePreference;
    frameRateLimit: number;
}>();

const emit = defineEmits<{
    'update:attractor': [value: AttractorKey];
    'update:parameter': [key: string, value: number];
    'update:dt': [value: number];
    'update:particleCount': [value: number];
    'update:tail': [value: number];
    'update:autoRotate': [value: boolean];
    'update:autostart': [value: boolean];
    'update:language': [value: LanguagePreference];
    'update:frameRateLimit': [value: number];
    togglePause: [];
    reset: [];
}>();

const definition = computed(() => ATTRACTORS[props.attractor]);

const finite = (value: number): boolean => Number.isFinite(value);
const positive = (value: number): boolean => finite(value) && value > 0;
const particles = (value: number): boolean => Number.isInteger(value) && value >= 1;
const tailLength = (value: number): boolean => Number.isInteger(value) && value >= 2;

function inputAttractor(event: Event): AttractorKey {
    return (event.target as HTMLSelectElement).value as AttractorKey;
}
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
                :is-valid="finite"
                @update:model-value="emit('update:parameter', parameter.key, $event)"
            />
        </div>

        <div class="sec">{{ t('Simulation') }}</div>
        <SliderControl
            id="dt"
            :label="t('Integration step dt')"
            :model-value="dt"
            :min="0.001"
            :max="0.02"
            :step="0.0005"
            :default-value="0.005"
            :is-valid="positive"
            @update:model-value="emit('update:dt', $event)"
        />

        <SliderControl
            id="n"
            :label="t('Particles')"
            :model-value="particleCount"
            :min="1"
            :max="20"
            :step="1"
            :default-value="8"
            integer
            :is-valid="particles"
            @update:model-value="emit('update:particleCount', $event)"
        />

        <SliderControl
            id="tail"
            :label="t('Tail length (points)')"
            :model-value="tail"
            :min="100"
            :max="4000"
            :step="50"
            :default-value="1500"
            integer
            :is-valid="tailLength"
            @update:model-value="emit('update:tail', $event)"
        />

        <label class="chk">
            <input
                id="autorot"
                type="checkbox"
                @change="emit('update:autoRotate', ($event.target as HTMLInputElement).checked)"
            >
            {{ t('Auto-rotate') }}
        </label>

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
            @update:frame-rate-limit="emit('update:frameRateLimit', $event)"
        />

        <div id="eq">
            <span class="nm">{{ t(definition.name) }}</span>
            <span v-html="definition.equation"></span>
            <span class="ds">{{ t(definition.description) }}</span>
        </div>
    </div>
</template>
