<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { ATTRACTOR_KEYS, type AttractorKey } from './attractors';
import ControlPanel from './components/ControlPanel.vue';
import { useSettings } from './composables/useSettings';
import { t } from './i18n';
import { downloadParameters } from './parameterFiles';
import type { PaletteKey } from './palettes';
import { loadParameters, saveParameters } from './parameterStorage';
import {
    createDefaultParameters,
    type AttractorParameterValues,
    type TrajectoryMode,
    type ViewerParameters,
    type ViewerView,
    type VisibleGraphs,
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
const palette = ref<PaletteKey>(initialParameters.palette);
const singleColor = ref(initialParameters.singleColor);
const trajectory = ref<TrajectoryMode>(initialParameters.trajectory);
const view = ref<ViewerView>(initialParameters.view);
const graphs = ref<VisibleGraphs>({ ...initialParameters.graphs });
const paused = ref(!settings.autostart); const hasStarted = ref(settings.autostart);
const fps = ref('');

let simulation: AttractorSimulation | null = null;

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
        view: view.value,
        graphs: { ...graphs.value },
    };
}

function persistParameters(): void { saveParameters(parameterSnapshot()); }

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
        palette: value.palette,
        singleColor: value.singleColor,
        trajectory: value.trajectory,
        view: value.view,
        graphs: { ...value.graphs },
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
    palette.value = value.palette;
    singleColor.value = value.singleColor;
    trajectory.value = value.trajectory;
    view.value = value.view;
    graphs.value = { ...value.graphs };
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

function updatePalette(value: PaletteKey): void {
    palette.value = value;
    simulation?.setPalette(value, singleColor.value);
    persistParameters();
}

function updateSingleColor(value: string): void {
    singleColor.value = value;
    simulation?.setPalette(palette.value, value);
    persistParameters();
}

function updateTrajectory(value: TrajectoryMode): void {
    trajectory.value = value;
    simulation?.setTrajectory(value);
    persistParameters();
}

function updateView(value: ViewerView): void {
    view.value = value; simulation?.setView(value); persistParameters();
}

function updateGraphs(value: VisibleGraphs): void {
    if (!value.x && !value.y && !value.z) return;
    graphs.value = { ...value }; simulation?.setGraphs(graphs.value);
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
        :attractor="attractor" :parameters="parameters" :dt="dt"
        :particle-count="particleCount" :tail="tail" :auto-rotate="autoRotate"
        :palette="palette" :single-color="singleColor" :trajectory="trajectory" :view="view"
        :graphs="graphs" :paused="paused" :has-started="hasStarted"
        :autostart="settings.autostart" :language="settings.language"
        :frame-rate-limit="settings.frameRateLimit"
        @update:attractor="updateAttractor" @update:parameter="updateParameter"
        @update:dt="updateDt" @update:particle-count="updateParticleCount"
        @update:tail="updateTail" @update:auto-rotate="updateAutoRotate"
        @update:palette="updatePalette" @update:single-color="updateSingleColor"
        @update:trajectory="updateTrajectory" @update:view="updateView"
        @update:graphs="updateGraphs" @save-parameters="saveParameterFile"
        @load-parameters="applyParameters" @restore-parameters="restoreParameters"
        @update:autostart="setAutostart" @update:language="setLanguage"
        @update:frame-rate-limit="updateFrameRateLimit"
        @toggle-pause="togglePause" @reset="reset"
    />
    <div v-if="view === '3d'" id="hint">
        {{ t('LMB — rotate · scroll — zoom · RMB — pan · “Reset” fits the attractor in view') }}
    </div>
    <div id="fps">{{ fps }}</div>
</template>
