import type { AttractorParameters, Derivative } from './definitions';

export type Vector3Tuple = [number, number, number];
export const MAX_GPU_COORDINATE = 3.4028234e38;

const k1: Vector3Tuple = [0, 0, 0];
const k2: Vector3Tuple = [0, 0, 0];
const k3: Vector3Tuple = [0, 0, 0];
const k4: Vector3Tuple = [0, 0, 0];

// Рунге–Кутта 4-го порядка (без аллокаций в цикле)
export function rk4(
    state: Vector3Tuple,
    derivative: Derivative,
    parameters: AttractorParameters,
    step: number,
): void {
    derivative(state[0], state[1], state[2], parameters, k1);
    derivative(
        state[0] + 0.5 * step * k1[0],
        state[1] + 0.5 * step * k1[1],
        state[2] + 0.5 * step * k1[2],
        parameters,
        k2,
    );
    derivative(
        state[0] + 0.5 * step * k2[0],
        state[1] + 0.5 * step * k2[1],
        state[2] + 0.5 * step * k2[2],
        parameters,
        k3,
    );
    derivative(
        state[0] + step * k3[0],
        state[1] + step * k3[1],
        state[2] + step * k3[2],
        parameters,
        k4,
    );

    const multiplier = step / 6;
    state[0] += multiplier * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    state[1] += multiplier * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    state[2] += multiplier * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
}

export function isStateValid(state: Vector3Tuple): boolean {
    return Number.isFinite(state[0])
        && Number.isFinite(state[1])
        && Number.isFinite(state[2]);
}

export function isStateRenderable(
    state: Vector3Tuple,
    origin: readonly number[],
): boolean {
    return Math.abs(state[0] - origin[0]) <= MAX_GPU_COORDINATE
        && Math.abs(state[1] - origin[1]) <= MAX_GPU_COORDINATE
        && Math.abs(state[2] - origin[2]) <= MAX_GPU_COORDINATE;
}

export function copyState(target: Vector3Tuple, source: readonly number[]): void {
    target[0] = source[0];
    target[1] = source[1];
    target[2] = source[2];
}
