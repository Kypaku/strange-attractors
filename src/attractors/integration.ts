import type { AttractorParameters, Derivative } from './definitions';

export type Vector3Tuple = [number, number, number];
export const MAX_GPU_COORDINATE = 3.4028234e38;

const k1: number[] = [0, 0, 0];
const k2: number[] = [0, 0, 0];
const k3: number[] = [0, 0, 0];
const k4: number[] = [0, 0, 0];
const stage: number[] = [0, 0, 0];

function ensureScratch(dimensions: number): void {
    for (let index = k1.length; index < dimensions; index++) {
        k1.push(0);
        k2.push(0);
        k3.push(0);
        k4.push(0);
        stage.push(0);
    }
}

// Рунге–Кутта 4-го порядка (без аллокаций в цикле)
export function rk4(
    state: number[],
    derivative: Derivative,
    parameters: AttractorParameters,
    step: number,
): void {
    const dimensions = state.length;
    ensureScratch(dimensions);
    if (dimensions === 3) {
        rk4Three(state, derivative, parameters, step);
        return;
    }
    derivative(state, parameters, k1);
    for (let index = 0; index < dimensions; index++) {
        stage[index] = state[index] + 0.5 * step * k1[index];
    }
    derivative(stage, parameters, k2);
    for (let index = 0; index < dimensions; index++) {
        stage[index] = state[index] + 0.5 * step * k2[index];
    }
    derivative(stage, parameters, k3);
    for (let index = 0; index < dimensions; index++) {
        stage[index] = state[index] + step * k3[index];
    }
    derivative(stage, parameters, k4);
    const multiplier = step / 6;
    for (let index = 0; index < dimensions; index++) {
        state[index] += multiplier * (
            k1[index] + 2 * k2[index] + 2 * k3[index] + k4[index]
        );
    }
}

function rk4Three(
    state: number[],
    derivative: Derivative,
    parameters: AttractorParameters,
    step: number,
): void {
    derivative(state, parameters, k1);
    stage[0] = state[0] + 0.5 * step * k1[0];
    stage[1] = state[1] + 0.5 * step * k1[1];
    stage[2] = state[2] + 0.5 * step * k1[2];
    derivative(stage, parameters, k2);
    stage[0] = state[0] + 0.5 * step * k2[0];
    stage[1] = state[1] + 0.5 * step * k2[1];
    stage[2] = state[2] + 0.5 * step * k2[2];
    derivative(stage, parameters, k3);
    stage[0] = state[0] + step * k3[0];
    stage[1] = state[1] + step * k3[1];
    stage[2] = state[2] + step * k3[2];
    derivative(stage, parameters, k4);
    const multiplier = step / 6;
    state[0] += multiplier * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    state[1] += multiplier * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    state[2] += multiplier * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
}

export function isStateValid(state: readonly number[]): boolean {
    if (state.length === 3) {
        return Number.isFinite(state[0])
            && Number.isFinite(state[1])
            && Number.isFinite(state[2]);
    }
    for (let index = 0; index < state.length; index++) {
        if (!Number.isFinite(state[index])) {
            return false;
        }
    }
    return true;
}

export function isStateRenderable(
    state: readonly number[],
    origin: readonly number[],
): boolean {
    if (state.length === 3) {
        return Math.abs(state[0] - origin[0]) <= MAX_GPU_COORDINATE
            && Math.abs(state[1] - origin[1]) <= MAX_GPU_COORDINATE
            && Math.abs(state[2] - origin[2]) <= MAX_GPU_COORDINATE;
    }
    for (let index = 0; index < state.length; index++) {
        if (Math.abs(state[index] - origin[index]) > MAX_GPU_COORDINATE) {
            return false;
        }
    }
    return true;
}

export function copyState(target: number[], source: readonly number[]): void {
    if (target.length === 3) {
        target[0] = source[0] ?? 0;
        target[1] = source[1] ?? 0;
        target[2] = source[2] ?? 0;
        return;
    }
    for (let index = 0; index < target.length; index++) {
        target[index] = source[index] ?? 0;
    }
}
