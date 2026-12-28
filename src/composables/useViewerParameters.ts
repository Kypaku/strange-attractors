import type { Ref } from 'vue';
import { ATTRACTOR_KEYS } from '../attractors/definitions';
import type { AttractorKey } from '../attractors/definitions';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import type { PolynomialStart } from '../attractors/equation/polynomial';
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
import { usePersistedUpdate } from './usePersistedUpdate';

interface ViewerParameterRefs {
    attractor: Ref<AttractorKey>;
    attractorParameters: AttractorParameterValues;
    dt: Ref<number>;
    speed: Ref<number>;
    maximumSpeed: Ref<boolean>;
    particleCount: Ref<number>;
    tail: Ref<number>;
    autoRotate: Ref<boolean>;
    coordinateGrid: Ref<boolean>;
    palette: Ref<PaletteSelection>;
    singleColor: Ref<string>;
    trajectory: Ref<TrajectoryMode>;
    view: Ref<ViewerView>;
    graphs: Ref<VisibleGraphs>;
    projections: Ref<VisibleProjections>;
    customStart: Ref<PolynomialStart>;
    customDimensions: Ref<number>;
    renderAxes: Ref<RenderAxes>;
}

interface ViewerParameterOptions {
    refs: ViewerParameterRefs;
    simulation: () => AttractorSimulation | null;
    currentPalette: () => CustomPalette | undefined;
    persist: () => void;
}

export function useViewerParameters(options: ViewerParameterOptions) {
    const { refs } = options;
    const updateDt = usePersistedUpdate(
        refs.dt,
        (value) => options.simulation()?.setDt(value),
        options.persist,
    );
    const updateSpeed = usePersistedUpdate(
        refs.speed,
        (value) => options.simulation()?.setSpeed(value),
        options.persist,
    );
    const updateMaximumSpeed = usePersistedUpdate(
        refs.maximumSpeed,
        (value) => options.simulation()?.setMaximumSpeed(value),
        options.persist,
    );
    const updateParticleCount = usePersistedUpdate(
        refs.particleCount,
        (value) => options.simulation()?.setParticleCount(value),
        options.persist,
    );
    const updateTail = usePersistedUpdate(
        refs.tail,
        (value) => options.simulation()?.setTail(value),
        options.persist,
    );
    const updateAutoRotate = usePersistedUpdate(
        refs.autoRotate,
        (value) => options.simulation()?.setAutoRotate(value),
        options.persist,
    );
    const updateTrajectory = usePersistedUpdate(
        refs.trajectory,
        (value) => options.simulation()?.setTrajectory(value),
        options.persist,
    );

    function snapshot(): ViewerParameters {
        const attractorParameters = Object.fromEntries(
            ATTRACTOR_KEYS.map((key) => [
                key,
                { ...refs.attractorParameters[key] },
            ]),
        ) as AttractorParameterValues;
        return {
            attractor: refs.attractor.value,
            attractorParameters,
            dt: refs.dt.value,
            speed: refs.speed.value,
            maximumSpeed: refs.maximumSpeed.value,
            particleCount: refs.particleCount.value,
            tail: refs.tail.value,
            autoRotate: refs.autoRotate.value,
            coordinateGrid: refs.coordinateGrid.value,
            palette: refs.palette.value,
            singleColor: refs.singleColor.value,
            trajectory: refs.trajectory.value,
            view: refs.view.value,
            graphs: [...refs.graphs.value],
            projections: refs.projections.value.map(pair => [...pair]),
            customPalette: options.currentPalette(),
            customStart: [...refs.customStart.value],
            customDimensions: refs.customDimensions.value,
            renderAxes: [...refs.renderAxes.value],
        };
    }

    function updateAttractor(value: AttractorKey): void {
        refs.attractor.value = value;
        if (value !== 'custom') {
            refs.projections.value = [[0, 1], [0, 2], [1, 2]];
            refs.graphs.value = [0, 1, 2];
            refs.renderAxes.value = [0, 1, 2];
        }
        options.simulation()?.setAttractor(
            value,
            refs.attractorParameters[value],
        );
        options.simulation()?.setProjections(refs.projections.value);
        options.simulation()?.setGraphs(refs.graphs.value);
        options.simulation()?.setAxes(refs.renderAxes.value);
        options.persist();
    }

    function updateParameter(key: string, value: number): void {
        refs.attractorParameters[refs.attractor.value][key] = value;
        options.simulation()?.setParameter(key, value);
        options.persist();
    }

    return {
        snapshot,
        updateAttractor,
        updateParameter,
        updateDt,
        updateSpeed,
        updateMaximumSpeed,
        updateParticleCount,
        updateTail,
        updateAutoRotate,
        updateTrajectory,
    };
}
