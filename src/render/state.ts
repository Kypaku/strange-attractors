import type { AttractorKey, AttractorParameters } from '../attractors/definitions';
import type { PolynomialStart } from '../attractors/equation/polynomial';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import type {
    TrajectoryMode,
    ViewerView,
    RenderAxes,
    VisibleGraphs,
    VisibleProjections,
} from '../parameters/schema';

export interface SimulationState {
    key: AttractorKey;
    dimensions: number;
    axes: RenderAxes;
    parameters: AttractorParameters;
    dt: number;
    speed: number;
    maximumSpeed: boolean;
    count: number;
    tail: number;
    paused: boolean;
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

export interface SimulationOptions {
    attractor: AttractorKey;
    dimensions: number;
    axes: RenderAxes;
    parameters: AttractorParameters;
    dt: number;
    speed: number;
    maximumSpeed: boolean;
    count: number;
    tail: number;
    paused: boolean;
    autoRotate: boolean;
    palette: PaletteSelection;
    coordinateGrid: boolean;
    singleColor: string;
    customPalette?: CustomPalette;
    trajectory: TrajectoryMode;
    view: ViewerView;
    graphs: VisibleGraphs;
    projections: VisibleProjections;
    frameRateLimit: number;
    customStart: PolynomialStart;
    onFps: (fps: string) => void;
    onStepsPerSecond: (value: number) => void;
    onDiagnostic?: (value: 'runaway' | 'stationary' | null) => void;
}

export function createSimulationState(
    options: SimulationOptions,
): SimulationState {
    return {
        key: options.attractor,
        dimensions: options.dimensions,
        axes: [options.axes[0], options.axes[1], options.axes[2]],
        parameters: { ...options.parameters },
        dt: options.dt,
        speed: options.speed,
        maximumSpeed: options.maximumSpeed,
        count: options.count,
        tail: options.tail,
        paused: options.paused,
        coordinateGrid: options.coordinateGrid,
        palette: options.palette,
        singleColor: options.singleColor,
        customPalette: options.customPalette,
        trajectory: options.trajectory,
        view: options.view,
        graphs: [...options.graphs],
        projections: options.projections.map(
            (pair) => [pair[0], pair[1]],
        ),
        customStart: [...options.customStart],
    };
}
