import { ATTRACTOR_KEYS, ATTRACTORS } from './attractors';
import type { AttractorKey, AttractorParameters } from './attractors';
import {
    DEFAULT_PALETTE,
    DEFAULT_SINGLE_COLOR,
    isPaletteKey,
    isSingleColor,
} from './palettes';
import type { PaletteKey } from './palettes';
import {
    DEFAULT_CUSTOM_START,
    isPolynomialParameters,
} from './equation/polynomial';
import type { PolynomialStart } from './equation/polynomial';

export const PARAMETERS_FORMAT = 'strange-attractors';
export const PARAMETERS_FORMAT_VERSION = 1;

export type AttractorParameterValues = Record<AttractorKey, AttractorParameters>;
export type TrajectoryMode = 'lines' | 'points';

export interface ViewerParameters {
    attractor: AttractorKey;
    attractorParameters: AttractorParameterValues;
    dt: number;
    particleCount: number;
    tail: number;
    autoRotate: boolean;
    coordinateGrid: boolean;
    palette: PaletteKey;
    singleColor: string;
    trajectory: TrajectoryMode;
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
        customStart: [...DEFAULT_CUSTOM_START] as PolynomialStart,
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeCustomStart(value: unknown): PolynomialStart {
    if (
        Array.isArray(value)
        && value.length === 3
        && value.every(isFiniteNumber)
    ) {
        return [value[0], value[1], value[2]];
    }
    return [...DEFAULT_CUSTOM_START] as PolynomialStart;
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
        const custom = isPolynomialParameters(stored)
            ? stored
            : defaults;
        return { ...custom };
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
        coordinateGrid: typeof stored.coordinateGrid === 'boolean'
            ? stored.coordinateGrid
            : defaults.coordinateGrid,
        palette: isPaletteKey(stored.palette)
            ? stored.palette
            : defaults.palette,
        singleColor: isSingleColor(stored.singleColor)
            ? stored.singleColor
            : defaults.singleColor,
        trajectory: isTrajectoryMode(stored.trajectory)
            ? stored.trajectory
            : isTrajectoryMode(stored.trajectoryMode)
                ? stored.trajectoryMode
                : defaults.trajectory,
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

function isValidParameters(value: unknown): value is ViewerParameters {
    if (!isRecord(value) || !isAttractorKey(value.attractor)) {
        return false;
    }
    if (
        !isPositiveDt(value.dt)
        || !isParticleCount(value.particleCount)
        || !isTailLength(value.tail)
        || typeof value.autoRotate !== 'boolean'
        || (
            'coordinateGrid' in value
            && typeof value.coordinateGrid !== 'boolean'
        )
        || ('palette' in value && !isPaletteKey(value.palette))
        || ('singleColor' in value && !isSingleColor(value.singleColor))
        || ('trajectory' in value && !isTrajectoryMode(value.trajectory))
        || (
            !('trajectory' in value)
            && 'trajectoryMode' in value
            && !isTrajectoryMode(value.trajectoryMode)
        )
        || !isRecord(value.attractorParameters)
    ) {
        return false;
    }

    const attractorParameters = value.attractorParameters;
    for (const key of ATTRACTOR_KEYS) {
        const parameters = attractorParameters[key];
        if (key === 'custom' && parameters === undefined) {
            continue;
        }
        if (!isRecord(parameters)) {
            return false;
        }
        for (const spec of ATTRACTORS[key].spec) {
            if (!isFiniteNumber(parameters[spec.key])) {
                return false;
            }
        }
        if (key === 'custom' && !isPolynomialParameters(parameters)) {
            return false;
        }
    }
    if (
        'customStart' in value
        && (
            !Array.isArray(value.customStart)
            || value.customStart.length !== 3
            || !value.customStart.every(isFiniteNumber)
        )
    ) {
        return false;
    }
    return true;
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
            || !isValidParameters(parsed.parameters)
        ) {
            return null;
        }
        return normalizeStoredParameters(parsed.parameters);
    } catch {
        return null;
    }
}
