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

export interface TemporalFitSample {
    chunks: DensityChunk[];
    turns: number[];
}

const TEMPORAL_FIT_SHARE = 0.95;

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

export function fitStillCameraToChunks(
    camera: THREE.PerspectiveCamera,
    currentTarget: THREE.Vector3,
    snapshot: StillCameraSnapshot,
    chunks: DensityChunk[],
): boolean {
    if (
        snapshot.adjusted
        || !chunks.some(chunk => chunk.length > 0)
    ) return false;
    const direction = camera.position.clone().sub(currentTarget).normalize();
    const currentDistance = camera.position.distanceTo(currentTarget);
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const right = new THREE.Vector3(0, 1, 0)
        .cross(direction)
        .normalize();
    const up = new THREE.Vector3().crossVectors(direction, right);
    let requiredDistance = currentDistance;
    let maximumProjection = 0;
    forEachPoint(chunks, new Float64Array(), (x, y, z) => {
        const point = new THREE.Vector3(x, y, z).sub(currentTarget);
        const depth = point.dot(direction);
        const visibleDepth = currentDistance - depth;
        maximumProjection = Math.max(
            maximumProjection,
            visibleDepth <= 0
                ? Infinity
                : Math.abs(point.dot(right))
                    / (visibleDepth * tangent * camera.aspect),
            visibleDepth <= 0
                ? Infinity
                : Math.abs(point.dot(up)) / (visibleDepth * tangent),
        );
        requiredDistance = Math.max(
            requiredDistance,
            depth + Math.abs(point.dot(right))
                / (tangent * camera.aspect * 0.97),
            depth + Math.abs(point.dot(up)) / (tangent * 0.97),
        );
    });
    if (maximumProjection <= 1) return false;
    setFrameDistance(
        camera,
        currentTarget,
        direction,
        requiredDistance,
    );
    return true;
}

export function fitFrameCameraToTemporalSamples(
    camera: THREE.PerspectiveCamera,
    currentTarget: THREE.Vector3,
    snapshot: StillCameraSnapshot,
    samples: TemporalFitSample[],
): THREE.Vector3 | null {
    if (
        snapshot.adjusted
        || !samples.some(sample => sample.chunks.some(
            chunk => chunk.length > 0,
        ))
    ) return null;
    const minimum = new THREE.Vector3(Infinity, Infinity, Infinity);
    const maximum = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const sample of samples) {
        forEachPoint(sample.chunks, new Float64Array(), (x, y, z) => {
            minimum.x = Math.min(minimum.x, x);
            minimum.y = Math.min(minimum.y, y);
            minimum.z = Math.min(minimum.z, z);
            maximum.x = Math.max(maximum.x, x);
            maximum.y = Math.max(maximum.y, y);
            maximum.z = Math.max(maximum.z, z);
        });
    }
    const center = minimum.clone().add(maximum).multiplyScalar(0.5);
    const direction = camera.position.clone().sub(currentTarget).normalize();
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const axis = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction, right);
    let distance = 0;
    for (const sample of samples) {
        for (const turns of sample.turns) {
            const angle = turns * Math.PI * 2;
            const backward = direction.clone().applyAxisAngle(axis, angle);
            const frameRight = right.clone().applyAxisAngle(axis, angle);
            const frameUp = up.clone().applyAxisAngle(axis, angle);
            forEachPoint(sample.chunks, new Float64Array(), (x, y, z) => {
                const point = new THREE.Vector3(x, y, z).sub(center);
                const depth = point.dot(backward);
                distance = Math.max(
                    distance,
                    depth + Math.abs(point.dot(frameRight))
                        / (tangent * camera.aspect * TEMPORAL_FIT_SHARE),
                    depth + Math.abs(point.dot(frameUp))
                        / (tangent * TEMPORAL_FIT_SHARE),
                );
            });
        }
    }
    setFrameDistance(camera, center, direction, distance);
    return center;
}

export function sampleTemporalFitChunks(
    camera: THREE.PerspectiveCamera,
    currentTarget: THREE.Vector3,
    chunks: DensityChunk[],
    turns: number[],
    share = TEMPORAL_FIT_SHARE,
): DensityChunk {
    const direction = camera.position.clone().sub(currentTarget).normalize();
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const axis = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction, right);
    const selections = new Map<string, number[]>();
    for (const turn of turns) {
        const angle = turn * Math.PI * 2;
        const backward = direction.clone().applyAxisAngle(axis, angle);
        const frameRight = right.clone().applyAxisAngle(axis, angle);
        const frameUp = up.clone().applyAxisAngle(axis, angle);
        const coefficients = [
            backward.clone().addScaledVector(
                frameRight,
                1 / (tangent * camera.aspect * share),
            ),
            backward.clone().addScaledVector(
                frameRight,
                -1 / (tangent * camera.aspect * share),
            ),
            backward.clone().addScaledVector(
                frameUp,
                1 / (tangent * share),
            ),
            backward.clone().addScaledVector(
                frameUp,
                -1 / (tangent * share),
            ),
        ];
        const extremeValues = coefficients.map(() => -Infinity);
        const extremePoints = coefficients.map(() => [] as number[]);
        forEachPoint(chunks, new Float64Array(), (x, y, z) => {
            const point = [x, y, z];
            coefficients.forEach((coefficient, index) => {
                const value = x * coefficient.x
                    + y * coefficient.y
                    + z * coefficient.z;
                if (value > extremeValues[index]) {
                    extremeValues[index] = value;
                    extremePoints[index] = point;
                }
            });
        });
        for (const point of extremePoints) {
            selections.set(point.join(','), point);
        }
    }
    const axisPoints = axisExtremePoints(chunks);
    for (const point of axisPoints) {
        selections.set(point.join(','), point);
    }
    const points = Array.from(selections.values()).flat();
    return {
        points: new Float32Array(points),
        colors: new Float32Array(points.length),
        length: points.length / 3,
    };
}

function axisExtremePoints(chunks: DensityChunk[]): number[][] {
    const extremes: Array<{ value: number; point: number[] }> = [];
    let first: number[] | undefined;
    forEachPoint(chunks, new Float64Array(), (x, y, z) => {
        const point = [x, y, z];
        if (!first) {
            first = point;
            for (let axis = 0; axis < 3; axis++) {
                extremes.push(
                    { value: point[axis], point },
                    { value: -point[axis], point },
                );
            }
        }
        point.forEach((coordinate, axis) => {
            if (coordinate > extremes[axis * 2].value) {
                extremes[axis * 2] = { value: coordinate, point };
            }
            if (-coordinate > extremes[axis * 2 + 1].value) {
                extremes[axis * 2 + 1] = { value: -coordinate, point };
            }
        });
    });
    return extremes.map(extreme => extreme.point);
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
    setFrameDistance(camera, target, direction, distance);
}

function setFrameDistance(
    camera: THREE.PerspectiveCamera,
    target: THREE.Vector3,
    direction: THREE.Vector3,
    distance: number,
): void {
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
