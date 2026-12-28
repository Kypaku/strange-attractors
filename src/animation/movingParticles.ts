import { ATTRACTORS } from '../attractors/definitions';
import {
    copyState,
    isStateRenderable,
    isStateValid,
    rk4,
} from '../attractors/integration';
import { projectState } from '../simulation/helpers/axes';
import type { DensityChunk } from '../render/helpers/densityCanvas';
import { createStillStarts } from '../render/stillIntegration';
import type { StillRenderSource } from '../render/stillTypes';
import { throwIfCancelled, yieldToBrowser } from './types';
import type { AnimationSettings } from './settings';

interface MovingParticle {
    state: number[];
    start: number[];
    positions: Float32Array;
    ordered: Float32Array;
    colors: Float32Array;
    cursor: number;
    count: number;
}

const MAX_WORK_MS = 20;

export class MovingParticles {
    private readonly particles: MovingParticle[];
    private step = 0;

    constructor(
        source: StillRenderSource,
        private readonly settings: AnimationSettings,
        private readonly cancelled: () => boolean,
    ) {
        this.particles = createStillStarts(source, settings.particles).map(
            (start, index) => {
                const positions = new Float32Array(settings.tail * 3);
                const snapshot = source.movingParticles[index];
                const particleStart = snapshot ? snapshot.state : start;
                const pointCount = snapshot
                    ? Math.min(settings.tail, snapshot.points.length / 3)
                    : 0;
                if (snapshot && pointCount > 0) {
                    const padding = settings.tail - pointCount;
                    const pointOffset = snapshot.points.length - pointCount * 3;
                    for (let point = 0; point < padding; point++) {
                        positions.set(snapshot.points.subarray(
                            pointOffset,
                            pointOffset + 3,
                        ), point * 3);
                    }
                    positions.set(
                        snapshot.points.subarray(pointOffset),
                        padding * 3,
                    );
                }
                return {
                    state: [...particleStart],
                    start,
                    positions,
                    ordered: new Float32Array(settings.tail * 3),
                    colors: new Float32Array(settings.tail * 3),
                    cursor: 0,
                    count: pointCount > 0 ? settings.tail : 0,
                };
            },
        );
    }

    async prepare(source: StillRenderSource, colorAt: (index: number) => [number, number, number]): Promise<void> {
        for (const particle of this.particles) {
            const color = colorAt(this.particles.indexOf(particle));
            for (let index = 0; index < this.settings.tail; index++) {
                const gradient = Math.pow(
                    index / Math.max(1, this.settings.tail - 1),
                    1.7,
                );
                particle.colors.set([
                    color[0] * gradient,
                    color[1] * gradient,
                    color[2] * gradient,
                ], index * 3);
            }
        }
        const missing = this.particles.filter((particle) => particle.count === 0);
        if (missing.length > 0) {
            await this.advanceSteps(source, this.settings.tail, missing);
        }
    }

    async advanceTo(source: StillRenderSource, targetStep: number): Promise<void> {
        const delta = Math.max(0, targetStep - this.step);
        await this.advanceSteps(source, delta);
        this.step = targetStep;
    }

    chunks(): DensityChunk[] {
        return this.particles.map((particle) => {
            const count = particle.count;
            for (let index = 0; index < count; index++) {
                const sourceIndex = (
                    particle.cursor - count + index + this.settings.tail
                ) % this.settings.tail;
                particle.ordered.set(
                    particle.positions.subarray(sourceIndex * 3, sourceIndex * 3 + 3),
                    index * 3,
                );
            }
            return {
                points: particle.ordered,
                colors: particle.colors,
                length: count,
            };
        });
    }

    heads(): Float32Array {
        const heads = new Float32Array(this.particles.length * 3);
        this.particles.forEach((particle, index) => {
            const sourceIndex = (
                particle.cursor - 1 + this.settings.tail
            ) % this.settings.tail;
            heads.set(
                particle.positions.subarray(sourceIndex * 3, sourceIndex * 3 + 3),
                index * 3,
            );
        });
        return heads;
    }

    private async advanceSteps(
        source: StillRenderSource,
        steps: number,
        particles = this.particles,
    ): Promise<void> {
        const definition = ATTRACTORS[source.attractor];
        let workStarted = performance.now();
        for (const particle of particles) {
            for (let index = 0; index < steps; index++) {
                throwIfCancelled(this.cancelled());
                rk4(particle.state, definition.derivative, source.parameters, source.dt);
                if (
                    !isStateValid(particle.state)
                    || !isStateRenderable(particle.state, source.origin)
                ) {
                    copyState(particle.state, particle.start);
                    particle.count = 0;
                }
                projectState(
                    particle.state,
                    source.axes,
                    source.origin,
                    particle.positions,
                    particle.cursor * 3,
                );
                particle.cursor = (particle.cursor + 1) % this.settings.tail;
                particle.count = Math.min(
                    this.settings.tail,
                    particle.count + 1,
                );
                if (performance.now() - workStarted >= MAX_WORK_MS) {
                    await yieldToBrowser();
                    workStarted = performance.now();
                }
            }
        }
    }
}
