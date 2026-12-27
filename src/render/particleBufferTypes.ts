import type * as THREE from 'three';
import type { Vector3Tuple } from '../math';
import type { CustomPalette, PaletteSelection } from '../palettes';
import type { TrajectoryMode } from '../parameters';
import type { TrajectoryObjects } from '../trajectoryRendering';

export interface Particle extends TrajectoryObjects {
    geometry: THREE.BufferGeometry;
    position: Float32Array;
    graphPosition: Float64Array;
    time: Float64Array;
    positionAttribute: THREE.BufferAttribute;
    color: THREE.Color;
    graphColor: string;
    graphRgb: Uint8ClampedArray;
    start: Vector3Tuple;
    state: Vector3Tuple;
    count: number;
}

export interface HeadBuffers {
    position: Float32Array;
    attribute: THREE.BufferAttribute;
    geometry: THREE.BufferGeometry;
    color: Float32Array;
    colorAttribute: THREE.BufferAttribute;
}

export interface ParticleBufferOptions {
    count: number;
    tail: number;
    palette: PaletteSelection;
    singleColor: string;
    customPalette?: CustomPalette;
    trajectory: TrajectoryMode;
}
