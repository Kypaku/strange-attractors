import * as THREE from 'three';
import type { RenderAxes } from '../parameters/schema';
import { projectedCoordinate } from '../simulation/helpers/axes';

export class ParticleBounds {
    readonly box = new THREE.Box3();

    reset(): void {
        this.box.makeEmpty();
    }

    expand(
        state: ArrayLike<number>,
        origin: readonly number[],
        axes: RenderAxes,
    ): void {
        const x = projectedCoordinate(state, axes[0])
            - projectedCoordinate(origin, axes[0]);
        const y = projectedCoordinate(state, axes[1])
            - projectedCoordinate(origin, axes[1]);
        const z = projectedCoordinate(state, axes[2])
            - projectedCoordinate(origin, axes[2]);
        this.box.min.x = Math.min(this.box.min.x, x);
        this.box.min.y = Math.min(this.box.min.y, y);
        this.box.min.z = Math.min(this.box.min.z, z);
        this.box.max.x = Math.max(this.box.max.x, x);
        this.box.max.y = Math.max(this.box.max.y, y);
        this.box.max.z = Math.max(this.box.max.z, z);
    }

    expandRange(
        minimumX: number,
        minimumY: number,
        minimumZ: number,
        maximumX: number,
        maximumY: number,
        maximumZ: number,
    ): void {
        this.box.min.x = Math.min(this.box.min.x, minimumX);
        this.box.min.y = Math.min(this.box.min.y, minimumY);
        this.box.min.z = Math.min(this.box.min.z, minimumZ);
        this.box.max.x = Math.max(this.box.max.x, maximumX);
        this.box.max.y = Math.max(this.box.max.y, maximumY);
        this.box.max.z = Math.max(this.box.max.z, maximumZ);
    }
}
