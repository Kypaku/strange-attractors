<script setup lang="ts">
import { computed, ref } from 'vue';
import ControlPanel from './components/controls/ControlPanel.vue';
import PanelResizer from './components/layout/PanelResizer.vue';
import ViewerOverlay from './components/controls/ViewerOverlay.vue';
import { useParameterApplication } from './composables/useParameterApplication';
import { useSettings } from './composables/useSettings';
import { useViewerControls } from './composables/useViewerControls';
import { useViewerPalettes } from './composables/useViewerPalettes';
import { useViewerParameters } from './composables/useViewerParameters';
import { useInitialViewerState } from './composables/useInitialViewerState';
import { createViewerSimulation, useSimulationLifecycle } from './composables/useSimulationLifecycle';
import { downloadParameters } from './parameters/files';
import { loadParameters, saveParameters } from './parameters/storage';
import { initialAddressState, useAddressShare } from './composables/link/useAddressShare';
import type { AttractorSimulation, SimulationDiagnostic } from './simulation/engine';
const { settings, setAutostart, setLanguage, setFrameRateLimit } = useSettings();
const initialAddress = initialAddressState(
    window.location.hash,
    loadParameters(),
);
const initialParameters = initialAddress.parameters;
const sceneHost = ref<HTMLElement | null>(null);
const {
    attractor, attractorParameters, dt, speed, maximumSpeed,
    particleCount, tail, autoRotate, coordinateGrid, singleColor,
    customStart, trajectory, view, graphs, projections,
    customDimensions, renderAxes,
} = useInitialViewerState(initialParameters);
const parameters = computed(() => attractorParameters[attractor.value]);
const diagnostic = ref<SimulationDiagnostic>(null);
const paused = ref(!settings.autostart);
const hasStarted = ref(settings.autostart);
const fps = ref(''); let simulation: AttractorSimulation | null = null;
const stepsPerSecond = ref(0);
const {
    customPalettes, palette, currentPalette, updatePalette,
    preview: previewPalette,
    restore: restorePalette,
    save: saveCustomPalette, remove: deleteCustomPalette,
    resolveImport, commitImport, materializeTransient,
} = useViewerPalettes(
    initialParameters.palette,
    initialParameters.customPalette,
    (selection, custom) => {
        simulation?.setPalette(selection, singleColor.value, custom);
    },
    persistParameters,
    !initialAddress.fromAddress,
);
const parameterRefs = {
    attractor,
    parameters: ref(attractorParameters),
    attractorParameters,
    dt,
    speed,
    maximumSpeed,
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
    customDimensions,
    renderAxes,
};
const applyParameters = useParameterApplication({
    refs: parameterRefs,
    simulation: () => simulation,
    resolveImport,
    commitImport,
    persist: persistParameters,
});
const {
    snapshot: parameterSnapshot, updateAttractor, updateParameter,
    updateDt, updateSpeed, updateMaximumSpeed, updateParticleCount,
    updateTail, updateAutoRotate, updateTrajectory,
} = useViewerParameters({
    refs: parameterRefs,
    simulation: () => simulation,
    currentPalette,
    persist: persistParameters,
});
const {
    updateCustomEquation, updateCoordinateGrid,
    updateSingleColor, updateView, updateGraphs, updateProjections, updateAxes,
    updateFrameRateLimit,
    restoreParameters,
    togglePause,
    reset,
} = useViewerControls({
    attractorParameters,
    customStart,
    customDimensions,
    renderAxes,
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
useSimulationLifecycle(
    sceneHost,
    () => createViewerSimulation(
        sceneHost.value as HTMLElement,
        parameterSnapshot(),
        {
            paused: paused.value,
            autoRotate: autoRotate.value,
            frameRateLimit: settings.frameRateLimit,
            onFps: value => { fps.value = value; },
            onStepsPerSecond: value => { stepsPerSecond.value = value; },
            onDiagnostic: value => { diagnostic.value = value; },
        },
    ),
    (created) => { simulation = created; },
    {
        particleCount,
        tail,
        persist: persistParameters,
        persistFallback: !initialAddress.fromAddress,
    },
);
const getRenderSource = () => simulation?.getStillRenderSource() ?? null;
const { notice: linkNotice, getLink } = useAddressShare(
    parameterSnapshot,
    applyParameters,
    initialAddress.notice,
);
function persistParameters(): void {
    materializeTransient();
    saveParameters(parameterSnapshot());
}
</script>
<template>
    <div ref="sceneHost" class="scene-host"></div>
    <ControlPanel
        :attractor="attractor"
        :parameters="parameters"
        :dt="dt"
        :speed="speed"
        :maximum-speed="maximumSpeed"
        :steps-per-second="stepsPerSecond"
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
        :custom-dimensions="customDimensions"
        :render-axes="renderAxes"
        :all-parameters="attractorParameters"
        :diagnostic="diagnostic"
        :language="settings.language"
        :frame-rate-limit="settings.frameRateLimit"
        :get-render-source="getRenderSource"
        :get-link="getLink"
        @update:attractor="updateAttractor" @update:parameter="updateParameter"
        @update:dt="updateDt" @update:particle-count="updateParticleCount"
        @update:speed="updateSpeed"
        @update:maximum-speed="updateMaximumSpeed"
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
        @update:axes="updateAxes"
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
    <PanelResizer />
    <ViewerOverlay :view="view" :fps="fps" :link-notice="linkNotice" />
</template>
