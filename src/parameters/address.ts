import { ATTRACTORS } from '../attractors/definitions';
import type { AttractorKey } from '../attractors/definitions';
import {
    isPolynomialCoefficientKey,
    variableName,
} from '../attractors/equation/polynomial';
import { DEFAULT_SINGLE_COLOR } from '../palettes/catalog';
import { customPaletteSelection } from '../palettes/catalog';
import type { CustomPalette } from '../palettes/catalog';
import { normalizeCustomPalette } from '../palettes/custom';
import {
    createDefaultParameters,
    normalizeStoredParameters,
} from './schema';
import type { ViewerParameters } from './schema';

const FORMAT_VERSION = '1';

export type AddressParametersResult =
    | { kind: 'empty' }
    | { kind: 'unsupported'; version: string }
    | { kind: 'invalid' }
    | { kind: 'parameters'; parameters: ViewerParameters };

function numberText(value: number): string {
    return Object.is(value, -0) ? '-0' : String(value);
}

function sameNumber(first: number, second: number): boolean {
    return Object.is(first, second);
}

function axisTokens(dimensions: number): string[] {
    return Array.from({ length: dimensions }, (_, index) =>
        variableName(index),
    );
}

function encodeAxes(values: readonly number[], dimensions: number): string {
    const names = axisTokens(dimensions);
    return values.map(value => names[value] ?? '').join('');
}

function parseSingleAxis(value: string, dimensions: number): number | null {
    const index = axisTokens(dimensions).indexOf(value);
    return index >= 0 ? index : null;
}

function parsePairs(
    value: string | null,
    dimensions: number,
): Array<[number, number]> | null {
    if (value === null) return null;
    const names = axisTokens(dimensions);
    const pairs: Array<[number, number]> = [];
    for (const part of value.split(',')) {
        let pair: [number, number] | null = null;
        for (let first = 0; first < names.length && !pair; first++) {
            for (let second = 0; second < names.length; second++) {
                if (first !== second
                    && `${names[first]}${names[second]}` === part
                ) {
                    pair = [first, second];
                    break;
                }
            }
        }
        if (!pair) return null;
        pairs.push(pair);
    }
    return pairs;
}

function parseAxisSequence(
    value: string | null,
    dimensions: number,
    length: number,
): number[] | null {
    if (value === null) return null;
    const source = value;
    const names = axisTokens(dimensions);
    function resolve(offset: number, remaining: number): number[] | null {
        if (remaining === 0) return offset === source.length ? [] : null;
        for (let index = 0; index < names.length; index++) {
            if (!source.startsWith(names[index], offset)) continue;
            const tail = resolve(offset + names[index].length, remaining - 1);
            if (tail) return [index, ...tail];
        }
        return null;
    }
    return resolve(0, length);
}

function appendNonDefaultNumber(
    params: URLSearchParams,
    key: string,
    value: number,
    fallback: number,
): void {
    if (!sameNumber(value, fallback)) params.set(key, numberText(value));
}

function appendArray<T>(
    params: URLSearchParams,
    key: string,
    value: readonly T[],
    fallback: readonly T[],
    format: (value: T) => string,
): void {
    const actual = value.map(format).join(',');
    const expected = fallback.map(format).join(',');
    if (actual !== expected) params.set(key, actual);
}

function paletteId(palette: CustomPalette): string {
    const text = `${palette.name}\0${palette.mode}\0${palette.colors.join(',')}`;
    let hash = 2166136261;
    for (let index = 0; index < text.length; index++) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return `link-${(hash >>> 0).toString(36)}`;
}

function encodedParameterKey(attractor: AttractorKey, key: string): string {
    return key === 'a' || key === 'v'
        ? `p_${attractor}_${key}`
        : key;
}

function appendSelectedAttractor(
    params: URLSearchParams,
    parameters: ViewerParameters,
): void {
    const key = parameters.attractor;
    const selected = parameters.attractorParameters[key];
    if (key !== 'custom') {
        for (const spec of ATTRACTORS[key].spec) {
            appendNonDefaultNumber(
                params,
                encodedParameterKey(key, spec.key),
                selected[spec.key],
                spec.defaultValue,
            );
        }
        return;
    }
    const dimensions = parameters.customDimensions;
    if (dimensions !== 3) params.set('dims', numberText(dimensions));
    appendArray(
        params,
        'start',
        parameters.customStart,
        createDefaultParameters().customStart.slice(0, dimensions).concat(
            Array.from(
                { length: Math.max(0, dimensions - 3) },
                () => 0,
            ),
        ),
        numberText,
    );
    const currentTerms = Object.entries(selected)
        .filter(([term, value]) =>
            term !== '__dimensions'
            && value !== 0
            && isPolynomialCoefficientKey(term, dimensions),
        )
        .sort(([first], [second]) => first.localeCompare(second));
    const defaultTerms = Object.entries(ATTRACTORS.custom.parameters)
        .filter(([term]) => term !== '__dimensions')
        .sort(([first], [second]) => first.localeCompare(second));
    const sameTerms = currentTerms.length === defaultTerms.length
        && currentTerms.every(([term, value], index) =>
            term === defaultTerms[index][0]
            && sameNumber(value, defaultTerms[index][1]),
        );
    if (!sameTerms) {
        params.set('eq', currentTerms
            .map(([term, value]) => `${term}:${numberText(value)}`)
            .join(';'));
    }
}

export function parametersToAddress(parameters: ViewerParameters): string {
    const defaults = createDefaultParameters();
    const params = new URLSearchParams();
    params.set('v', FORMAT_VERSION);
    params.set('a', parameters.attractor);
    appendSelectedAttractor(params, parameters);
    appendNonDefaultNumber(params, 'dt', parameters.dt, defaults.dt);
    appendNonDefaultNumber(params, 'particles', parameters.particleCount, defaults.particleCount);
    appendNonDefaultNumber(params, 'tail', parameters.tail, defaults.tail);
    if (parameters.autoRotate !== defaults.autoRotate) {
        params.set('rotate', parameters.autoRotate ? '1' : '0');
    }
    if (parameters.coordinateGrid !== defaults.coordinateGrid) {
        params.set('grid', parameters.coordinateGrid ? '1' : '0');
    }
    if (parameters.view !== defaults.view) params.set('view', parameters.view);
    appendArray(
        params,
        'graphs',
        parameters.graphs,
        defaults.graphs.filter(index => index < parameters.customDimensions),
        index => variableName(index),
    );
    const pairs = parameters.projections.map(
        pair => `${variableName(pair[0])}${variableName(pair[1])}`,
    );
    const defaultPairs = defaults.projections.map(
        pair => `${variableName(pair[0])}${variableName(pair[1])}`,
    );
    if (pairs.join(',') !== defaultPairs.join(',')) {
        params.set('planes', pairs.join(','));
    }
    const dimensions = parameters.attractor === 'custom'
        ? parameters.customDimensions
        : 3;
    const axes = encodeAxes(parameters.renderAxes, dimensions);
    if (axes !== encodeAxes(defaults.renderAxes, dimensions)) {
        params.set('axes', axes);
    }
    if (parameters.palette.startsWith('custom:')) {
        if (parameters.customPalette) {
            params.set('palette', 'custom');
            params.set('pname', parameters.customPalette.name);
            params.set('pmode', parameters.customPalette.mode);
            params.set('pcolors', parameters.customPalette.colors.join(','));
        } else {
            params.set('palette', defaults.palette);
        }
    } else if (parameters.palette !== defaults.palette) {
        params.set('palette', parameters.palette);
    }
    if (parameters.palette === 'single') {
        if (parameters.singleColor !== DEFAULT_SINGLE_COLOR) {
            params.set('color', parameters.singleColor);
        }
    }
    if (parameters.trajectory !== defaults.trajectory) {
        params.set('trajectory', parameters.trajectory);
    }
    appendNonDefaultNumber(params, 'speed', parameters.speed, defaults.speed);
    return params.toString();
}

function parseNumber(value: string | null): number | undefined {
    if (value === null || value.trim() === '') return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function parseBoolean(value: string | null): boolean | undefined {
    if (value === null) return undefined;
    if (value === '1') return true;
    if (value === '0') return false;
    return undefined;
}

function parseStart(
    value: string | null,
    dimensions: number,
): number[] | undefined {
    if (value === null) return undefined;
    const parts = value.split(',');
    if (parts.length > dimensions) return undefined;
    const result = parts.map(parseNumber);
    if (result.some(item => item === undefined)) return undefined;
    return result as number[];
}

export function parametersFromAddress(hash: string): AddressParametersResult {
    const source = hash.startsWith('#') ? hash.slice(1) : hash;
    if (!source) return { kind: 'empty' };
    try {
        const params = new URLSearchParams(source);
        const version = params.get('v');
        if (version !== FORMAT_VERSION) {
            return { kind: 'unsupported', version: version ?? '' };
        }
        const raw: Record<string, unknown> = {};
        const attractorValue = params.get('a');
        const attractor = Object.hasOwn(ATTRACTORS, attractorValue ?? '')
            ? attractorValue as AttractorKey
            : 'lorenz';
        raw.attractor = attractor;
        const dimensionsValue = parseNumber(params.get('dims'));
        const dimensions = dimensionsValue !== undefined
            && Number.isInteger(dimensionsValue)
            && dimensionsValue >= 2
            && Number.isSafeInteger(dimensionsValue)
            ? dimensionsValue
            : 3;
        raw.customDimensions = dimensions;
        const selected: Record<string, number> = {};
        if (attractor !== 'custom') {
            for (const spec of ATTRACTORS[attractor].spec) {
                const key = encodedParameterKey(attractor, spec.key);
                const parsed = parseNumber(params.get(key));
                if (parsed !== undefined) selected[spec.key] = parsed;
            }
        } else {
            Object.assign(selected, ATTRACTORS.custom.parameters, {
                __dimensions: dimensions,
            });
            const equation = params.get('eq');
            if (equation !== null) {
                for (const term of Object.keys(selected)) {
                    if (term !== '__dimensions') delete selected[term];
                }
                for (const entry of equation.split(';')) {
                    if (!entry) continue;
                    const separator = entry.indexOf(':');
                    const key = entry.slice(0, separator);
                    const parsed = separator >= 0
                        ? parseNumber(entry.slice(separator + 1))
                        : undefined;
                    if (parsed !== undefined
                        && isPolynomialCoefficientKey(key, dimensions)
                    ) {
                        selected[key] = parsed;
                    }
                }
            }
        }
        raw.attractorParameters = { [attractor]: selected };
        raw.dt = parseNumber(params.get('dt'));
        raw.particleCount = parseNumber(params.get('particles'));
        raw.tail = parseNumber(params.get('tail'));
        raw.autoRotate = parseBoolean(params.get('rotate'));
        raw.coordinateGrid = parseBoolean(params.get('grid'));
        raw.view = params.get('view');
        raw.speed = parseNumber(params.get('speed'));
        raw.trajectory = params.get('trajectory');
        const graphNames = params.get('graphs')?.split(',');
        if (graphNames) {
            const graphs = graphNames.map((name) => {
                const axis = parseSingleAxis(name, dimensions);
                return axis;
            });
            if (graphNames.length > 0 && graphs.every(axis => axis !== null)) {
                raw.graphs = graphs;
            }
        }
        const pairs = parsePairs(params.get('planes'), dimensions);
        if (pairs) raw.projections = pairs;
        const axes = parseAxisSequence(params.get('axes'), dimensions, 3);
        if (axes) raw.renderAxes = axes;
        const start = parseStart(params.get('start'), dimensions);
        if (start) raw.customStart = start;
        const paletteName = params.get('palette');
        if (paletteName === 'custom') {
            const palette = normalizeCustomPalette({
                id: 'link',
                name: params.get('pname'),
                mode: params.get('pmode'),
                colors: params.get('pcolors')?.split(','),
            });
            if (palette) {
                palette.id = paletteId(palette);
                raw.customPalette = palette;
                raw.palette = customPaletteSelection(palette.id);
            }
        } else if (paletteName !== null) {
            raw.palette = paletteName;
        }
        const color = params.get('color');
        if (color !== null) raw.singleColor = color;
        return {
            kind: 'parameters',
            parameters: normalizeStoredParameters(raw),
        };
    } catch {
        return { kind: 'invalid' };
    }
}
