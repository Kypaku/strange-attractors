import * as THREE from 'three';
import type { CustomPalette, PaletteSelection } from '../../palettes/catalog';
import { paletteColor } from '../../palettes/catalog';
import type { RenderAxes, TrajectoryMode } from '../../parameters/schema';
import type {
    HeadBuffers,
    Particle,
} from '../../render/particleBufferTypes';
import {
    createTrajectoryObjects,
    setTrajectoryVisibility,
} from '../trajectory';
import { projectState } from './axes';

export interface ParticleStorageOptions {
    capacity: number;
    dimensions: number;
    index: number;
    count: number;
    palette: PaletteSelection;
    singleColor: string;
    customPalette?: CustomPalette;
    trajectory: TrajectoryMode;
    lineMaterial: THREE.LineBasicMaterial;
    pointMaterial: THREE.ShaderMaterial;
    source?: Particle;
}

export interface ParticleBufferSet {
    particles: Particle[];
    head: HeadBuffers;
}

export function buildParticleBuffers(
    capacity: number,
    create: (index: number) => Particle,
    createHead: (particles: readonly Particle[]) => HeadBuffers,
): ParticleBufferSet | null {
    const particles: Particle[] = [];
    let head: HeadBuffers | null = null;
    try {
        for (let index = 0; index < capacity; index++) {
            particles.push(create(index));
        }
        head = createHead(particles);
        return { particles, head };
    } catch {
        for (const particle of particles) {
            particle.geometry.dispose();
        }
        head?.geometry.dispose();
        return null;
    }
}

export function createParticle(options: ParticleStorageOptions): Particle {
    const position = new Float32Array(options.capacity * 3);
    const graphPosition = new Float64Array(
        options.capacity * options.dimensions,
    );
    const colorValues = new Float32Array(options.capacity * 3);
    const geometry = new THREE.BufferGeometry();
    const time = new Float64Array(options.capacity);
    const positionAttribute = new THREE.BufferAttribute(position, 3);
    positionAttribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', positionAttribute);
    geometry.setAttribute('color', new THREE.BufferAttribute(colorValues, 3));
    geometry.setDrawRange(0, 0);
    const trajectoryObjects = createTrajectoryObjects(
        geometry,
        options.lineMaterial,
        options.pointMaterial,
        options.trajectory,
    );
    const palette = paletteColor(
        options.palette,
        options.index,
        options.count,
        options.singleColor,
        options.customPalette,
    );
    const color = new THREE.Color().setRGB(
        palette.r,
        palette.g,
        palette.b,
        THREE.SRGBColorSpace,
    );
    const particle: Particle = {
        geometry,
        position,
        graphPosition,
        time,
        positionAttribute,
        color,
        graphColor: '',
        graphRgb: new Uint8ClampedArray(3),
        ...trajectoryObjects,
        start: options.source
            ? [...options.source.start]
            : Array(options.dimensions).fill(0),
        state: options.source
            ? [...options.source.state]
            : Array(options.dimensions).fill(0),
        count: options.source?.count ?? 0,
    };
    if (options.source) {
        position.set(options.source.position.subarray(
            0,
            particle.count * 3,
        ));
        graphPosition.set(options.source.graphPosition.subarray(
            0,
            particle.count * options.dimensions,
        ));
        time.set(options.source.time.subarray(0, particle.count));
        geometry.setDrawRange(0, particle.count);
    }
    setTrajectoryVisibility(
        particle,
        options.trajectory,
        options.index < options.count,
    );
    return particle;
}

export function createHeadBuffers(
    particles: readonly Particle[],
    axes: RenderAxes,
    origin: readonly number[],
): HeadBuffers {
    const position = new Float32Array(particles.length * 3);
    const color = new Float32Array(particles.length * 3);
    for (let index = 0; index < particles.length; index++) {
        const particle = particles[index];
        projectState(
            particle.state,
            axes,
            origin,
            position,
            index * 3,
        );
        color[index * 3] = particle.color.r;
        color[index * 3 + 1] = particle.color.g;
        color[index * 3 + 2] = particle.color.b;
    }
    const geometry = new THREE.BufferGeometry();
    const attribute = new THREE.BufferAttribute(position, 3);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', attribute);
    const colorAttribute = new THREE.BufferAttribute(color, 3);
    geometry.setAttribute('color', colorAttribute);
    return {
        position,
        attribute,
        geometry,
        color,
        colorAttribute,
    };
}
