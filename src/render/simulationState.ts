import type { AttractorKey, AttractorParameters } from '../attractors';
import type { PolynomialStart } from '../equation/polynomial';
import type { CustomPalette, PaletteSelection } from '../palettes';
import type {
    TrajectoryMode,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
} from '../parameters';

export interface SimulationState {
    key: AttractorKey;
    parameters: AttractorParameters;
    dt: number;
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
    parameters: AttractorParameters;
    dt: number;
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
    onDiagnostic?: (value: 'runaway' | 'stationary' | null) => void;
}

export function createSimulationState(
    options: SimulationOptions,
): SimulationState {
    return {
        key: options.attractor,
        parameters: { ...options.parameters },
        dt: options.dt,
        count: options.count,
        tail: options.tail,
        paused: options.paused,
        coordinateGrid: options.coordinateGrid,
        palette: options.palette,
        singleColor: options.singleColor,
        customPalette: options.customPalette,
        trajectory: options.trajectory,
        view: options.view,
        graphs: { ...options.graphs },
        projections: { ...options.projections },
        customStart: [...options.customStart],
    };
}
