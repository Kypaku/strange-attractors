import type { Derivative } from '../attractors/definitions';
import {
    copyState,
    isStateRenderable,
    isStateValid,
    rk4,
} from '../attractors/integration';
import type { Vector3Tuple } from '../attractors/integration';
import type { StillRenderSource } from './stillTypes';

export const STILL_TRANSIT_STEPS = 2000;
export const STILL_CHUNK_POINTS = 4096;

export interface StillChunk {
    points: Float32Array;
    colors: Float32Array;
    length: number;
    completed: number;
}

export class StillIntegrator {
    private readonly states: Vector3Tuple[];
    private readonly starts: Vector3Tuple[];
    private readonly buffer = new Float32Array(STILL_CHUNK_POINTS * 3);
    private readonly colors = new Float32Array(STILL_CHUNK_POINTS * 3);
    private particle = 0;
    private step = 0;
    private completed = 0;
    private readonly total: number;
    readonly heads: Float32Array;

    constructor(
        source: StillRenderSource,
        private readonly particleCount: number,
        private readonly pointCount: number,
        private readonly derivative: Derivative,
    ) {
        this.starts = Array.from({ length: particleCount }, (_, index) => {
            if (source.starts[index]) {
                return [...source.starts[index]] as Vector3Tuple;
            }
            const base = source.starts[0];
            return [
                base[0] + 0.8 * index * 0.004,
                base[1] + index * 0.004,
                base[2] + 0.6 * index * 0.004,
            ];
        });
        this.states = this.starts.map((start) => [...start] as Vector3Tuple);
        this.heads = new Float32Array(particleCount * 3);
        this.total = particleCount * pointCount;
    }

    next(
        source: StillRenderSource,
        colorAt: (index: number) => [number, number, number],
    ): StillChunk | null {
        if (this.particle >= this.particleCount) {
            return null;
        }
        const startTime = performance.now();
        const chunkParticle = this.particle;
        let length = 0;
        let absolute = this.completed;
        while (
            this.particle === chunkParticle
            && length < STILL_CHUNK_POINTS
            && performance.now() - startTime < 18
        ) {
            const state = this.states[this.particle];
            rk4(state, this.derivative, source.parameters, source.dt);
            if (
                !isStateValid(state)
                || !isStateRenderable(state, source.origin)
            ) {
                copyState(state, this.starts[this.particle]);
                this.step = STILL_TRANSIT_STEPS;
            }
            if (this.step >= STILL_TRANSIT_STEPS) {
                const offset = length * 3;
                const head = this.particle * 3;
                const [red, green, blue] = colorAt(this.particle);
                this.buffer[offset] = state[0] - source.origin[0];
                this.buffer[offset + 1] = state[1] - source.origin[1];
                this.buffer[offset + 2] = state[2] - source.origin[2];
                this.colors[offset] = red;
                this.colors[offset + 1] = green;
                this.colors[offset + 2] = blue;
                this.heads[head] = this.buffer[offset];
                this.heads[head + 1] = this.buffer[offset + 1];
                this.heads[head + 2] = this.buffer[offset + 2];
                length++;
                absolute++;
            }
            this.step++;
            if (this.step - STILL_TRANSIT_STEPS >= this.pointCount) {
                this.particle++;
                this.step = 0;
            }
        }
        this.completed = absolute;
        return { points: this.buffer, colors: this.colors, length, completed: this.completed };
    }

    get progress(): number {
        return this.completed / Math.max(1, this.total);
    }

    get done(): boolean {
        return this.particle >= this.particleCount;
    }
}
