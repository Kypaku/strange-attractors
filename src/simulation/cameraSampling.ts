import * as THREE from 'three';
import type {
    AttractorDefinition,
    AttractorParameters,
} from '../attractors/definitions';
import {
    copyState,
    isStateRenderable,
    isStateValid,
    rk4,
} from '../attractors/integration';
import type { RenderAxes } from '../parameters/schema';
import { projectState } from './helpers/axes';

const GROWTH_THRESHOLD = 0.02;

export interface CameraFitSample {
    bounds: THREE.Box3;
    points: Float64Array;
}

export function cameraSampleCount(dt: number): number {
    return Math.min(8000, Math.max(500, Math.round(30 / dt)));
}

export function sampleCameraTrajectory(
    start: readonly number[],
    definition: AttractorDefinition,
    parameters: AttractorParameters,
    dt: number,
    axes: RenderAxes,
    maximum: number,
    adaptive: boolean,
): CameraFitSample {
    const initialCount = cameraSampleCount(dt);
    const limit = Math.max(initialCount, maximum);
    const state = Array.from(start);
    const origin = Array.from(start);
    const projected = new Float64Array(limit * 3);
    const bounds = new THREE.Box3(
        new THREE.Vector3(Infinity, Infinity, Infinity),
        new THREE.Vector3(-Infinity, -Infinity, -Infinity),
    );
    let acceptedCount = initialCount;
    let acceptedBounds = bounds.clone();
    let checkpoint = initialCount;
    let previousExtent = 0;
    let count = 0;

    for (; count < limit; count++) {
        rk4(state, definition.derivative, parameters, dt);
        if (
            !isStateValid(state)
            || !isStateRenderable(state, origin)
        ) {
            copyState(state, start);
        }
        const offset = count * 3;
        projectState(state, axes, origin, projected, offset);
        bounds.expandByPoint(new THREE.Vector3(
            projected[offset],
            projected[offset + 1],
            projected[offset + 2],
        ));
        if (count + 1 === checkpoint) {
            const extent = bounds.min.distanceTo(bounds.max);
            if (count + 1 === initialCount) {
                previousExtent = extent;
                acceptedBounds = bounds.clone();
            } else {
                const growth = previousExtent <= Number.EPSILON
                    ? extent > Number.EPSILON ? Infinity : 0
                    : (extent - previousExtent) / previousExtent;
                if (growth <= GROWTH_THRESHOLD) break;
                acceptedCount = count + 1;
                acceptedBounds = bounds.clone();
                previousExtent = extent;
            }
            if (!adaptive || checkpoint >= limit) break;
            checkpoint = Math.min(limit, checkpoint * 2);
        }
    }

    return {
        bounds: acceptedBounds,
        points: projected.slice(0, acceptedCount * 3),
    };
}
