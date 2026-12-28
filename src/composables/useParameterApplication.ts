import type { Ref } from 'vue';
import type { AttractorKey, AttractorParameters } from '../attractors/definitions';
import { findCustomPalette } from '../palettes/custom';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import type {
    AttractorParameterValues,
    TrajectoryMode,
    ViewerParameters,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
    RenderAxes,
} from '../parameters/schema';
import type { AttractorSimulation } from '../simulation/engine';
import type { PaletteUpdate } from './useViewerPalettes';
import type { PolynomialStart } from '../attractors/equation/polynomial';

interface ParameterRefs {
    attractor: Ref<AttractorKey>;
    parameters: Ref<AttractorParameterValues>;
    dt: Ref<number>;
    speed: Ref<number>;
    maximumSpeed: Ref<boolean>;
    particleCount: Ref<number>;
    tail: Ref<number>;
    autoRotate: Ref<boolean>;
    coordinateGrid: Ref<boolean>;
    singleColor: Ref<string>;
    trajectory: Ref<TrajectoryMode>;
    view: Ref<ViewerView>;
    graphs: Ref<VisibleGraphs>;
    projections: Ref<VisibleProjections>;
    customStart: Ref<PolynomialStart>;
    customDimensions: Ref<number>;
    renderAxes: Ref<RenderAxes>;
}

interface ApplicationOptions {
    refs: ParameterRefs;
    simulation: () => AttractorSimulation | null;
    resolveImport: (
        selection: PaletteSelection,
        imported?: CustomPalette,
        transient?: boolean,
    ) => PaletteUpdate;
    commitImport: (value: PaletteUpdate, persist?: boolean) => void;
    persist: () => void;
}

export function useParameterApplication(
    options: ApplicationOptions,
) {
    return (
        value: ViewerParameters,
        onResult?: (success: boolean) => void,
        persist = true,
    ): void => {
        const paletteUpdate = options.resolveImport(
            value.palette,
            value.customPalette,
            !persist,
        );
        const customPalette = paletteUpdate.transient
            ?? findCustomPalette(
                paletteUpdate.palettes,
                paletteUpdate.selection,
            );
        const applied = !options.simulation()
            || options.simulation()?.applyParameters({
                attractor: value.attractor,
                parameters: value.attractorParameters[value.attractor],
                dt: value.dt,
                speed: value.speed,
                maximumSpeed: value.maximumSpeed,
                count: value.particleCount,
                tail: value.tail,
                autoRotate: value.autoRotate,
                coordinateGrid: value.coordinateGrid,
                palette: paletteUpdate.selection,
                singleColor: value.singleColor,
                customPalette,
                trajectory: value.trajectory,
                view: value.view,
                graphs: [...value.graphs],
                projections: value.projections.map(pair => [...pair]),
                customStart: [...value.customStart],
                dimensions: value.attractor === 'custom'
                    ? value.customDimensions
                    : 3,
                axes: [...value.renderAxes],
            });
        if (!applied) {
            onResult?.(false);
            return;
        }
        options.refs.attractor.value = value.attractor;
        for (const key of Object.keys(value.attractorParameters)) {
            options.refs.parameters.value[key as AttractorKey] = {
                ...value.attractorParameters[key as AttractorKey],
            } as AttractorParameters;
        }
        options.refs.dt.value = value.dt;
        options.refs.speed.value = value.speed;
        options.refs.maximumSpeed.value = value.maximumSpeed;
        options.refs.particleCount.value = value.particleCount;
        options.refs.tail.value = value.tail;
        options.refs.autoRotate.value = value.autoRotate;
        options.refs.coordinateGrid.value = value.coordinateGrid;
        options.commitImport(paletteUpdate, persist);
        options.refs.singleColor.value = value.singleColor;
        options.refs.trajectory.value = value.trajectory;
        options.refs.view.value = value.view;
        options.refs.graphs.value = [...value.graphs];
        options.refs.projections.value = value.projections.map(pair => [...pair]);
        options.refs.customStart.value = [...value.customStart];
        options.refs.customDimensions.value = value.customDimensions;
        options.refs.renderAxes.value = [...value.renderAxes];
        if (persist) options.persist();
        onResult?.(true);
    };
}
