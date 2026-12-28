import * as THREE from 'three';
import type { Vector3Tuple } from '../attractors/integration';

export class ParticleBounds {
    readonly box = new THREE.Box3();

    reset(): void {
        this.box.makeEmpty();
    }

    expand(
        state: Vector3Tuple,
        origin: Vector3Tuple,
    ): void {
        const x = state[0] - origin[0];
        const y = state[1] - origin[1];
        const z = state[2] - origin[2];
        this.box.min.x = Math.min(this.box.min.x, x);
        this.box.min.y = Math.min(this.box.min.y, y);
        this.box.min.z = Math.min(this.box.min.z, z);
        this.box.max.x = Math.max(this.box.max.x, x);
        this.box.max.y = Math.max(this.box.max.y, y);
        this.box.max.z = Math.max(this.box.max.z, z);
    }
}
