import type { AttractorParameters } from '../definitions';

export type PolynomialAxis = 'dx' | 'dy' | 'dz';
export type PolynomialStart = [number, number, number];
export interface PolynomialTerm {
    key: string;
    label: string;
    degree: number;
}

export const POLYNOMIAL_TERMS: readonly PolynomialTerm[] = [
    { key: 'one', label: '1', degree: 0 },
    { key: 'x', label: 'x', degree: 1 },
    { key: 'y', label: 'y', degree: 1 },
    { key: 'z', label: 'z', degree: 1 },
    { key: 'x2', label: 'x²', degree: 2 },
    { key: 'y2', label: 'y²', degree: 2 },
    { key: 'z2', label: 'z²', degree: 2 },
    { key: 'xy', label: 'xy', degree: 2 },
    { key: 'xz', label: 'xz', degree: 2 },
    { key: 'yz', label: 'yz', degree: 2 },
    { key: 'x3', label: 'x³', degree: 3 },
    { key: 'y3', label: 'y³', degree: 3 },
    { key: 'z3', label: 'z³', degree: 3 },
    { key: 'x2y', label: 'x²y', degree: 3 },
    { key: 'x2z', label: 'x²z', degree: 3 },
    { key: 'xy2', label: 'xy²', degree: 3 },
    { key: 'y2z', label: 'y²z', degree: 3 },
    { key: 'xz2', label: 'xz²', degree: 3 },
    { key: 'yz2', label: 'yz²', degree: 3 },
    { key: 'xyz', label: 'xyz', degree: 3 },
];

export const POLYNOMIAL_AXES: readonly PolynomialAxis[] = ['dx', 'dy', 'dz'];
export const DEFAULT_CUSTOM_START: readonly number[] = [0.1, 0, 0];

export function coefficientKey(axis: PolynomialAxis, term: string): string {
    return `${axis}_${term}`;
}

export function polynomialCoefficientKeys(): string[] {
    return POLYNOMIAL_AXES.flatMap(axis =>
        POLYNOMIAL_TERMS.map(term => coefficientKey(axis, term.key)),
    );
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
    });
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
    });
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
    });
}

export function customPolynomial(
    values: Partial<AttractorParameters> = {},
): AttractorParameters {
    const coefficients: AttractorParameters = {};
    for (const key of polynomialCoefficientKeys()) {
        coefficients[key] = values[key] ?? 0;
    }
    return coefficients;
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

export function isPolynomialParameters(
    value: unknown,
): value is AttractorParameters {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false;
    }
    const record = value as Record<string, unknown>;
    return polynomialCoefficientKeys().every(key =>
        typeof record[key] === 'number' && Number.isFinite(record[key]),
    );
}

// Явные проверки позволяют нулевым коэффициентам почти не влиять на расчёт.
export function polynomialDerivative(
    x: number,
    y: number,
    z: number,
    c: AttractorParameters,
    output: [number, number, number],
): void {
    const x2 = x * x;
    const y2 = y * y;
    const z2 = z * z;
    let dx = c.dx_one;
    if (c.dx_x) dx += c.dx_x * x;
    if (c.dx_y) dx += c.dx_y * y;
    if (c.dx_z) dx += c.dx_z * z;
    if (c.dx_x2) dx += c.dx_x2 * x2;
    if (c.dx_y2) dx += c.dx_y2 * y2;
    if (c.dx_z2) dx += c.dx_z2 * z2;
    if (c.dx_xy) dx += c.dx_xy * x * y;
    if (c.dx_xz) dx += c.dx_xz * x * z;
    if (c.dx_yz) dx += c.dx_yz * y * z;
    if (c.dx_x3) dx += c.dx_x3 * x2 * x;
    if (c.dx_y3) dx += c.dx_y3 * y2 * y;
    if (c.dx_z3) dx += c.dx_z3 * z2 * z;
    if (c.dx_x2y) dx += c.dx_x2y * x2 * y;
    if (c.dx_x2z) dx += c.dx_x2z * x2 * z;
    if (c.dx_xy2) dx += c.dx_xy2 * x * y2;
    if (c.dx_y2z) dx += c.dx_y2z * y2 * z;
    if (c.dx_xz2) dx += c.dx_xz2 * x * z2;
    if (c.dx_yz2) dx += c.dx_yz2 * y * z2;
    if (c.dx_xyz) dx += c.dx_xyz * x * y * z;
    output[0] = dx;

    let dy = c.dy_one;
    if (c.dy_x) dy += c.dy_x * x;
    if (c.dy_y) dy += c.dy_y * y;
    if (c.dy_z) dy += c.dy_z * z;
    if (c.dy_x2) dy += c.dy_x2 * x2;
    if (c.dy_y2) dy += c.dy_y2 * y2;
    if (c.dy_z2) dy += c.dy_z2 * z2;
    if (c.dy_xy) dy += c.dy_xy * x * y;
    if (c.dy_xz) dy += c.dy_xz * x * z;
    if (c.dy_yz) dy += c.dy_yz * y * z;
    if (c.dy_x3) dy += c.dy_x3 * x2 * x;
    if (c.dy_y3) dy += c.dy_y3 * y2 * y;
    if (c.dy_z3) dy += c.dy_z3 * z2 * z;
    if (c.dy_x2y) dy += c.dy_x2y * x2 * y;
    if (c.dy_x2z) dy += c.dy_x2z * x2 * z;
    if (c.dy_xy2) dy += c.dy_xy2 * x * y2;
    if (c.dy_y2z) dy += c.dy_y2z * y2 * z;
    if (c.dy_xz2) dy += c.dy_xz2 * x * z2;
    if (c.dy_yz2) dy += c.dy_yz2 * y * z2;
    if (c.dy_xyz) dy += c.dy_xyz * x * y * z;
    output[1] = dy;

    let dz = c.dz_one;
    if (c.dz_x) dz += c.dz_x * x;
    if (c.dz_y) dz += c.dz_y * y;
    if (c.dz_z) dz += c.dz_z * z;
    if (c.dz_x2) dz += c.dz_x2 * x2;
    if (c.dz_y2) dz += c.dz_y2 * y2;
    if (c.dz_z2) dz += c.dz_z2 * z2;
    if (c.dz_xy) dz += c.dz_xy * x * y;
    if (c.dz_xz) dz += c.dz_xz * x * z;
    if (c.dz_yz) dz += c.dz_yz * y * z;
    if (c.dz_x3) dz += c.dz_x3 * x2 * x;
    if (c.dz_y3) dz += c.dz_y3 * y2 * y;
    if (c.dz_z3) dz += c.dz_z3 * z2 * z;
    if (c.dz_x2y) dz += c.dz_x2y * x2 * y;
    if (c.dz_x2z) dz += c.dz_x2z * x2 * z;
    if (c.dz_xy2) dz += c.dz_xy2 * x * y2;
    if (c.dz_y2z) dz += c.dz_y2z * y2 * z;
    if (c.dz_xz2) dz += c.dz_xz2 * x * z2;
    if (c.dz_yz2) dz += c.dz_yz2 * y * z2;
    if (c.dz_xyz) dz += c.dz_xyz * x * y * z;
    output[2] = dz;
}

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
    for (const term of POLYNOMIAL_TERMS) {
        const coefficient = parameters[coefficientKey(axis, term.key)];
        if (!coefficient) {
            continue;
        }
        const magnitude = Math.abs(coefficient);
        const body = term.label === '1'
            ? formatPolynomialNumber(magnitude)
            : magnitude === 1
                ? term.label
                : `${formatPolynomialNumber(magnitude)}${term.label}`;
        if (!result) {
            result = coefficient < 0 ? `−${body}` : body;
        } else {
            result += coefficient < 0 ? ` − ${body}` : ` + ${body}`;
        }
    }
    return result || '0';
}
