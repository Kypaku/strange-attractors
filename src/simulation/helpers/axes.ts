import type { RenderAxes } from '../../parameters/schema';
import type { ParticleBounds } from '../../render/particleBounds';
import type { Particle } from '../../render/particleBufferTypes';

export type AxisName = [string, string, string];

export function cloneAxes(axes: RenderAxes): RenderAxes {
    return [axes[0], axes[1], axes[2]];
}

export function coordinateLabel(index: number): string {
    const names = ['x', 'y', 'z', 'w', 'v', 'u'];
    if (index < names.length) return names[index];
    const digits = '₀₁₂₃₄₅₆₇₈₉';
    const subscript = String(index + 1).split('').map(
        digit => digits[Number(digit)],
    ).join('');
    return `x${subscript}`;
}

export function axisNames(axes: RenderAxes): AxisName {
    return [
        coordinateLabel(axes[0]),
        coordinateLabel(axes[1]),
        coordinateLabel(axes[2]),
    ];
}

export function projectedCoordinate(
    state: ArrayLike<number>,
    axis: number,
): number {
    return axis < state.length ? state[axis] : 0;
}

export function projectState(
    state: ArrayLike<number>,
    axes: RenderAxes,
    origin: readonly number[] | undefined,
    output: Float32Array | Float64Array,
    offset: number,
): void {
    for (let index = 0; index < 3; index++) {
        output[offset + index] = projectedCoordinate(state, axes[index])
            - (origin ? projectedCoordinate(origin, axes[index]) : 0);
    }
}

export function createParticleStart(
    target: number[],
    base: readonly number[],
    index: number,
    dimensions: number,
): void {
    for (let coordinate = 0; coordinate < dimensions; coordinate++) {
        const scale = coordinate === 0
            ? 0.8
            : coordinate === 1
                ? 1
                : coordinate === 2
                    ? 0.6
                    : 0.5 + (coordinate % 3) * 0.1;
        target[coordinate] = (base[coordinate] ?? 0)
            + scale * index * 0.004;
    }
}

export function expandParticleBounds(
    bounds: ParticleBounds,
    particle: Particle,
    dimensions: number,
    origin: readonly number[],
    axes: RenderAxes,
): void {
    for (let point = 0; point < particle.count; point++) {
        const offset = point * dimensions;
        bounds.expand(
            particle.graphPosition.subarray(offset, offset + dimensions),
            origin,
            axes,
        );
    }
    bounds.expand(particle.state, origin, axes);
}

export function remapParticleAxes(
    particles: readonly Particle[],
    activeCount: number,
    dimensions: number,
    axes: RenderAxes,
    origin: readonly number[],
    headPosition: Float32Array,
    bounds: ParticleBounds,
): void {
    bounds.reset();
    for (let index = 0; index < particles.length; index++) {
        const particle = particles[index];
        for (let point = 0; point < particle.count; point++) {
            const offset = point * dimensions;
            projectState(
                particle.graphPosition.subarray(offset, offset + dimensions),
                axes,
                origin,
                particle.position,
                point * 3,
            );
        }
        particle.positionAttribute.needsUpdate = true;
        projectState(
            particle.state,
            axes,
            origin,
            headPosition,
            index * 3,
        );
        if (index < activeCount) {
            expandParticleBounds(
                bounds,
                particle,
                dimensions,
                origin,
                axes,
            );
        }
    }
}
