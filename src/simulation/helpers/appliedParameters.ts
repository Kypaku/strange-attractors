import type { AttractorKey, AttractorParameters } from '../../attractors/definitions';
import type { PolynomialStart } from '../../attractors/equation/polynomial';
import type { CustomPalette, PaletteSelection } from '../../palettes/catalog';
import type {
    RenderAxes,
    TrajectoryMode,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
} from '../../parameters/schema';
import type { SimulationState } from '../../render/state';
import type { ParticleBuffers } from '../particles';

export interface AppliedParameters {
    attractor: AttractorKey;
    dimensions: number;
    axes: RenderAxes;
    parameters: AttractorParameters;
    dt: number;
    speed: number;
    maximumSpeed: boolean;
    count: number;
    tail: number;
    autoRotate: boolean;
    palette: PaletteSelection;
    coordinateGrid: boolean;
    singleColor: string;
    customPalette?: CustomPalette;
    trajectory: TrajectoryMode;
    view: ViewerView;
    graphs: VisibleGraphs;
    projections: VisibleProjections;
    customStart: PolynomialStart;
}

export function applyStoredParameters(
    state: SimulationState,
    particles: ParticleBuffers,
    options: AppliedParameters,
): boolean {
    if (
        !particles.setDimensions(options.dimensions, options.axes)
        || !particles.applyCapacity(options.count, options.tail)
    ) {
        return false;
    }
    state.key = options.attractor;
    state.dimensions = options.dimensions;
    state.axes = [options.axes[0], options.axes[1], options.axes[2]];
    state.parameters = { ...options.parameters };
    state.dt = options.dt;
    state.speed = options.speed;
    state.maximumSpeed = options.maximumSpeed;
    state.count = options.count;
    state.tail = options.tail;
    state.palette = options.palette;
    state.singleColor = options.singleColor;
    state.customPalette = options.customPalette;
    state.trajectory = options.trajectory;
    state.view = options.view;
    state.graphs = [...options.graphs];
    state.projections = options.projections.map(
        (pair) => [pair[0], pair[1]],
    );
    state.customStart = [...options.customStart];
    state.coordinateGrid = options.coordinateGrid;
    particles.configure({
        count: options.count,
        tail: options.tail,
        palette: options.palette,
        singleColor: options.singleColor,
        customPalette: options.customPalette,
        trajectory: options.trajectory,
        dimensions: options.dimensions,
        axes: options.axes,
    });
    return true;
}
