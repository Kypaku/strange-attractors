<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowReactive } from 'vue';
import { ATTRACTORS } from './attractors';
import type { AttractorKey } from './attractors';
import ControlPanel from './components/ControlPanel.vue';
import { useSettings } from './composables/useSettings';
import { t } from './i18n';
import { AttractorSimulation } from './simulation';

const {
    settings,
    setAutostart,
    setLanguage,
    setFrameRateLimit,
} = useSettings();
const sceneHost = ref<HTMLElement | null>(null);
const attractor = ref<AttractorKey>('lorenz');
const parameters = shallowReactive<Record<string, number>>({
    ...ATTRACTORS.lorenz.parameters,
});
const dt = ref(0.005);
const particleCount = ref(8);
const tail = ref(1500);
const paused = ref(!settings.autostart);
const hasStarted = ref(settings.autostart);
const fps = ref('');

let simulation: AttractorSimulation | null = null;

onMounted(() => {
    if (!sceneHost.value) {
        return;
    }
    simulation = new AttractorSimulation(sceneHost.value, {
        attractor: attractor.value,
        dt: dt.value,
        count: particleCount.value,
        tail: tail.value,
        paused: paused.value,
        frameRateLimit: settings.frameRateLimit,
        onFps: (value) => {
            fps.value = value;
        },
    });
});

onBeforeUnmount(() => {
    simulation?.dispose();
});

function updateFrameRateLimit(value: number): void {
    setFrameRateLimit(value);
    simulation?.setFrameRateLimit(value);
}

function replaceParameters(key: AttractorKey): void {
    for (const parameter in parameters) {
        delete parameters[parameter];
    }
    Object.assign(parameters, ATTRACTORS[key].parameters);
}

function updateAttractor(value: AttractorKey): void {
    attractor.value = value;
    replaceParameters(value);
    simulation?.setAttractor(value);
}

function updateParameter(key: string, value: number): void {
    parameters[key] = value;
    simulation?.setParameter(key, value);
}

function updateDt(value: number): void {
    dt.value = value;
    simulation?.setDt(value);
}

function updateParticleCount(value: number): void {
    if (!simulation || simulation.setParticleCount(value)) {
        particleCount.value = value;
    }
}

function updateTail(value: number): void {
    if (!simulation || simulation.setTail(value)) {
        tail.value = value;
    }
}

function updateAutoRotate(value: boolean): void {
    simulation?.setAutoRotate(value);
}

function togglePause(): void {
    hasStarted.value = true;
    paused.value = !paused.value;
    simulation?.setPaused(paused.value);
}

function reset(): void {
    simulation?.reset();
    hasStarted.value = true;
    paused.value = false;
}
</script>

<template>
    <div ref="sceneHost" class="scene-host"></div>
    <ControlPanel
        :attractor="attractor"
        :parameters="parameters"
        :dt="dt"
        :particle-count="particleCount"
        :tail="tail"
        :paused="paused"
        :has-started="hasStarted"
        :autostart="settings.autostart"
        :language="settings.language"
        :frame-rate-limit="settings.frameRateLimit"
        @update:attractor="updateAttractor"
        @update:parameter="updateParameter"
        @update:dt="updateDt"
        @update:particle-count="updateParticleCount"
        @update:tail="updateTail"
        @update:auto-rotate="updateAutoRotate"
        @update:autostart="setAutostart"
        @update:language="setLanguage"
        @update:frame-rate-limit="updateFrameRateLimit"
        @toggle-pause="togglePause"
        @reset="reset"
    />
    <div id="hint">
        {{ t('LMB — rotate · scroll — zoom · RMB — pan · “Reset” fits the attractor in view') }}
    </div>
    <div id="fps">{{ fps }}</div>
</template>
