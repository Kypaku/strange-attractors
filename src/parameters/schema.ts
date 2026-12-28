import { ATTRACTOR_KEYS, ATTRACTORS } from '../attractors/definitions';
import type { AttractorKey, AttractorParameters } from '../attractors/definitions';
import { normalizeCustomPalette } from '../palettes/custom';
import {
    DEFAULT_PALETTE,
    DEFAULT_SINGLE_COLOR,
    isPaletteSelection,
    isSingleColor,
} from '../palettes/catalog';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import {
    DEFAULT_CUSTOM_START,
} from '../attractors/equation/polynomial';
import type { PolynomialStart } from '../attractors/equation/polynomial';

export const PARAMETERS_FORMAT = 'strange-attractors';
export const PARAMETERS_FORMAT_VERSION = 1;

export type AttractorParameterValues = Record<AttractorKey, AttractorParameters>;
export type TrajectoryMode = 'lines' | 'points';
export type ViewerView = '3d' | '2d' | '1d';
export type GraphAxis = 'x' | 'y' | 'z';
export type VisibleGraphs = Record<GraphAxis, boolean>;
export type ProjectionKey = 'xy' | 'xz' | 'yz';
export type VisibleProjections = Record<ProjectionKey, boolean>;

export interface ViewerParameters {
    attractor: AttractorKey;
    attractorParameters: AttractorParameterValues;
    dt: number;
    particleCount: number;
    tail: number;
    autoRotate: boolean;
    palette: PaletteSelection;
    singleColor: string;
    trajectory: TrajectoryMode;
    view: ViewerView;
    graphs: VisibleGraphs;
    projections: VisibleProjections;
    customPalette?: CustomPalette;
    coordinateGrid: boolean;
    customStart: PolynomialStart;
}

interface ParameterFile {
    format: string;
    version: number;
    parameters: ViewerParameters;
}

export const DEFAULT_DT = 0.005;
export const DEFAULT_PARTICLE_COUNT = 8;
export const DEFAULT_TAIL = 1500;
export const DEFAULT_TRAJECTORY: TrajectoryMode = 'lines';
export const DEFAULT_VIEW: ViewerView = '3d';
export const DEFAULT_GRAPHS: VisibleGraphs = {
    x: true,
    y: true,
    z: true,
};
export const DEFAULT_PROJECTIONS: VisibleProjections = {
    xy: true,
    xz: true,
    yz: true,
};

export function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

export function isPositiveDt(value: unknown): value is number {
    return isFiniteNumber(value) && value > 0;
}

export function isParticleCount(value: unknown): value is number {
    return isFiniteNumber(value) && Number.isInteger(value) && value >= 1;
}

export function isTailLength(value: unknown): value is number {
    return isFiniteNumber(value) && Number.isInteger(value) && value >= 2;
}

export function isAttractorKey(value: unknown): value is AttractorKey {
    return typeof value === 'string'
        && (ATTRACTOR_KEYS as readonly string[]).includes(value);
}

export function isTrajectoryMode(value: unknown): value is TrajectoryMode {
    return value === 'lines' || value === 'points';
}

export function isViewerView(value: unknown): value is ViewerView {
    return value === '3d' || value === '2d' || value === '1d';
}

function normalizeGraphs(value: unknown): VisibleGraphs {
    if (!isRecord(value)) {
        return { ...DEFAULT_GRAPHS };
    }
    const graphs = {
        x: typeof value.x === 'boolean' ? value.x : DEFAULT_GRAPHS.x,
        y: typeof value.y === 'boolean' ? value.y : DEFAULT_GRAPHS.y,
        z: typeof value.z === 'boolean' ? value.z : DEFAULT_GRAPHS.z,
    };
    return graphs.x || graphs.y || graphs.z
        ? graphs
        : { ...DEFAULT_GRAPHS };
}

function normalizeProjections(value: unknown): VisibleProjections {
    if (!isRecord(value)) {
        return { ...DEFAULT_PROJECTIONS };
    }
    const projections = {
        xy: typeof value.xy === 'boolean'
            ? value.xy
            : DEFAULT_PROJECTIONS.xy,
        xz: typeof value.xz === 'boolean'
            ? value.xz
            : DEFAULT_PROJECTIONS.xz,
        yz: typeof value.yz === 'boolean'
            ? value.yz
            : DEFAULT_PROJECTIONS.yz,
    };
    return projections.xy || projections.xz || projections.yz
        ? projections
        : { ...DEFAULT_PROJECTIONS };
}

export function createDefaultParameters(): ViewerParameters {
    const attractorParameters = Object.fromEntries(
        ATTRACTOR_KEYS.map((key) => [
            key,
            { ...ATTRACTORS[key].parameters },
        ]),
    ) as AttractorParameterValues;

    return {
        attractor: 'lorenz',
        attractorParameters,
        dt: DEFAULT_DT,
        particleCount: DEFAULT_PARTICLE_COUNT,
        tail: DEFAULT_TAIL,
        autoRotate: false,
        coordinateGrid: false,
        palette: DEFAULT_PALETTE,
        singleColor: DEFAULT_SINGLE_COLOR,
        trajectory: DEFAULT_TRAJECTORY,
        view: DEFAULT_VIEW,
        graphs: { ...DEFAULT_GRAPHS },
        projections: { ...DEFAULT_PROJECTIONS },
        customStart: [...DEFAULT_CUSTOM_START] as PolynomialStart,
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeCustomStart(value: unknown): PolynomialStart {
    const defaults = DEFAULT_CUSTOM_START;
    if (Array.isArray(value)) {
        return [0, 1, 2].map((index) =>
            isFiniteNumber(value[index]) ? value[index] : defaults[index],
        ) as PolynomialStart;
    }
    return [...defaults] as PolynomialStart;
}

function normalizeAttractorParameters(
    value: unknown,
    key: AttractorKey,
): AttractorParameters {
    const defaults = ATTRACTORS[key].parameters;
    const stored = isRecord(value) ? value : {};
    const parameters: AttractorParameters = {};
    for (const spec of ATTRACTORS[key].spec) {
        const parameter = stored[spec.key];
        parameters[spec.key] = isFiniteNumber(parameter)
            ? parameter
            : defaults[spec.key];
    }
    if (key === 'custom') {
        const custom: AttractorParameters = {};
        for (const coefficient of Object.keys(defaults)) {
            custom[coefficient] = isFiniteNumber(stored[coefficient])
                ? stored[coefficient]
                : defaults[coefficient];
        }
        return custom;
    }
    return parameters;
}

export function normalizeStoredParameters(value: unknown): ViewerParameters {
    const defaults = createDefaultParameters();
    const stored = isRecord(value) ? value : {};
    const storedAttractors = isRecord(stored.attractorParameters)
        ? stored.attractorParameters
        : {};
    const attractorParameters = Object.fromEntries(
        ATTRACTOR_KEYS.map((key) => [
            key,
            normalizeAttractorParameters(storedAttractors[key], key),
        ]),
    ) as AttractorParameterValues;

    return {
        attractor: isAttractorKey(stored.attractor)
            ? stored.attractor
            : defaults.attractor,
        attractorParameters,
        dt: isPositiveDt(stored.dt) ? stored.dt : defaults.dt,
        particleCount: isParticleCount(stored.particleCount)
            ? stored.particleCount
            : defaults.particleCount,
        tail: isTailLength(stored.tail) ? stored.tail : defaults.tail,
        autoRotate: typeof stored.autoRotate === 'boolean'
            ? stored.autoRotate
            : defaults.autoRotate,
        palette: isPaletteSelection(stored.palette)
            ? stored.palette
            : defaults.palette,
        coordinateGrid: typeof stored.coordinateGrid === 'boolean'
            ? stored.coordinateGrid
            : defaults.coordinateGrid,
        singleColor: isSingleColor(stored.singleColor)
            ? stored.singleColor
            : defaults.singleColor,
        trajectory: isTrajectoryMode(stored.trajectory)
            ? stored.trajectory
            : isTrajectoryMode(stored.trajectoryMode)
                ? stored.trajectoryMode
                : defaults.trajectory,
        view: isViewerView(stored.view) ? stored.view : defaults.view,
        graphs: normalizeGraphs(stored.graphs),
        projections: normalizeProjections(stored.projections),
        customPalette: normalizeCustomPalette(stored.customPalette) ?? undefined,
        customStart: normalizeCustomStart(stored.customStart),
    };
}

function parseStoredParameters(value: string): ViewerParameters {
    try {
        return normalizeStoredParameters(JSON.parse(value));
    } catch {
        return createDefaultParameters();
    }
}

export function parametersToStorageJson(parameters: ViewerParameters): string {
    return JSON.stringify(parameters);
}

export function parametersFromStorageJson(value: string): ViewerParameters {
    return parseStoredParameters(value);
}

export function parametersToFileJson(parameters: ViewerParameters): string {
    const file: ParameterFile = {
        format: PARAMETERS_FORMAT,
        version: PARAMETERS_FORMAT_VERSION,
        parameters,
    };
    return JSON.stringify(file, null, 2);
}

export function parametersFromFileJson(value: string): ViewerParameters | null {
    try {
        const parsed: unknown = JSON.parse(value);
        if (!isRecord(parsed)
            || parsed.format !== PARAMETERS_FORMAT
            || parsed.version !== PARAMETERS_FORMAT_VERSION
            || !isRecord(parsed.parameters)
        ) {
            return null;
        }
        return normalizeStoredParameters(parsed.parameters);
    } catch {
        return null;
    }
}
