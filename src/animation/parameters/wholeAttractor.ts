import { ATTRACTORS } from '../../attractors/definitions';
import type { AttractorParameters } from '../../attractors/definitions';
import type { DensityChunk } from '../../render/helpers/densityCanvas';
import { StillIntegrator } from '../../render/stillIntegration';
import type { StillRenderSource } from '../../render/stillTypes';
import { throwIfCancelled, yieldToBrowser } from '../types';
import type { AnimationSettings } from '../settings';

export interface WholeAttractorFrame {
    chunks: DensityChunk[];
    invalidRatio: number;
    pointSpan: number;
}

export async function integrateWholeAttractor(
    source: StillRenderSource,
    parameters: AttractorParameters,
    settings: AnimationSettings,
    colorAt: (index: number) => [number, number, number],
    cancelled: () => boolean,
    pointsPerParticle = settings.pointsPerParticle,
    onProgress?: (percent: number) => void,
): Promise<WholeAttractorFrame> {
    const frameSource = { ...source, parameters };
    const integrator = new StillIntegrator(
        frameSource,
        settings.particles,
        pointsPerParticle,
        ATTRACTORS[source.attractor].derivative,
    );
    const chunks: DensityChunk[] = [];
    while (!integrator.done) {
        throwIfCancelled(cancelled());
        const chunk = integrator.next(frameSource, colorAt);
        if (chunk && chunk.length > 0) {
            chunks.push({
                points: chunk.points.slice(0, chunk.length * 3),
                colors: chunk.colors.slice(0, chunk.length * 3),
                length: chunk.length,
            });
        }
        onProgress?.(integrator.progress * 100);
        await yieldToBrowser();
    }
    return {
        chunks,
        invalidRatio: measureInvalidRatio(integrator),
        pointSpan: measurePointSpan(chunks),
    };
}

export function sampleFitChunks(chunks: DensityChunk[]): DensityChunk {
    const minimum = [Infinity, Infinity, Infinity];
    const maximum = [-Infinity, -Infinity, -Infinity];
    for (const chunk of chunks) {
        for (let index = 0; index < chunk.length; index++) {
            const offset = index * 3;
            for (let axis = 0; axis < 3; axis++) {
                minimum[axis] = Math.min(
                    minimum[axis],
                    chunk.points[offset + axis],
                );
                maximum[axis] = Math.max(
                    maximum[axis],
                    chunk.points[offset + axis],
                );
            }
        }
    }
    if (!Number.isFinite(minimum[0]) || !Number.isFinite(maximum[0])) {
        return {
            points: new Float32Array(),
            colors: new Float32Array(),
            length: 0,
        };
    }
    const points = Array.from({ length: 8 }, (_, corner) => [
        corner & 1 ? maximum[0] : minimum[0],
        corner & 2 ? maximum[1] : minimum[1],
        corner & 4 ? maximum[2] : minimum[2],
    ]).flat();
    return {
        points: new Float32Array(points),
        colors: new Float32Array(points.length),
        length: 8,
    };
}

function measureInvalidRatio(integrator: StillIntegrator): number {
    return integrator.invalidSteps / Math.max(1, integrator.integratedSteps);
}

function measurePointSpan(chunks: DensityChunk[]): number {
    const minimum = [Infinity, Infinity, Infinity];
    const maximum = [-Infinity, -Infinity, -Infinity];
    for (const chunk of chunks) {
        for (let index = 0; index < chunk.length; index++) {
            const offset = index * 3;
            for (let axis = 0; axis < 3; axis++) {
                minimum[axis] = Math.min(minimum[axis], chunk.points[offset + axis]);
                maximum[axis] = Math.max(maximum[axis], chunk.points[offset + axis]);
            }
        }
    }
    return maximum.reduce(
        (span, value, axis) => span + Math.max(0, value - minimum[axis]),
        0,
    );
}
