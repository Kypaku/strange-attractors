import type { AttractorParameters, Derivative } from '../definitions';

export type PolynomialAxis = number;
export type PolynomialStart = number[];

export interface PolynomialTerm {
    key: string;
    label: string;
    degree: number;
    factors: number[];
}

const BASE_NAMES = ['x', 'y', 'z', 'w', 'v', 'u'] as const;
const SUPERSCRIPT: Readonly<Record<number, string>> = {
    2: '²',
    3: '³',
};
export const DEFAULT_CUSTOM_START: readonly number[] = [0.1, 0, 0];

export function variableName(index: number): string {
    return BASE_NAMES[index] ?? `x${toSubscript(index + 1)}`;
}

function toSubscript(value: number): string {
    const digits = '₀₁₂₃₄₅₆₇₈₉';
    return String(value).split('').map(
        digit => digits[Number(digit)],
    ).join('');
}

export function axisName(index: number): string {
    return BASE_NAMES[index] ? `d${BASE_NAMES[index]}` : `dx${index + 1}`;
}

export function termFromFactors(factors: readonly number[]): PolynomialTerm {
    const sorted = [...factors].sort((a, b) => a - b);
    const counts = new Map<number, number>();
    for (const factor of sorted) {
        counts.set(factor, (counts.get(factor) ?? 0) + 1);
    }
    const label = sorted.length === 0
        ? '1'
        : [...counts].map(([factor, count]) =>
            `${variableName(factor)}${SUPERSCRIPT[count] ?? ''}`,
        ).join('');
    return {
        key: termKeyFromFactors(sorted),
        label,
        degree: sorted.length,
        factors: sorted,
    };
}

function termKeyFromFactors(factors: readonly number[]): string {
    if (factors.length === 0) return 'one';
    if (factors.every(factor => factor < 3)) {
        const counts = [0, 0, 0];
        for (const factor of factors) counts[factor]++;
        let key = '';
        for (let index = 0; index < counts.length; index++) {
            if (counts[index] > 0) {
                key += ['x', 'y', 'z'][index];
                if (counts[index] > 1) key += counts[index];
            }
        }
        return key;
    }
    return factors.map(factor =>
        BASE_NAMES[factor] ?? `x${factor + 1}`,
    ).join('*');
}

export function coefficientKey(axis: PolynomialAxis, term: string): string {
    return `${axisName(axis)}_${term}`;
}

function parseTermKey(term: string): number[] | null {
    if (term === 'one') return [];
    const legacy = /^([xyz])([23])?([xyz])?([23])?([xyz])?$/.exec(term);
    if (legacy) {
        const factors: number[] = [];
        for (let part = 1; part < legacy.length; part += 2) {
            const variable = legacy[part];
            if (!variable) continue;
            const index = variable === 'x' ? 0 : variable === 'y' ? 1 : 2;
            const count = Number(legacy[part + 1] ?? 1);
            for (let repeat = 0; repeat < count; repeat++) factors.push(index);
        }
        if (factors.length <= 3) return factors;
    }
    const names = term.split('*');
    const factors: number[] = [];
    for (const name of names) {
        const index = BASE_NAMES.indexOf(name as (typeof BASE_NAMES)[number]);
        if (index >= 0) {
            factors.push(index);
            continue;
        }
        const numeric = /^x(\d+)$/.exec(name);
        if (!numeric) return null;
        factors.push(Number(numeric[1]) - 1);
    }
    return factors.length <= 3 ? factors : null;
}

export function isPolynomialCoefficientKey(
    value: string,
    dimensions: number,
): boolean {
    const separator = value.indexOf('_');
    if (separator < 0) return false;
    const axis = axisIndex(value.slice(0, separator));
    const factors = parseTermKey(value.slice(separator + 1));
    return axis >= 0
        && axis < dimensions
        && factors !== null
        && factors.every(factor => factor >= 0 && factor < dimensions);
}

export function polynomialTerms(parameters: AttractorParameters, axis: number): PolynomialTerm[] {
    const prefix = `${axisName(axis)}_`;
    const terms: PolynomialTerm[] = [];
    for (const [key, value] of Object.entries(parameters)) {
        if (!key.startsWith(prefix) || !value) continue;
        const factors = parseTermKey(key.slice(prefix.length));
        if (factors) terms.push(termFromFactors(factors));
    }
    return terms;
}

export function lorenzPolynomial(parameters: AttractorParameters): AttractorParameters {
    return customPolynomial({
        dx_x: -parameters.sigma,
        dx_y: parameters.sigma,
        dy_x: parameters.rho,
        dy_y: -1,
        dy_xz: -1,
        dz_xy: 1,
        dz_z: -parameters.beta,
    }, 3);
}

export function rosslerPolynomial(parameters: AttractorParameters): AttractorParameters {
    return customPolynomial({
        dx_y: -1,
        dx_z: -1,
        dy_x: 1,
        dy_y: parameters.a,
        dz_one: parameters.b,
        dz_z: -parameters.c,
        dz_xz: 1,
    }, 3);
}

export function halvorsenPolynomial(parameters: AttractorParameters): AttractorParameters {
    return customPolynomial({
        dx_x: -parameters.a,
        dx_y: -4,
        dx_z: -4,
        dx_y2: -1,
        dy_x: -4,
        dy_y: -parameters.a,
        dy_z: -4,
        dy_z2: -1,
        dz_x: -4,
        dz_y: -4,
        dz_z: -parameters.a,
        dz_x2: -1,
    }, 3);
}

export function vanDerPolPolynomial(): AttractorParameters {
    return customPolynomial({
        dx_y: 1,
        dy_x: -1,
        dy_y: 1.5,
        dy_x2y: -1.5,
    }, 2);
}

export function hyperchaoticRosslerPolynomial(): AttractorParameters {
    return customPolynomial({
        dx_y: -1,
        dx_z: -1,
        dy_x: 1,
        dy_y: 0.25,
        dy_w: 1,
        dz_one: 3,
        dz_xz: 1,
        dw_z: -0.5,
        dw_w: 0.05,
    }, 4);
}

export function customPolynomial(
    values: Partial<AttractorParameters> = {},
    dimensions = 3,
): AttractorParameters {
    const result: AttractorParameters = { __dimensions: dimensions };
    for (const [key, value] of Object.entries(values)) {
        if (value !== undefined && value !== 0) result[key] = value;
    }
    return result;
}

export const DEFAULT_CUSTOM_PARAMETERS = customPolynomial({
    dx_x: -10,
    dx_y: 10,
    dy_x: 28,
    dy_y: -1,
    dy_xz: -1,
    dz_xy: 1,
    dz_z: -8 / 3,
});

export function customDimensions(parameters: AttractorParameters): number {
    return Number.isInteger(parameters.__dimensions)
        ? Math.max(2, parameters.__dimensions)
        : 3;
}

export function isPolynomialParameters(
    value: unknown,
): value is AttractorParameters {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false;
    }
    return Object.values(value).every(
        item => typeof item === 'number' && Number.isFinite(item),
    );
}

interface CompiledTerm {
    coefficient: number;
    factors: number[];
}

const compiled = new WeakMap<AttractorParameters, CompiledTerm[][]>();

function compile(parameters: AttractorParameters): CompiledTerm[][] {
    const cached = compiled.get(parameters);
    if (cached) return cached;
    const equations = Array.from({ length: customDimensions(parameters) }, () =>
        [] as CompiledTerm[]);
    for (const [key, coefficient] of Object.entries(parameters)) {
        if (key === '__dimensions' || !coefficient) continue;
        const separator = key.indexOf('_');
        if (separator < 0) continue;
        const axis = axisIndex(key.slice(0, separator));
        const factors = parseTermKey(key.slice(separator + 1));
        if (axis >= 0 && axis < equations.length && factors?.every(
            factor => factor < equations.length,
        )) {
            equations[axis].push({ coefficient, factors });
        }
    }
    compiled.set(parameters, equations);
    return equations;
}

function axisIndex(axis: string): number {
    const base = BASE_NAMES.indexOf(axis.slice(1) as (typeof BASE_NAMES)[number]);
    if (axis.startsWith('d') && base >= 0) return base;
    const numeric = /^dx(\d+)$/.exec(axis);
    return numeric ? Number(numeric[1]) - 1 : -1;
}

export const polynomialDerivative: Derivative = (state, parameters, output) => {
    const equations = compile(parameters);
    for (let axis = 0; axis < equations.length; axis++) {
        let value = 0;
        for (const term of equations[axis]) {
            let product = term.coefficient;
            for (const factor of term.factors) product *= state[factor];
            value += product;
        }
        output[axis] = value;
    }
};

export function formatPolynomialNumber(value: number): string {
    const absolute = Math.abs(value);
    if (absolute >= 1e21 || (absolute > 0 && absolute < 1e-4)) {
        return String(Number(value.toExponential(2)));
    }
    const formatted = absolute >= 100
        ? value.toFixed(0)
        : absolute >= 10
            ? value.toFixed(1)
            : absolute >= 1
                ? value.toFixed(2)
                : absolute >= 0.01
                    ? value.toFixed(3)
                    : value.toFixed(4);
    return String(Number(formatted));
}

export function formatPolynomial(
    parameters: AttractorParameters,
    axis: PolynomialAxis,
): string {
    let result = '';
    for (const term of polynomialTerms(parameters, axis)) {
        const coefficient = parameters[coefficientKey(axis, term.key)];
        if (!coefficient) continue;
        const magnitude = Math.abs(coefficient);
        const body = term.label === '1'
            ? formatPolynomialNumber(magnitude)
            : magnitude === 1
                ? term.label
                : `${formatPolynomialNumber(magnitude)}${term.label}`;
        if (!result) result = coefficient < 0 ? `−${body}` : body;
        else result += coefficient < 0 ? ` − ${body}` : ` + ${body}`;
    }
    return result || '0';
}
