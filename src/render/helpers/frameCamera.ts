import * as THREE from 'three';
import type {
    StillCameraSnapshot,
    StillRenderSource,
} from '../stillTypes';
import type { DensityChunk } from './densityCanvas';

export interface FrameCamera {
    camera: THREE.PerspectiveCamera;
    target: THREE.Vector3;
}

export function createFrameCamera(
    source: StillRenderSource,
    width: number,
    height: number,
    fitForTurns: boolean,
): FrameCamera {
    const snapshot = source.camera;
    const camera = new THREE.PerspectiveCamera(
        snapshot.fov,
        width / height,
        snapshot.near,
        snapshot.far,
    );
    camera.up.fromArray(snapshot.up);
    camera.position.fromArray(snapshot.position);
    const targetAspect = width / height;
    const sourceAspect = source.windowWidth / source.windowHeight;
    if (
        targetAspect < sourceAspect
        && !fitForTurns
        && !snapshot.adjusted
    ) {
        const target = new THREE.Vector3().fromArray(snapshot.target);
        camera.position.sub(target).multiplyScalar(
            sourceAspect / targetAspect,
        ).add(target);
    }
    let target = new THREE.Vector3().fromArray(snapshot.target);
    if (fitForTurns && !snapshot.adjusted && snapshot.fittedRadius > 0) {
        target = new THREE.Vector3().fromArray(snapshot.fittedCenter);
        const direction = camera.position
            .clone()
            .sub(new THREE.Vector3().fromArray(snapshot.target))
            .normalize();
        frameSphere(camera, target, snapshot.fittedRadius, direction);
    }
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    return { camera, target };
}

export function fitFrameCameraToChunks(
    camera: THREE.PerspectiveCamera,
    currentTarget: THREE.Vector3,
    snapshot: StillCameraSnapshot,
    chunks: DensityChunk[],
): THREE.Vector3 | null {
    if (
        snapshot.adjusted
        || (chunks.length === 0 && snapshot.fittedPoints.length === 0)
    ) return null;
    const minimum = new THREE.Vector3(Infinity, Infinity, Infinity);
    const maximum = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    forEachPoint(chunks, snapshot.fittedPoints, (x, y, z) => {
        minimum.x = Math.min(minimum.x, x);
        minimum.y = Math.min(minimum.y, y);
        minimum.z = Math.min(minimum.z, z);
        maximum.x = Math.max(maximum.x, x);
        maximum.y = Math.max(maximum.y, y);
        maximum.z = Math.max(maximum.z, z);
    });
    const center = minimum.clone().add(maximum).multiplyScalar(0.5);
    const direction = camera.position.clone().sub(currentTarget).normalize();
    framePoints(camera, center, direction, chunks, snapshot.fittedPoints);
    return center;
}

function forEachPoint(
    chunks: DensityChunk[],
    fittedPoints: Float64Array,
    callback: (x: number, y: number, z: number) => void,
): void {
    for (const chunk of chunks) {
        for (let index = 0; index < chunk.length; index++) {
            const offset = index * 3;
            callback(
                chunk.points[offset],
                chunk.points[offset + 1],
                chunk.points[offset + 2],
            );
        }
    }
    for (let index = 0; index < fittedPoints.length; index += 3) {
        callback(
            fittedPoints[index],
            fittedPoints[index + 1],
            fittedPoints[index + 2],
        );
    }
}

function framePoints(
    camera: THREE.PerspectiveCamera,
    target: THREE.Vector3,
    direction: THREE.Vector3,
    chunks: DensityChunk[],
    fittedPoints: Float64Array,
): void {
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const axis = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction, right);
    let distance = 0;
    for (let angleIndex = 0; angleIndex < 48; angleIndex++) {
        const angle = angleIndex / 48 * Math.PI * 2;
        const backward = direction.clone().applyAxisAngle(axis, angle);
        const frameRight = right.clone().applyAxisAngle(axis, angle);
        const frameUp = up.clone().applyAxisAngle(axis, angle);
        forEachPoint(chunks, fittedPoints, (x, y, z) => {
            const point = new THREE.Vector3(x, y, z).sub(target);
            const depth = point.dot(backward);
            distance = Math.max(
                distance,
                depth + Math.abs(point.dot(frameRight))
                    / (tangent * camera.aspect * 0.97),
                depth + Math.abs(point.dot(frameUp)) / (tangent * 0.97),
            );
        });
    }
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.near = Math.max(distance * 0.001, 0.01);
    camera.far = Math.max(distance * 20, 100);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
}

function frameSphere(
    camera: THREE.PerspectiveCamera,
    target: THREE.Vector3,
    radius: number,
    direction: THREE.Vector3,
): void {
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const limitingTangent = Math.min(tangent, tangent * camera.aspect);
    const safeAngle = Math.atan(limitingTangent * 0.97);
    const distance = radius / Math.sin(safeAngle);
    camera.position.copy(target).addScaledVector(direction, distance);
    camera.near = Math.max(distance - radius, 0.01) * 0.05;
    camera.far = (distance + radius) * 10;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
}
