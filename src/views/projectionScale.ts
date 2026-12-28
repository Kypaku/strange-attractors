import type { ParticleBuffers } from '../simulation/particles';
import { niceStep } from './scale';

export interface ProjectionScale {
    horizontalMinimum: number;
    horizontalMaximum: number;
    verticalMinimum: number;
    verticalMaximum: number;
    horizontalStep: number;
    verticalStep: number;
    initialized: boolean;
}

export function createProjectionScale(): ProjectionScale {
    return {
        horizontalMinimum: -1,
        horizontalMaximum: 1,
        verticalMinimum: -1,
        verticalMaximum: 1,
        horizontalStep: 0.5,
        verticalStep: 0.5,
        initialized: false,
    };
}

export function updateProjectionScale(
    scale: ProjectionScale,
    horizontalMinimum: number,
    horizontalMaximum: number,
    verticalMinimum: number,
    verticalMaximum: number,
): void {
    if (!scale.initialized) {
        initializeProjectionScale(
            scale,
            horizontalMinimum,
            horizontalMaximum,
            verticalMinimum,
            verticalMaximum,
        );
    } else if (
        horizontalMinimum < scale.horizontalMinimum
        || horizontalMaximum > scale.horizontalMaximum
        || verticalMinimum < scale.verticalMinimum
        || verticalMaximum > scale.verticalMaximum
    ) {
        expandProjectionScale(
            scale,
            horizontalMinimum,
            horizontalMaximum,
            verticalMinimum,
            verticalMaximum,
        );
    }
}

export function updateProjectionScaleFromParticles(
    scale: ProjectionScale,
    pair: readonly [number, number],
    particles: ParticleBuffers,
    origin: readonly number[],
): void {
    let horizontalMinimum = Infinity;
    let horizontalMaximum = -Infinity;
    let verticalMinimum = Infinity;
    let verticalMaximum = -Infinity;
    const dimensions = particles.getDimensions();
    for (let index = 0; index < particles.getActiveCount(); index++) {
        const position = particles.getPosition(index);
        const count = particles.getTailCount(index);
        for (let point = 0; point < count; point++) {
            const offset = point * dimensions;
            const x = position[offset + pair[0]] - (origin[pair[0]] ?? 0);
            const y = position[offset + pair[1]] - (origin[pair[1]] ?? 0);
            if (x < horizontalMinimum) horizontalMinimum = x;
            if (x > horizontalMaximum) horizontalMaximum = x;
            if (y < verticalMinimum) verticalMinimum = y;
            if (y > verticalMaximum) verticalMaximum = y;
        }
    }
    if (!Number.isFinite(horizontalMinimum)) return;
    updateProjectionScale(
        scale,
        horizontalMinimum,
        horizontalMaximum,
        verticalMinimum,
        verticalMaximum,
    );
}

function initializeProjectionScale(
    scale: ProjectionScale,
    horizontalMinimum: number,
    horizontalMaximum: number,
    verticalMinimum: number,
    verticalMaximum: number,
): void {
    const horizontalPadding = padding(horizontalMinimum, horizontalMaximum);
    const verticalPadding = padding(verticalMinimum, verticalMaximum);
    scale.horizontalStep = niceStep(
        horizontalMaximum - horizontalMinimum + horizontalPadding * 2,
        5,
    );
    scale.verticalStep = niceStep(
        verticalMaximum - verticalMinimum + verticalPadding * 2,
        5,
    );
    scale.horizontalMinimum = Math.floor(
        (horizontalMinimum - horizontalPadding) / scale.horizontalStep,
    ) * scale.horizontalStep;
    scale.horizontalMaximum = Math.ceil(
        (horizontalMaximum + horizontalPadding) / scale.horizontalStep,
    ) * scale.horizontalStep;
    scale.verticalMinimum = Math.floor(
        (verticalMinimum - verticalPadding) / scale.verticalStep,
    ) * scale.verticalStep;
    scale.verticalMaximum = Math.ceil(
        (verticalMaximum + verticalPadding) / scale.verticalStep,
    ) * scale.verticalStep;
    scale.initialized = true;
}

function expandProjectionScale(
    scale: ProjectionScale,
    horizontalMinimum: number,
    horizontalMaximum: number,
    verticalMinimum: number,
    verticalMaximum: number,
): void {
    const expandedHorizontalMinimum = Math.min(
        scale.horizontalMinimum,
        horizontalMinimum,
    );
    const expandedHorizontalMaximum = Math.max(
        scale.horizontalMaximum,
        horizontalMaximum,
    );
    const expandedVerticalMinimum = Math.min(
        scale.verticalMinimum,
        verticalMinimum,
    );
    const expandedVerticalMaximum = Math.max(
        scale.verticalMaximum,
        verticalMaximum,
    );
    scale.horizontalStep = niceStep(
        expandedHorizontalMaximum - expandedHorizontalMinimum,
        5,
    );
    scale.verticalStep = niceStep(
        expandedVerticalMaximum - expandedVerticalMinimum,
        5,
    );
    scale.horizontalMinimum = Math.floor(
        expandedHorizontalMinimum / scale.horizontalStep,
    ) * scale.horizontalStep - scale.horizontalStep;
    scale.horizontalMaximum = Math.ceil(
        expandedHorizontalMaximum / scale.horizontalStep,
    ) * scale.horizontalStep + scale.horizontalStep;
    scale.verticalMinimum = Math.floor(
        expandedVerticalMinimum / scale.verticalStep,
    ) * scale.verticalStep - scale.verticalStep;
    scale.verticalMaximum = Math.ceil(
        expandedVerticalMaximum / scale.verticalStep,
    ) * scale.verticalStep + scale.verticalStep;
}

function padding(minimum: number, maximum: number): number {
    return Math.max(
        1e-6,
        (maximum - minimum) * 0.12,
        Math.max(Math.abs(minimum), Math.abs(maximum)) * 1e-6,
    );
}
