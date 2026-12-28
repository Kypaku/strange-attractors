<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import type { AttractorKey } from './attractors/definitions';
import ControlPanel from './components/controls/ControlPanel.vue';
import ViewerOverlay from './components/controls/ViewerOverlay.vue';
import { useParameterApplication } from './composables/useParameterApplication';
import { useSettings } from './composables/useSettings';
import { useViewerControls } from './composables/useViewerControls';
import { useViewerPalettes } from './composables/useViewerPalettes';
import { useViewerParameters } from './composables/useViewerParameters';
import { downloadParameters } from './parameters/files';
import { loadParameters, saveParameters } from './parameters/storage';
import type { AttractorParameterValues, TrajectoryMode, ViewerView, VisibleGraphs, VisibleProjections } from './parameters/schema';
import { AttractorSimulation, type SimulationDiagnostic } from './simulation/engine';
import type { PolynomialStart } from './attractors/equation/polynomial';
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
const coordinateGrid = ref(initialParameters.coordinateGrid);
const singleColor = ref(initialParameters.singleColor);
const customStart = ref<PolynomialStart>([...initialParameters.customStart]);
const diagnostic = ref<SimulationDiagnostic>(null);
const trajectory = ref<TrajectoryMode>(initialParameters.trajectory);
const view = ref<ViewerView>(initialParameters.view);
const graphs = ref<VisibleGraphs>({ ...initialParameters.graphs });
const projections = ref<VisibleProjections>({ ...initialParameters.projections });
const paused = ref(!settings.autostart);
const hasStarted = ref(settings.autostart);
const fps = ref(''); let simulation: AttractorSimulation | null = null;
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
    initialParameters.customPalette,
    (selection, custom) => {
        simulation?.setPalette(selection, singleColor.value, custom);
    },
    persistParameters,
);
const applyParameters = useParameterApplication({
    refs: {
        attractor,
        parameters: ref(attractorParameters),
        dt,
        particleCount,
        tail,
        autoRotate,
        coordinateGrid,
        singleColor,
        trajectory,
        view,
        graphs,
        projections,
        customStart,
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
        coordinateGrid,
        palette,
        singleColor,
        trajectory,
        view,
        graphs,
        projections,
        customStart,
    },
    simulation: () => simulation,
    currentPalette,
    persist: persistParameters,
});
const {
    updateCustomEquation, updateCoordinateGrid,
    updateSingleColor, updateView,
    updateGraphs,
    updateProjections,
    updateFrameRateLimit,
    restoreParameters,
    togglePause,
    reset,
} = useViewerControls({
    attractorParameters,
    customStart,
    coordinateGrid,
    palette,
    singleColor,
    view,
    graphs,
    projections,
    paused,
    hasStarted,
    simulation: () => simulation,
    currentPalette,
    persist: persistParameters,
    applyParameters,
    setFrameRateLimit,
});
onMounted(() => {
    if (!sceneHost.value) return;
    simulation = new AttractorSimulation(sceneHost.value, {
        attractor: attractor.value,
        parameters: parameters.value,
        dt: dt.value,
        count: particleCount.value,
        tail: tail.value,
        paused: paused.value, autoRotate: autoRotate.value,
        coordinateGrid: coordinateGrid.value, palette: palette.value,
        singleColor: singleColor.value,
        customPalette: currentPalette(), trajectory: trajectory.value,
        view: view.value,
        graphs: { ...graphs.value },
        projections: { ...projections.value }, frameRateLimit: settings.frameRateLimit,
        onFps: value => { fps.value = value; },
        customStart: customStart.value,
        onDiagnostic: value => { diagnostic.value = value; },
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
const getRenderSource = () => simulation?.getStillRenderSource() ?? null;
function persistParameters(): void {
    saveParameters(parameterSnapshot());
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
        :coordinate-grid="coordinateGrid"
        :palette="palette"
        :custom-palettes="customPalettes"
        :single-color="singleColor"
        :trajectory="trajectory"
        :view="view"
        :graphs="graphs"
        :projections="projections"
        :paused="paused"
        :has-started="hasStarted"
        :autostart="settings.autostart"
        :custom-start="customStart"
        :all-parameters="attractorParameters"
        :diagnostic="diagnostic"
        :language="settings.language"
        :frame-rate-limit="settings.frameRateLimit"
        :get-render-source="getRenderSource"
        @update:attractor="updateAttractor" @update:parameter="updateParameter"
        @update:dt="updateDt" @update:particle-count="updateParticleCount"
        @update:tail="updateTail"
        @update:auto-rotate="updateAutoRotate"
        @update:coordinate-grid="updateCoordinateGrid"
        @update:palette="updatePalette"
        @preview-palette="previewPalette"
        @restore-palette="restorePalette"
        @save-custom-palette="saveCustomPalette"
        @delete-custom-palette="deleteCustomPalette"
        @update:single-color="updateSingleColor"
        @update:trajectory="updateTrajectory"
        @update:view="updateView"
        @update:graphs="updateGraphs"
        @update:projections="updateProjections"
        @save-parameters="downloadParameters(parameterSnapshot())"
        @update:custom-equation="updateCustomEquation"
        @load-parameters="applyParameters"
        @restore-parameters="restoreParameters"
        @update:autostart="setAutostart"
        @update:language="setLanguage"
        @update:frame-rate-limit="updateFrameRateLimit"
        @toggle-pause="togglePause"
        @reset="reset"
        @suspend-render="simulation?.setRenderSuspended($event)"
    />
    <ViewerOverlay :view="view" :fps="fps" />
</template>
