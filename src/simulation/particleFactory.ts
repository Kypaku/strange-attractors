import * as THREE from 'three';
import type { SimulationState } from '../render/state';
import { ParticleBuffers } from './particles';

export function createParticleBuffers(
    scene: THREE.Scene,
    headMaterial: THREE.PointsMaterial,
    lineMaterial: THREE.LineBasicMaterial,
    pointMaterial: THREE.ShaderMaterial,
    state: SimulationState,
): ParticleBuffers {
    return new ParticleBuffers(
        scene,
        headMaterial,
        lineMaterial,
        pointMaterial,
        {
            count: state.count,
            tail: state.tail,
            palette: state.palette,
            singleColor: state.singleColor,
            customPalette: state.customPalette,
            trajectory: state.trajectory,
            dimensions: state.dimensions,
            axes: state.axes,
        },
    );
}
