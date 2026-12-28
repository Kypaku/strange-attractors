import { ATTRACTOR_KEYS, ATTRACTORS } from '../attractors/definitions';
import type { AttractorKey, AttractorParameters } from '../attractors/definitions';
import {
    DEFAULT_CUSTOM_START,
    customDimensions,
    isPolynomialCoefficientKey,
} from '../attractors/equation/polynomial';
import type { PolynomialStart } from '../attractors/equation/polynomial';
import { normalizeCustomPalette } from '../palettes/custom';
import {
    DEFAULT_PALETTE,
    DEFAULT_SINGLE_COLOR,
    isPaletteSelection,
    isSingleColor,
} from '../palettes/catalog';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';

export const PARAMETERS_FORMAT = 'strange-attractors';
export const PARAMETERS_FORMAT_VERSION = 1;

export type AttractorParameterValues = Record<AttractorKey, AttractorParameters>;
export type TrajectoryMode = 'lines' | 'points';
export type ViewerView = '3d' | '2d' | '1d';
export type GraphAxis = number;
export type VisibleGraphs = number[];
export type ProjectionKey = string;
export type VisibleProjections = Array<[number, number]>;
export type RenderAxes = [number, number, number];

export interface ViewerParameters {
    attractor: AttractorKey;
    attractorParameters: AttractorParameterValues;
    dt: number;
    speed: number;
    maximumSpeed: boolean;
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
    customDimensions: number;
    renderAxes: RenderAxes;
}

interface ParameterFile {
    format: string;
    version: number;
    parameters: ViewerParameters;
}

export const DEFAULT_DT = 0.005;
export const DEFAULT_SPEED = 1;
export const DEFAULT_PARTICLE_COUNT = 8;
export const DEFAULT_TAIL = 1500;
export const DEFAULT_TRAJECTORY: TrajectoryMode = 'lines';
export const DEFAULT_VIEW: ViewerView = '3d';
export const DEFAULT_GRAPHS: VisibleGraphs = [0, 1, 2];
export const DEFAULT_PROJECTIONS: VisibleProjections = [[0, 1], [0, 2], [1, 2]];
export const DEFAULT_RENDER_AXES: RenderAxes = [0, 1, 2];

export function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

export function isPositiveDt(value: unknown): value is number {
    return isFiniteNumber(value) && value > 0;
}

export function isPositiveSpeed(value: unknown): value is number {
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

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validDimension(value: unknown): value is number {
    return isFiniteNumber(value) && Number.isInteger(value) && value >= 2;
}

function defaultPairs(dimensions: number): VisibleProjections {
    return dimensions < 3 ? [[0, 1]] : DEFAULT_PROJECTIONS.map(pair => [...pair]);
}

function normalizeGraphs(value: unknown, dimensions: number): VisibleGraphs {
    let graphs: number[];
    if (Array.isArray(value)) {
        graphs = value.filter(
            (item): item is number =>
                Number.isInteger(item) && item >= 0 && item < dimensions,
        );
    } else if (isRecord(value)) {
        graphs = ['x', 'y', 'z'].flatMap((axis, index) =>
            value[axis] === true && index < dimensions ? [index] : [],
        );
    } else {
        graphs = DEFAULT_GRAPHS.filter(axis => axis < dimensions);
    }
    return graphs.length > 0 ? [...new Set(graphs)] : [0];
}

function normalizePair(value: unknown, dimensions: number): [number, number] | null {
    if (Array.isArray(value)
        && value.length === 2
        && Number.isInteger(value[0])
        && Number.isInteger(value[1])
        && value[0] >= 0
        && value[1] >= 0
        && value[0] < dimensions
        && value[1] < dimensions
        && value[0] !== value[1]
    ) {
        return [value[0], value[1]];
    }
    return null;
}

function normalizeProjections(
    value: unknown,
    dimensions: number,
): VisibleProjections {
    let pairs: VisibleProjections = [];
    if (Array.isArray(value)) {
        for (const candidate of value) {
            const pair = normalizePair(candidate, dimensions);
            if (pair && !pairs.some(item => item[0] === pair[0] && item[1] === pair[1])) {
                pairs.push(pair);
            }
        }
    } else if (isRecord(value)) {
        const legacy: Readonly<Record<string, [number, number]>> = {
            xy: [0, 1],
            xz: [0, 2],
            yz: [1, 2],
        };
        pairs = Object.keys(legacy).filter(key => value[key] === true)
            .map(key => legacy[key])
            .filter(pair => pair[0] < dimensions && pair[1] < dimensions);
    }
    return pairs.length > 0 ? pairs : defaultPairs(dimensions);
}

function normalizeAxes(value: unknown, dimensions: number): RenderAxes {
    if (!Array.isArray(value)) return [...DEFAULT_RENDER_AXES];
    const axes = DEFAULT_RENDER_AXES.map((_fallback, index) =>
        Number.isInteger(value[index])
            && value[index] >= 0
            && value[index] < dimensions
            ? value[index]
            : index,
    ) as RenderAxes;
    return axes;
}

export function createDefaultParameters(): ViewerParameters {
    const attractorParameters = Object.fromEntries(
        ATTRACTOR_KEYS.map((key) => [key, { ...ATTRACTORS[key].parameters }]),
    ) as AttractorParameterValues;
    return {
        attractor: 'lorenz',
        attractorParameters,
        dt: DEFAULT_DT,
        speed: DEFAULT_SPEED,
        maximumSpeed: false,
        particleCount: DEFAULT_PARTICLE_COUNT,
        tail: DEFAULT_TAIL,
        autoRotate: false,
        coordinateGrid: false,
        palette: DEFAULT_PALETTE,
        singleColor: DEFAULT_SINGLE_COLOR,
        trajectory: DEFAULT_TRAJECTORY,
        view: DEFAULT_VIEW,
        graphs: [...DEFAULT_GRAPHS],
        projections: DEFAULT_PROJECTIONS.map(pair => [...pair]),
        customStart: [...DEFAULT_CUSTOM_START],
        customDimensions: 3,
        renderAxes: [...DEFAULT_RENDER_AXES],
    };
}

function normalizeCustomStart(
    value: unknown,
    dimensions: number,
): PolynomialStart {
    const defaults = DEFAULT_CUSTOM_START;
    const result = Array.from({ length: dimensions }, (_, index) => {
        if (Array.isArray(value) && isFiniteNumber(value[index])) return value[index];
        return defaults[index] ?? 0;
    });
    return result;
}

function normalizeAttractorParameters(
    value: unknown,
    key: AttractorKey,
    dimensions: number,
): AttractorParameters {
    const defaults = ATTRACTORS[key].parameters;
    const hasStoredValue = isRecord(value);
    const stored = hasStoredValue ? value : {};
    if (key !== 'custom') {
        const parameters: AttractorParameters = {};
        for (const spec of ATTRACTORS[key].spec) {
            const candidate = stored[spec.key];
            parameters[spec.key] = isFiniteNumber(candidate)
                ? candidate
                : defaults[spec.key];
        }
        return parameters;
    }
    const custom: AttractorParameters = { __dimensions: dimensions };
    for (const [coefficient, number] of Object.entries(stored)) {
        if (coefficient !== '__dimensions'
            && isFiniteNumber(number)
            && isPolynomialCoefficientKey(coefficient, dimensions)
        ) {
            custom[coefficient] = number;
        }
    }
    return hasStoredValue ? custom : { ...defaults };
}

export function normalizeStoredParameters(value: unknown): ViewerParameters {
    const defaults = createDefaultParameters();
    const stored = isRecord(value) ? value : {};
    const storedAttractors = isRecord(stored.attractorParameters)
        ? stored.attractorParameters
        : {};
    const storedCustom = isRecord(storedAttractors.custom)
        ? storedAttractors.custom
        : {};
    const dimensions = validDimension(stored.customDimensions)
        ? stored.customDimensions
        : validDimension(storedCustom.__dimensions)
            ? storedCustom.__dimensions
            : customDimensions(defaults.attractorParameters.custom);
    const attractorParameters = Object.fromEntries(
        ATTRACTOR_KEYS.map((key) => [
            key,
            normalizeAttractorParameters(storedAttractors[key], key, dimensions),
        ]),
    ) as AttractorParameterValues;
    const attractor = isAttractorKey(stored.attractor)
        ? stored.attractor
        : defaults.attractor;
    return {
        attractor,
        attractorParameters,
        dt: isPositiveDt(stored.dt) ? stored.dt : defaults.dt,
        speed: isPositiveSpeed(stored.speed) ? stored.speed : defaults.speed,
        maximumSpeed: typeof stored.maximumSpeed === 'boolean'
            ? stored.maximumSpeed
            : defaults.maximumSpeed,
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
        graphs: normalizeGraphs(stored.graphs, dimensions),
        projections: normalizeProjections(stored.projections, dimensions),
        customPalette: normalizeCustomPalette(stored.customPalette) ?? undefined,
        customStart: normalizeCustomStart(stored.customStart, dimensions),
        customDimensions: dimensions,
        renderAxes: normalizeAxes(stored.renderAxes, dimensions),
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
