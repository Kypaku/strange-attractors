import type { AttractorParameters, Derivative } from '../../attractors/definitions';
import {
    copyState,
    MAX_GPU_COORDINATE,
    rk4,
} from '../../attractors/integration';
import type { RenderAxes } from '../../parameters/schema';
import type { Particle } from '../../render/particleBufferTypes';
import type { ParticleBounds } from '../../render/particleBounds';

interface ParticleAdvanceOptions {
    particles: readonly Particle[];
    count: number;
    tail: number;
    dimensions: number;
    axes: RenderAxes;
    origin: readonly number[];
    bounds: ParticleBounds;
    headPosition: Float32Array;
    steps: number;
    derivative: Derivative;
    parameters: AttractorParameters;
    dt: number;
    startTime: number;
}

function coordinate(
    state: ArrayLike<number>,
    axis: number,
): number {
    return axis < state.length ? state[axis] : 0;
}

function stateIsRenderable(
    state: readonly number[],
    origin: readonly number[],
): boolean {
    for (let index = 0; index < state.length; index++) {
        if (
            !Number.isFinite(state[index])
            || Math.abs(state[index] - (origin[index] ?? 0))
                > MAX_GPU_COORDINATE
        ) {
            return false;
        }
    }
    return true;
}

export function advanceParticles(options: ParticleAdvanceOptions): boolean {
    const {
        particles,
        count,
        tail,
        dimensions,
        axes,
        origin,
        bounds,
        headPosition,
        steps,
        derivative,
        parameters,
        dt,
        startTime,
    } = options;
    const storedSteps = Math.min(steps, tail);
    const firstStoredStep = steps - storedSteps;
    const axis0 = axes[0];
    const axis1 = axes[1];
    const axis2 = axes[2];
    const origin0 = coordinate(origin, axis0);
    const origin1 = coordinate(origin, axis1);
    const origin2 = coordinate(origin, axis2);
    let minimumX = bounds.box.min.x;
    let minimumY = bounds.box.min.y;
    let minimumZ = bounds.box.min.z;
    let maximumX = bounds.box.max.x;
    let maximumY = bounds.box.max.y;
    let maximumZ = bounds.box.max.z;
    let runaway = false;
    for (let index = 0; index < count; index++) {
        const particle = particles[index];
        let pointCount = particle.count;
        const excess = pointCount + storedSteps - tail;
        if (excess > 0) {
            particle.position.copyWithin(0, excess * 3, pointCount * 3);
            particle.graphPosition.copyWithin(
                0,
                excess * dimensions,
                pointCount * dimensions,
            );
            particle.time.copyWithin(0, excess, pointCount);
            pointCount -= excess;
        }
        for (let substep = 0; substep < steps; substep++) {
            rk4(particle.state, derivative, parameters, dt);
            if (!stateIsRenderable(particle.state, origin)) {
                runaway = true;
                copyState(particle.state, particle.start);
                pointCount = 0;
            }
            if (substep < firstStoredStep) {
                continue;
            }
            const offset = pointCount * 3;
            const x = coordinate(particle.state, axis0) - origin0;
            const y = coordinate(particle.state, axis1) - origin1;
            const z = coordinate(particle.state, axis2) - origin2;
            particle.position[offset] = x;
            particle.position[offset + 1] = y;
            particle.position[offset + 2] = z;
            const graphOffset = pointCount * dimensions;
            if (dimensions === 3) {
                particle.graphPosition[graphOffset] = particle.state[0];
                particle.graphPosition[graphOffset + 1] = particle.state[1];
                particle.graphPosition[graphOffset + 2] = particle.state[2];
            } else {
                for (
                    let component = 0;
                    component < dimensions;
                    component++
                ) {
                    particle.graphPosition[graphOffset + component] =
                        particle.state[component];
                }
            }
            particle.time[pointCount] = startTime + (substep + 1) * dt;
            minimumX = Math.min(minimumX, x);
            minimumY = Math.min(minimumY, y);
            minimumZ = Math.min(minimumZ, z);
            maximumX = Math.max(maximumX, x);
            maximumY = Math.max(maximumY, y);
            maximumZ = Math.max(maximumZ, z);
            pointCount++;
        }
        particle.count = pointCount;
        particle.geometry.setDrawRange(0, pointCount);
        particle.positionAttribute.needsUpdate = true;
        const headOffset = index * 3;
        headPosition[headOffset] =
            coordinate(particle.state, axis0) - origin0;
        headPosition[headOffset + 1] =
            coordinate(particle.state, axis1) - origin1;
        headPosition[headOffset + 2] =
            coordinate(particle.state, axis2) - origin2;
    }
    bounds.expandRange(
        minimumX,
        minimumY,
        minimumZ,
        maximumX,
        maximumY,
        maximumZ,
    );
    return runaway;
}
