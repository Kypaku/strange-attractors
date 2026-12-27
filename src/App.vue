<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import type { AttractorKey } from './attractors';
import ControlPanel from './components/ControlPanel.vue';
import { useParameterApplication } from './composables/useParameterApplication';
import { useSettings } from './composables/useSettings';
import { useViewerPalettes } from './composables/useViewerPalettes';
import { useViewerParameters } from './composables/useViewerParameters';
import { t } from './i18n';
import { downloadParameters } from './parameterFiles';
import { loadParameters, saveParameters } from './parameterStorage';
import {
    createDefaultParameters,
    type AttractorParameterValues,
    type TrajectoryMode,
    type ViewerView,
    type VisibleGraphs,
} from './parameters';
import { AttractorSimulation } from './simulation';

const { settings, setAutostart, setLanguage, setFrameRateLimit } = useSettings();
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
const singleColor = ref(initialParameters.singleColor);
let simulation: AttractorSimulation | null = null;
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
const view = ref<ViewerView>(initialParameters.view);
const graphs = ref<VisibleGraphs>({ ...initialParameters.graphs });
const paused = ref(!settings.autostart);
const hasStarted = ref(settings.autostart);
const fps = ref('');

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
        view,
        graphs,
    },
    simulation: () => simulation,
    resolveImport,
    commitImport,
    persist: persistParameters,
});
const {
    snapshot: parameterSnapshot,
    updateAttractor,
    updateParameter,
    updateDt,
    updateParticleCount,
    updateTail,
    updateAutoRotate,
    updateTrajectory,
} = useViewerParameters({
    refs: {
        attractor,
        attractorParameters,
        dt,
        particleCount,
        tail,
        autoRotate,
        palette,
        singleColor,
        trajectory,
        view,
        graphs,
    },
    simulation: () => simulation,
    currentPalette,
    persist: persistParameters,
});

onMounted(() => {
    if (!sceneHost.value) return;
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
        view: view.value,
        graphs: { ...graphs.value },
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

onBeforeUnmount(() => simulation?.dispose());

function persistParameters(): void {
    saveParameters(parameterSnapshot());
}

function updateFrameRateLimit(value: number): void {
    setFrameRateLimit(value);
    simulation?.setFrameRateLimit(value);
}

function updateSingleColor(value: string): void {
    singleColor.value = value;
    simulation?.setPalette(palette.value, value, currentPalette());
    persistParameters();
}

function updateView(value: ViewerView): void {
    view.value = value;
    simulation?.setView(value);
    persistParameters();
}

function updateGraphs(value: VisibleGraphs): void {
    if (!value.x && !value.y && !value.z) return;
    graphs.value = { ...value };
    simulation?.setGraphs(graphs.value);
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
        :view="view"
        :graphs="graphs"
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
        @update:view="updateView"
        @update:graphs="updateGraphs"
        @save-parameters="downloadParameters(parameterSnapshot())"
        @load-parameters="applyParameters"
        @restore-parameters="restoreParameters"
        @update:autostart="setAutostart"
        @update:language="setLanguage"
        @update:frame-rate-limit="updateFrameRateLimit"
        @toggle-pause="togglePause"
        @reset="reset"
    />
    <div v-if="view === '3d'" id="hint">
        {{ t('LMB — rotate · scroll — zoom · RMB — pan · “Reset” fits the attractor in view') }}
    </div>
    <div id="fps">{{ fps }}</div>
</template>
