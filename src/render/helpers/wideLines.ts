import * as THREE from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { STILL_CHUNK_POINTS } from '../stillIntegration';

const SEGMENT_CAPACITY = STILL_CHUNK_POINTS - 1;

export class WideLines {
    readonly object: LineSegments2;
    private readonly geometry = new LineSegmentsGeometry();
    private readonly positions = new Float32Array(SEGMENT_CAPACITY * 6);
    private readonly colors = new Float32Array(SEGMENT_CAPACITY * 6);
    private readonly positionBuffer: THREE.InterleavedBuffer;
    private readonly colorBuffer: THREE.InterleavedBuffer;
    private readonly material: LineMaterial;

    constructor(width: number, height: number, direct = false) {
        this.geometry.setPositions(this.positions);
        this.geometry.setColors(this.colors);
        this.positionBuffer = (
            this.geometry.getAttribute('instanceStart') as
                THREE.InterleavedBufferAttribute
        ).data;
        this.colorBuffer = (
            this.geometry.getAttribute('instanceColorStart') as
                THREE.InterleavedBufferAttribute
        ).data;
        this.material = new LineMaterial({
            color: 0xffffff,
            linewidth: 2.25 * height / 1080,
            vertexColors: true,
            opacity: direct ? 0.95 : 0.04,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
            blendEquation: THREE.AddEquation,
        });
        this.material.resolution.set(width, height);
        this.material.fragmentShader = this.material.fragmentShader
            .replace('float alpha = opacity;', [
                'float alpha = opacity;',
                'float capWeight = abs(vUv.y) > 1.0 ? 0.5 : 1.0;',
            ].join('\n'))
            .replace(
                'gl_FragColor = vec4( diffuseColor.rgb, alpha );',
                'gl_FragColor = vec4('
                    + 'diffuseColor.rgb * capWeight, alpha * capWeight);',
            )
            .replace('#include <colorspace_fragment>', '')
            .replace('#include <tonemapping_fragment>', '');
        this.object = new LineSegments2(this.geometry, this.material);
        this.object.frustumCulled = false;
    }

    update(points: Float32Array, colors: Float32Array, length: number): void {
        const segments = Math.max(0, length - 1);
        for (let index = 0; index < segments; index++) {
            const pointOffset = index * 3;
            const outputOffset = index * 6;
            this.positions.set(
                points.subarray(pointOffset, pointOffset + 3),
                outputOffset,
            );
            this.positions.set(
                points.subarray(pointOffset + 3, pointOffset + 6),
                outputOffset + 3,
            );
            this.colors.set(
                colors.subarray(pointOffset, pointOffset + 3),
                outputOffset,
            );
            this.colors.set(
                colors.subarray(pointOffset + 3, pointOffset + 6),
                outputOffset + 3,
            );
        }
        this.geometry.instanceCount = segments;
        this.positionBuffer.needsUpdate = true;
        this.colorBuffer.needsUpdate = true;
    }

    dispose(): void {
        this.geometry.dispose();
        this.material.dispose();
    }
}
