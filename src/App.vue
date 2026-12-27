<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { ATTRACTOR_KEYS, type AttractorKey } from './attractors';
import ControlPanel from './components/ControlPanel.vue';
import { useParameterApplication } from './composables/useParameterApplication';
import { usePersistedUpdate } from './composables/usePersistedUpdate';
import { useSettings } from './composables/useSettings';
import { useViewerPalettes } from './composables/useViewerPalettes';
import { t } from './i18n';
import { downloadParameters } from './parameterFiles';
import { loadParameters, saveParameters } from './parameterStorage';
import {
    createDefaultParameters,
    type AttractorParameterValues,
    type TrajectoryMode,
    type ViewerParameters,
} from './parameters';
import { AttractorSimulation } from './simulation';

const { settings, setAutostart, setLanguage, setFrameRateLimit } = useSettings();
const initialParameters = loadParameters();
const sceneHost = ref<HTMLElement | null>(null);
const attractor = ref<AttractorKey>(initialParameters.attractor);
const attractorParameters = reactive<AttractorParameterValues>(initialParameters.attractorParameters);
const parameters = computed(() => attractorParameters[attractor.value]);
const dt = ref(initialParameters.dt);
const particleCount = ref(initialParameters.particleCount);
const tail = ref(initialParameters.tail);
const autoRotate = ref(initialParameters.autoRotate);
const singleColor = ref(initialParameters.singleColor);
const {
    customPalettes,
    palette,
    currentPalette,
    updatePalette,
    preview: previewPalette,
    restore: restorePalette,
    save: saveCustomPalette,
    remove: deleteCustomPalette,
    resolveImport,
    commitImport,
} = useViewerPalettes(
    initialParameters.palette,
    (selection, custom) => {
        simulation?.setPalette(selection, singleColor.value, custom);
    },
    persistParameters,
);
const trajectory = ref<TrajectoryMode>(initialParameters.trajectory);
const paused = ref(!settings.autostart); const hasStarted = ref(settings.autostart);
const fps = ref('');

let simulation: AttractorSimulation | null = null;
const applyParameters = useParameterApplication({
    refs: {
        attractor,
        parameters: ref(attractorParameters),
        dt,
        particleCount,
        tail,
        autoRotate,
        singleColor,
        trajectory,
    },
    simulation: () => simulation,
    resolveImport,
    commitImport,
    persist: persistParameters,
});
const updateDt = usePersistedUpdate(
    dt,
    (value) => simulation?.setDt(value),
    persistParameters,
);
const updateParticleCount = usePersistedUpdate(
    particleCount,
    (value) => simulation ? simulation.setParticleCount(value) : undefined,
    persistParameters,
);
const updateTail = usePersistedUpdate(
    tail,
    (value) => simulation ? simulation.setTail(value) : undefined,
    persistParameters,
);
const updateAutoRotate = usePersistedUpdate(
    autoRotate,
    (value) => simulation?.setAutoRotate(value),
    persistParameters,
);
const updateTrajectory = usePersistedUpdate(
    trajectory,
    (value) => simulation?.setTrajectory(value),
    persistParameters,
);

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
        palette: palette.value,
        singleColor: singleColor.value,
        customPalette: currentPalette(),
        trajectory: trajectory.value,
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
    const values = Object.fromEntries(ATTRACTOR_KEYS.map((key) => [key, { ...attractorParameters[key] }])) as AttractorParameterValues;
    return {
        attractor: attractor.value,
        attractorParameters: values,
        dt: dt.value,
        particleCount: particleCount.value,
        tail: tail.value,
        autoRotate: autoRotate.value,
        palette: palette.value,
        singleColor: singleColor.value,
        trajectory: trajectory.value,
        customPalette: currentPalette(),
    };
}

function persistParameters(): void {
    saveParameters(parameterSnapshot());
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

function updateSingleColor(value: string): void {
    singleColor.value = value;
    simulation?.setPalette(palette.value, value, currentPalette());
    persistParameters();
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
        :palette="palette"
        :custom-palettes="customPalettes"
        :single-color="singleColor"
        :trajectory="trajectory"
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
        @update:palette="updatePalette"
        @preview-palette="previewPalette"
        @restore-palette="restorePalette"
        @save-custom-palette="saveCustomPalette"
        @delete-custom-palette="deleteCustomPalette"
        @update:single-color="updateSingleColor"
        @update:trajectory="updateTrajectory"
        @save-parameters="downloadParameters(parameterSnapshot())"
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
