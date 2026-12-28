import type { Ref } from 'vue';
import { createDefaultParameters } from '../parameters/schema';
import type {
    AttractorParameterValues,
    ViewerParameters,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
} from '../parameters/schema';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import type { PolynomialStart } from '../attractors/equation/polynomial';
import type { AttractorSimulation } from '../simulation/engine';

interface ViewerControlOptions {
    attractorParameters: AttractorParameterValues;
    customStart: Ref<PolynomialStart>;
    coordinateGrid: Ref<boolean>;
    palette: Ref<PaletteSelection>;
    singleColor: Ref<string>;
    view: Ref<ViewerView>;
    graphs: Ref<VisibleGraphs>;
    projections: Ref<VisibleProjections>;
    paused: Ref<boolean>;
    hasStarted: Ref<boolean>;
    simulation: () => AttractorSimulation | null;
    currentPalette: () => CustomPalette | undefined;
    persist: () => void;
    applyParameters: (value: ViewerParameters) => void;
    setFrameRateLimit: (value: number) => void;
}

export function useViewerControls(options: ViewerControlOptions) {
    function updateCustomEquation(
        value: Record<string, number>,
        start: PolynomialStart,
    ): void {
        options.attractorParameters.custom = { ...value };
        options.customStart.value = [...start];
        options.simulation()?.setCustomEquation(value, start);
        options.persist();
    }

    function updateCoordinateGrid(value: boolean): void {
        options.coordinateGrid.value = value;
        options.simulation()?.setCoordinateGrid(value);
        options.persist();
    }

    function updateSingleColor(value: string): void {
        options.singleColor.value = value;
        options.simulation()?.setPalette(
            options.palette.value,
            value,
            options.currentPalette(),
        );
        options.persist();
    }

    function updateView(value: ViewerView): void {
        options.view.value = value;
        options.simulation()?.setView(value);
        options.persist();
    }

    function updateGraphs(value: VisibleGraphs): void {
        if (!value.x && !value.y && !value.z) {
            return;
        }
        options.graphs.value = { ...value };
        options.simulation()?.setGraphs(options.graphs.value);
        options.persist();
    }

    function updateProjections(value: VisibleProjections): void {
        if (!value.xy && !value.xz && !value.yz) {
            return;
        }
        options.projections.value = { ...value };
        options.simulation()?.setProjections(options.projections.value);
        options.persist();
    }

    function updateFrameRateLimit(value: number): void {
        options.setFrameRateLimit(value);
        options.simulation()?.setFrameRateLimit(value);
    }

    function restoreParameters(): void {
        options.applyParameters(createDefaultParameters());
    }

    function togglePause(): void {
        options.hasStarted.value = true;
        options.paused.value = !options.paused.value;
        options.simulation()?.setPaused(options.paused.value);
    }

    function reset(): void {
        options.simulation()?.reset();
        options.hasStarted.value = true;
        options.paused.value = false;
    }

    return {
        updateCustomEquation,
        updateCoordinateGrid,
        updateSingleColor,
        updateView,
        updateGraphs,
        updateProjections,
        updateFrameRateLimit,
        restoreParameters,
        togglePause,
        reset,
    };
}
