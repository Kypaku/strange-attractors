<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { ATTRACTOR_KEYS } from './attractors';
import type { AttractorKey } from './attractors';
import ControlPanel from './components/ControlPanel.vue';
import { useSettings } from './composables/useSettings';
import { t } from './i18n';
import { downloadParameters } from './parameterFiles';
import { loadParameters, saveParameters } from './parameterStorage';
import { createDefaultParameters } from './parameters';
import type {
    AttractorParameterValues,
    ViewerParameters,
} from './parameters';
import { AttractorSimulation } from './simulation';

const {
    settings,
    setAutostart,
    setLanguage,
    setFrameRateLimit,
} = useSettings();
const initialParameters = loadParameters();
const sceneHost = ref<HTMLElement | null>(null);
const attractor = ref<AttractorKey>(initialParameters.attractor);
const attractorParameters = reactive<AttractorParameterValues>(
    initialParameters.attractorParameters,
);
const parameters = computed(() => attractorParameters[attractor.value]);
const dt = ref(initialParameters.dt);
const particleCount = ref(initialParameters.particleCount);
const tail = ref(initialParameters.tail);
const autoRotate = ref(initialParameters.autoRotate);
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
        parameters: parameters.value,
        dt: dt.value,
        count: particleCount.value,
        tail: tail.value,
        paused: paused.value,
        autoRotate: autoRotate.value,
        frameRateLimit: settings.frameRateLimit,
        onFps: (value) => {
            fps.value = value;
        },
    });
    const appliedCount = simulation.getAppliedParticleCount();
    const appliedTail = simulation.getAppliedTail();
    if (appliedCount !== particleCount.value || appliedTail !== tail.value) {
        particleCount.value = appliedCount;
        tail.value = appliedTail;
        persistParameters();
    }
});

onBeforeUnmount(() => {
    simulation?.dispose();
});

function parameterSnapshot(): ViewerParameters {
    const values = Object.fromEntries(
        ATTRACTOR_KEYS.map((key) => [key, { ...attractorParameters[key] }]),
    ) as AttractorParameterValues;
    return {
        attractor: attractor.value,
        attractorParameters: values,
        dt: dt.value,
        particleCount: particleCount.value,
        tail: tail.value,
        autoRotate: autoRotate.value,
    };
}

function persistParameters(): void {
    saveParameters(parameterSnapshot());
}

function applyParameters(
    value: ViewerParameters,
    onResult?: (success: boolean) => void,
): void {
    const applied = !simulation || simulation.applyParameters({
        attractor: value.attractor,
        parameters: value.attractorParameters[value.attractor],
        dt: value.dt,
        count: value.particleCount,
        tail: value.tail,
        autoRotate: value.autoRotate,
    });
    if (!applied) {
        onResult?.(false);
        return;
    }

    attractor.value = value.attractor;
    for (const key of ATTRACTOR_KEYS) {
        attractorParameters[key] = { ...value.attractorParameters[key] };
    }
    dt.value = value.dt;
    particleCount.value = value.particleCount;
    tail.value = value.tail;
    autoRotate.value = value.autoRotate;
    persistParameters();
    onResult?.(true);
}

function updateFrameRateLimit(value: number): void {
    setFrameRateLimit(value);
    simulation?.setFrameRateLimit(value);
}

function updateAttractor(value: AttractorKey): void {
    attractor.value = value;
    simulation?.setAttractor(value, attractorParameters[value]);
    persistParameters();
}

function updateParameter(key: string, value: number): void {
    parameters.value[key] = value;
    simulation?.setParameter(key, value);
    persistParameters();
}

function updateDt(value: number): void {
    dt.value = value;
    simulation?.setDt(value);
    persistParameters();
}

function updateParticleCount(value: number): void {
    if (!simulation || simulation.setParticleCount(value)) {
        particleCount.value = value;
        persistParameters();
    }
}

function updateTail(value: number): void {
    if (!simulation || simulation.setTail(value)) {
        tail.value = value;
        persistParameters();
    }
}

function updateAutoRotate(value: boolean): void {
    autoRotate.value = value;
    simulation?.setAutoRotate(value);
    persistParameters();
}

function saveParameterFile(): void {
    downloadParameters(parameterSnapshot());
}

function restoreParameters(): void {
    applyParameters(createDefaultParameters());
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
        :auto-rotate="autoRotate"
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
        @save-parameters="saveParameterFile"
        @load-parameters="applyParameters"
        @restore-parameters="restoreParameters"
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
