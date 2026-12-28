import type { Derivative } from '../attractors/definitions';
import {
    copyState,
    isStateRenderable,
    isStateValid,
    rk4,
} from '../attractors/integration';
import { projectState } from '../simulation/helpers/axes';
import type { StillRenderSource } from './stillTypes';

export const STILL_TRANSIT_STEPS = 2000;
export const STILL_CHUNK_POINTS = 4096;

export interface StillChunk {
    points: Float32Array;
    colors: Float32Array;
    length: number;
    completed: number;
}

export function createStillStarts(
    source: StillRenderSource,
    particleCount: number,
): number[][] {
    return Array.from({ length: particleCount }, (_, index) => {
        if (source.starts[index]) {
            return Array.from(
                { length: source.dimensions },
                (_, coordinate) => source.starts[index][coordinate] ?? 0,
            );
        }
        const base = source.starts[0];
        return Array.from(
            { length: source.dimensions },
            (_, coordinate) => (base[coordinate] ?? 0)
                + (
                    coordinate === 0
                        ? 0.8
                        : coordinate === 1
                            ? 1
                            : coordinate === 2
                                ? 0.6
                                : 0.5 + (coordinate % 3) * 0.1
                ) * index * 0.004,
        );
    });
}

export class StillIntegrator {
    private readonly states: number[][];
    private readonly starts: number[][];
    private readonly buffer = new Float32Array(STILL_CHUNK_POINTS * 3);
    private readonly colors = new Float32Array(STILL_CHUNK_POINTS * 3);
    private particle = 0;
    private step = 0;
    private attempts = 0;
    private completed = 0;
    private readonly total: number;
    invalidSteps = 0;
    integratedSteps = 0;
    readonly heads: Float32Array;

    constructor(
        source: StillRenderSource,
        private readonly particleCount: number,
        private readonly pointCount: number,
        private readonly derivative: Derivative,
    ) {
        this.starts = createStillStarts(source, particleCount);
        this.states = this.starts.map((start) => [...start]);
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
            this.attempts++;
            this.integratedSteps++;
            if (
                !isStateValid(state)
                || !isStateRenderable(state, source.origin)
            ) {
                this.invalidSteps++;
                copyState(state, this.starts[this.particle]);
                this.step = STILL_TRANSIT_STEPS;
            }
            if (this.step >= STILL_TRANSIT_STEPS) {
                const offset = length * 3;
                const head = this.particle * 3;
                const [red, green, blue] = colorAt(this.particle);
                projectState(
                    state,
                    source.axes,
                    source.origin,
                    this.buffer,
                    offset,
                );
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
            if (this.attempts >= STILL_TRANSIT_STEPS + this.pointCount) {
                this.particle++;
                this.step = 0;
                this.attempts = 0;
            }
        }
        this.completed = absolute;
        return { points: this.buffer, colors: this.colors, length, completed: this.completed };
    }

    get progress(): number {
        return Math.min(1, this.completed / Math.max(1, this.total));
    }

    get done(): boolean {
        return this.particle >= this.particleCount;
    }
}
