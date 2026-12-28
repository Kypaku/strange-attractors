import * as THREE from 'three';
import type { TrajectoryMode } from '../parameters/schema';

const POINT_SIZE = 2.5;

export interface TrajectoryObjects {
    line: THREE.Line;
    points: THREE.Points;
}

export function createTrajectoryPointMaterial(
    pixelRatio: number,
): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
        uniforms: {
            pointSize: { value: POINT_SIZE * pixelRatio },
        },
        vertexShader: `
            attribute vec3 color;
            varying vec3 vColor;
            uniform float pointSize;

            void main() {
                vColor = color;
                gl_Position = projectionMatrix
                    * modelViewMatrix
                    * vec4(position, 1.0);
                gl_PointSize = pointSize;
            }
        `,
        fragmentShader: `
            varying vec3 vColor;

            void main() {
                float radius = distance(gl_PointCoord, vec2(0.5));
                float alpha = 1.0 - smoothstep(0.35, 0.5, radius);
                if (alpha == 0.0) {
                    discard;
                }
                gl_FragColor = vec4(vColor, alpha * 0.95);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
}

export function createTrajectoryObjects(
    geometry: THREE.BufferGeometry,
    lineMaterial: THREE.LineBasicMaterial,
    pointMaterial: THREE.ShaderMaterial,
    mode: TrajectoryMode,
): TrajectoryObjects {
    const line = new THREE.Line(geometry, lineMaterial);
    const points = new THREE.Points(geometry, pointMaterial);
    line.frustumCulled = false;
    points.frustumCulled = false;
    setTrajectoryVisibility({ line, points }, mode, true);
    return { line, points };
}

export function setTrajectoryVisibility(
    objects: TrajectoryObjects,
    mode: TrajectoryMode,
    active: boolean,
): void {
    objects.line.visible = active && mode === 'lines';
    objects.points.visible = active && mode === 'points';
}
