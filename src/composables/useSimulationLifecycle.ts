import { onBeforeUnmount, onMounted } from 'vue';
import type { Ref } from 'vue';
import type { ViewerParameters } from '../parameters/schema';
import { AttractorSimulation } from '../simulation/engine';
import type { SimulationDiagnostic } from '../simulation/engine';

interface RuntimeOptions {
    paused: boolean;
    autoRotate: boolean;
    frameRateLimit: number;
    onFps: (value: string) => void;
    onStepsPerSecond: (value: number) => void;
    onDiagnostic: (value: SimulationDiagnostic) => void;
}

export function createViewerSimulation(
    host: HTMLElement,
    parameters: ViewerParameters,
    runtime: RuntimeOptions,
): AttractorSimulation {
    const custom = parameters.attractor === 'custom';
    return new AttractorSimulation(host, {
        attractor: parameters.attractor,
        parameters: parameters.attractorParameters[parameters.attractor],
        dt: parameters.dt,
        speed: parameters.speed,
        maximumSpeed: parameters.maximumSpeed,
        count: parameters.particleCount,
        tail: parameters.tail,
        paused: runtime.paused,
        autoRotate: runtime.autoRotate,
        coordinateGrid: parameters.coordinateGrid,
        palette: parameters.palette,
        singleColor: parameters.singleColor,
        customPalette: parameters.customPalette,
        trajectory: parameters.trajectory,
        view: parameters.view,
        graphs: [...parameters.graphs],
        projections: parameters.projections.map(pair => [...pair]),
        frameRateLimit: runtime.frameRateLimit,
        customStart: [...parameters.customStart],
        dimensions: custom ? parameters.customDimensions : 3,
        axes: [...parameters.renderAxes],
        onFps: runtime.onFps,
        onStepsPerSecond: runtime.onStepsPerSecond,
        onDiagnostic: runtime.onDiagnostic,
    });
}

export function useSimulationLifecycle(
    host: Ref<HTMLElement | null>,
    create: () => AttractorSimulation,
    created: (simulation: AttractorSimulation) => void,
    capacity: {
        particleCount: Ref<number>;
        tail: Ref<number>;
        persist: () => void;
        persistFallback?: boolean;
    },
): void {
    let simulation: AttractorSimulation | null = null;
    onMounted(() => {
        if (!host.value) return;
        simulation = create();
        created(simulation);
        const count = simulation.getAppliedParticleCount();
        const tail = simulation.getAppliedTail();
        if (
            count !== capacity.particleCount.value
            || tail !== capacity.tail.value
        ) {
            capacity.particleCount.value = count;
            capacity.tail.value = tail;
            if (capacity.persistFallback !== false) {
                capacity.persist();
            }
        }
    });
    onBeforeUnmount(() => simulation?.dispose());
}
