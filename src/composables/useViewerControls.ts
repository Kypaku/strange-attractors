import type { Ref } from 'vue';
import { createDefaultParameters } from '../parameters/schema';
import type {
    AttractorParameterValues,
    ViewerParameters,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
    RenderAxes,
} from '../parameters/schema';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import type { PolynomialStart } from '../attractors/equation/polynomial';
import type { AttractorSimulation } from '../simulation/engine';

interface ViewerControlOptions {
    attractorParameters: AttractorParameterValues;
    customStart: Ref<PolynomialStart>;
    customDimensions: Ref<number>;
    renderAxes: Ref<RenderAxes>;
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
        const dimensions = Math.max(2, value.__dimensions ?? 3);
        options.customDimensions.value = dimensions;
        options.graphs.value = options.graphs.value.filter(
            axis => axis < dimensions,
        );
        if (dimensions >= 3 && options.graphs.value.length < 3) {
            options.graphs.value = [0, 1, 2];
        } else if (options.graphs.value.length === 0) {
            options.graphs.value = [0];
        }
        options.projections.value = options.projections.value.filter(
            pair => pair[0] < dimensions && pair[1] < dimensions,
        );
        if (dimensions >= 3 && options.projections.value.length < 3) {
            options.projections.value = [[0, 1], [0, 2], [1, 2]];
        } else if (options.projections.value.length === 0) {
            options.projections.value = dimensions === 2
                ? [[0, 1]]
                : [[0, 1], [0, 2], [1, 2]];
        }
        options.renderAxes.value = options.renderAxes.value.map((axis, index) =>
            axis < dimensions ? axis : index,
        ) as RenderAxes;
        options.simulation()?.setCustomEquation(value, start, dimensions);
        options.simulation()?.setGraphs(options.graphs.value);
        options.simulation()?.setProjections(options.projections.value);
        options.simulation()?.setAxes(options.renderAxes.value);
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
        if (value.length === 0) {
            return;
        }
        options.graphs.value = [...value];
        options.simulation()?.setGraphs(options.graphs.value);
        options.persist();
    }

    function updateProjections(value: VisibleProjections): void {
        if (value.length === 0) {
            return;
        }
        options.projections.value = value.map(pair => [...pair]);
        options.simulation()?.setProjections(options.projections.value);
        options.persist();
    }

    function updateAxes(value: RenderAxes): void {
        options.renderAxes.value = [...value];
        options.simulation()?.setAxes(options.renderAxes.value);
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
        updateAxes,
        updateFrameRateLimit,
        restoreParameters,
        togglePause,
        reset,
    };
}
