import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { AttractorDefinition, AttractorParameters } from '../attractors/definitions';
import { copyState, isStateRenderable, isStateValid, rk4 } from '../attractors/integration';
import type { RenderAxes } from '../parameters/schema';
import { projectState } from './helpers/axes';
import {
    cameraSampleCount,
    sampleCameraTrajectory,
} from './cameraSampling';
import { relativeCameraResize, type FittedCameraFrame } from './helpers/cameraResize';

const CONTROLS_DAMPING_FACTOR = 0.08;
const CONTROLS_REFERENCE_FPS = 60;
const MAX_CAMERA_FIT_STEPS = 200000;
const EXTENDED_FIT_DELAY_MS = 80;
const DEFAULT_CAMERA_DIRECTION = [0.6, 0.35, 1] as const;

function initialCameraDirection(
    dimensions: number,
    definition: AttractorDefinition,
): THREE.Vector3 {
    const direction = dimensions === 2
        ? [0, 0, 1] as const
        : definition.cameraDirection ?? DEFAULT_CAMERA_DIRECTION;
    return new THREE.Vector3(...direction).normalize();
}

export class SimulationCamera {
    readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 5000);
    private readonly controls: OrbitControls;
    private autoRotate = false;
    private controlsActive = false;
    private adjusted = false;
    private readonly fittedCenter = new THREE.Vector3();
    private fittedRadius = 0;
    private fittedPoints = new Float64Array();
    private readonly fittedTarget = new THREE.Vector3();
    private fittedDistance = 0;
    private extendedFitTimer = 0;

    get target(): THREE.Vector3 {
        return this.controls.target;
    }

    get fitCenter(): THREE.Vector3 {
        return this.fittedCenter;
    }

    get fitRadius(): number {
        return this.fittedRadius;
    }

    get fitPoints(): Float64Array {
        return this.fittedPoints;
    }

    get wasAdjusted(): boolean {
        return this.adjusted;
    }

    constructor(canvas: HTMLCanvasElement) {
        this.controls = new OrbitControls(this.camera, canvas);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = CONTROLS_DAMPING_FACTOR;
        this.controls.autoRotateSpeed = 1.5;
        this.controls.addEventListener('start', this.onControlsStart);
        this.controls.addEventListener('end', this.onControlsEnd);
        this.controls.autoRotate = false;
    }

    setAutoRotate(value: boolean): void {
        this.autoRotate = value;
    }

    resize(width: number, height: number, refit: boolean): void {
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        if (!refit || this.fittedPoints.length === 0 || this.fittedDistance <= 0) {
            return;
        }
        const position = this.camera.position.toArray();
        const target = this.controls.target.toArray();
        const adjusted = this.adjusted;
        const previousFit = {
            target: this.fittedTarget.toArray(),
            distance: this.fittedDistance,
        } as FittedCameraFrame;
        const direction = this.camera.position.clone()
            .sub(this.controls.target)
            .normalize();
        if (
            !Number.isFinite(direction.x)
            || !Number.isFinite(direction.y)
            || !Number.isFinite(direction.z)
        ) {
            return;
        }
        const bounds = new THREE.Box3();
        for (let index = 0; index < this.fittedPoints.length; index += 3) {
            bounds.expandByPoint(new THREE.Vector3(
                this.fittedPoints[index],
                this.fittedPoints[index + 1],
                this.fittedPoints[index + 2],
            ));
        }
        this.applyFit(this.fittedPoints, bounds, direction);
        const resized = relativeCameraResize(
            { position, target },
            previousFit as FittedCameraFrame,
            {
                target: this.fittedTarget.toArray(),
                distance: this.fittedDistance,
            },
        );
        this.controls.target.fromArray(resized.target);
        this.camera.position.fromArray(resized.position);
        this.camera.lookAt(this.controls.target);
        this.controls.update();
        this.adjusted = adjusted;
    }

    measure(
        start: readonly number[],
        definition: AttractorDefinition,
        parameters: AttractorParameters,
        dt: number,
        axes: RenderAxes,
    ): THREE.Box3 {
        const sample = Array.from(start);
        const origin = Array.from(start);
        const projected = new Float32Array(3);
        const sampleCount = cameraSampleCount(dt);
        const bounds = new THREE.Box3();
        bounds.min.set(Infinity, Infinity, Infinity);
        bounds.max.set(-Infinity, -Infinity, -Infinity);
        for (let index = 0; index < sampleCount; index++) {
            rk4(sample, definition.derivative, parameters, dt);
            if (!isStateValid(sample) || !isStateRenderable(sample, origin)) {
                copyState(sample, start);
            }
            projectState(sample, axes, origin, projected, 0);
            bounds.min.x = Math.min(bounds.min.x, projected[0]);
            bounds.min.y = Math.min(bounds.min.y, projected[1]);
            bounds.min.z = Math.min(bounds.min.z, projected[2]);
            bounds.max.x = Math.max(bounds.max.x, projected[0]);
            bounds.max.y = Math.max(bounds.max.y, projected[1]);
            bounds.max.z = Math.max(bounds.max.z, projected[2]);
        }
        return bounds;
    }

    // Автоподбор центра и масштаба: пробная траектория -> проекция -> камера
    fit(
        start: readonly number[],
        definition: AttractorDefinition,
        parameters: AttractorParameters,
        dt: number,
        axes: RenderAxes,
        extraBounds?: THREE.Box3,
    ): THREE.Box3 {
        window.clearTimeout(this.extendedFitTimer);
        this.clearControlMomentum();
        const initial = sampleCameraTrajectory(
            start,
            definition,
            parameters,
            dt,
            axes,
            cameraSampleCount(dt),
            false,
        );
        const result = this.applyFit(
            initial.points,
            initial.bounds,
            initialCameraDirection(start.length, definition),
            extraBounds,
        );
        const initialCount = initial.points.length / 3;
        if (initialCount < MAX_CAMERA_FIT_STEPS) {
            const pendingStart = Array.from(start);
            const pendingParameters = { ...parameters };
            const pendingAxes = [...axes] as RenderAxes;
            const pendingBounds = extraBounds?.clone();
            this.extendedFitTimer = window.setTimeout(() => {
                if (this.adjusted) return;
                const extended = sampleCameraTrajectory(
                    pendingStart,
                    definition,
                    pendingParameters,
                    dt,
                    pendingAxes,
                    MAX_CAMERA_FIT_STEPS,
                    true,
                );
                if (extended.points.length > initial.points.length) {
                    this.applyFit(
                        extended.points,
                        extended.bounds,
                        initialCameraDirection(pendingStart.length, definition),
                        pendingBounds,
                    );
                }
            }, EXTENDED_FIT_DELAY_MS);
        }
        return result;
    }

    fitSettled(
        start: readonly number[],
        definition: AttractorDefinition,
        parameters: AttractorParameters,
        dt: number,
        axes: RenderAxes,
        extraBounds?: THREE.Box3,
    ): THREE.Box3 {
        window.clearTimeout(this.extendedFitTimer);
        const bounds = this.measure(start, definition, parameters, dt, axes);
        const pendingStart = Array.from(start);
        const pendingParameters = { ...parameters };
        const pendingAxes = [...axes] as RenderAxes;
        const pendingBounds = extraBounds?.clone();
        this.extendedFitTimer = window.setTimeout(() => {
            if (this.adjusted) return;
            const extended = sampleCameraTrajectory(
                pendingStart,
                definition,
                pendingParameters,
                dt,
                pendingAxes,
                MAX_CAMERA_FIT_STEPS,
                true,
            );
            this.applyFit(
                extended.points,
                extended.bounds,
                initialCameraDirection(pendingStart.length, definition),
                pendingBounds,
            );
        }, EXTENDED_FIT_DELAY_MS);
        return bounds;
    }

    private applyFit(
        samplePoints: Float64Array,
        trajectoryBounds: THREE.Box3,
        direction: THREE.Vector3,
        extraBounds?: THREE.Box3,
    ): THREE.Box3 {
        this.clearControlMomentum();
        const points = new Float64Array((samplePoints.length / 3 + 8) * 3);
        points.set(samplePoints);
        let pointCount = samplePoints.length / 3;
        const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
        const up = new THREE.Vector3().crossVectors(direction, right);
        if (extraBounds) {
            for (let index = 0; index < 8; index++) {
                const offset = pointCount * 3;
                points[offset] = index & 1 ? extraBounds.max.x : extraBounds.min.x;
                points[offset + 1] = index & 2
                    ? extraBounds.max.y
                    : extraBounds.min.y;
                points[offset + 2] = index & 4
                    ? extraBounds.max.z
                    : extraBounds.min.z;
                pointCount++;
            }
        }

        if (!extraBounds && pointCount > 0) {
            this.fittedPoints = samplePoints.slice();
            this.fittedCenter.copy(trajectoryBounds.getCenter(new THREE.Vector3()));
            this.fittedRadius = 0;
            for (let index = 0; index < pointCount; index++) {
                const offset = index * 3;
                const dx = points[offset] - this.fittedCenter.x;
                const dy = points[offset + 1] - this.fittedCenter.y;
                const dz = points[offset + 2] - this.fittedCenter.z;
                this.fittedRadius = Math.max(
                    this.fittedRadius,
                    Math.hypot(dx, dy, dz),
                );
            }
        }

        let minRight = Infinity;
        let minUp = Infinity;
        let minDepth = Infinity;
        let maxRight = -Infinity;
        let maxUp = -Infinity;
        let maxDepth = -Infinity;
        for (let index = 0; index < pointCount; index++) {
            const offset = index * 3;
            const x = points[offset];
            const y = points[offset + 1];
            const z = points[offset + 2];
            const pointRight = x * right.x + y * right.y + z * right.z;
            const pointUp = x * up.x + y * up.y + z * up.z;
            const pointDepth = x * direction.x + y * direction.y + z * direction.z;
            minRight = Math.min(minRight, pointRight);
            minUp = Math.min(minUp, pointUp);
            minDepth = Math.min(minDepth, pointDepth);
            maxRight = Math.max(maxRight, pointRight);
            maxUp = Math.max(maxUp, pointUp);
            maxDepth = Math.max(maxDepth, pointDepth);
            points[offset] = pointRight;
            points[offset + 1] = pointUp;
            points[offset + 2] = pointDepth;
        }

        const centerDepth = 0.5 * (minDepth + maxDepth);
        const tangent = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
        const aspect = Math.max(this.camera.aspect, Number.EPSILON);
        const targetFill = 2 * 0.85;
        const extent = Math.max(
            maxRight - minRight,
            maxUp - minUp,
            maxDepth - minDepth,
        );

        if (
            pointCount === 0 ||
            !Number.isFinite(extent) ||
            extent <= 1e-6
        ) {
            this.controls.target.set(0, 0, 0);
            this.camera.position.set(
                direction.x,
                direction.y,
                direction.z,
            );
            this.camera.near = 0.01;
            this.camera.far = 100;
            this.camera.updateProjectionMatrix();
            this.controls.update();
            this.rememberFit();
            return trajectoryBounds;
        }

        const fitProjection = (distance: number): [number, number, number] => {
            let centerRight = 0;
            let centerUp = 0;
            let low = minRight;
            let high = maxRight;
            for (let iteration = 0; iteration < 24; iteration++) {
                centerRight = 0.5 * (low + high);
                let minProjected = Infinity;
                let maxProjected = -Infinity;
                for (let index = 0; index < pointCount; index++) {
                    const offset = index * 3;
                    const depth = distance + centerDepth - points[offset + 2];
                    const projected =
                        (points[offset] - centerRight) / (depth * tangent * aspect);
                    minProjected = Math.min(minProjected, projected);
                    maxProjected = Math.max(maxProjected, projected);
                }
                if (minProjected + maxProjected > 0) {
                    low = centerRight;
                } else {
                    high = centerRight;
                }
            }

            low = minUp;
            high = maxUp;
            for (let iteration = 0; iteration < 24; iteration++) {
                centerUp = 0.5 * (low + high);
                let minProjected = Infinity;
                let maxProjected = -Infinity;
                for (let index = 0; index < pointCount; index++) {
                    const offset = index * 3;
                    const depth = distance + centerDepth - points[offset + 2];
                    const projected =
                        (points[offset + 1] - centerUp) / (depth * tangent);
                    minProjected = Math.min(minProjected, projected);
                    maxProjected = Math.max(maxProjected, projected);
                }
                if (minProjected + maxProjected > 0) {
                    low = centerUp;
                } else {
                    high = centerUp;
                }
            }

            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            for (let index = 0; index < pointCount; index++) {
                const offset = index * 3;
                const depth = distance + centerDepth - points[offset + 2];
                const x = (points[offset] - centerRight) / (depth * tangent * aspect);
                const y = (points[offset + 1] - centerUp) / (depth * tangent);
                minX = Math.min(minX, x);
                minY = Math.min(minY, y);
                maxX = Math.max(maxX, x);
                maxY = Math.max(maxY, y);
            }
            return [Math.max(maxX - minX, maxY - minY), centerRight, centerUp];
        };

        const depthExtent = maxDepth - minDepth;
        let lowDistance = maxDepth - centerDepth
            + Math.max(depthExtent, extent, 1) * 1e-6;
        let highDistance = Math.max(lowDistance * 2, 1);
        while (fitProjection(highDistance)[0] > targetFill) {
            highDistance *= 2;
        }
        for (let iteration = 0; iteration < 36; iteration++) {
            const distance = 0.5 * (lowDistance + highDistance);
            if (fitProjection(distance)[0] > targetFill) {
                lowDistance = distance;
            } else {
                highDistance = distance;
            }
        }

        const [, centerRight, centerUp] = fitProjection(highDistance);
        const closestDistance = highDistance + centerDepth - maxDepth;
        const farthestDistance = highDistance + centerDepth - minDepth;
        const target = new THREE.Vector3()
            .copy(right)
            .multiplyScalar(centerRight)
            .addScaledVector(up, centerUp)
            .addScaledVector(direction, centerDepth);

        this.controls.target.copy(target);
        this.camera.position.set(
            target.x + direction.x * highDistance,
            target.y + direction.y * highDistance,
            target.z + direction.z * highDistance,
        );
        this.camera.near = Math.min(
            closestDistance * 0.5,
            Math.max(closestDistance * 0.01, Number.EPSILON),
        );
        this.camera.far = Math.max(farthestDistance * 100, 1);
        this.camera.updateProjectionMatrix();
        this.controls.update();
        this.adjusted = false;
        this.rememberFit();
        return trajectoryBounds;
    }

    update(elapsed: number): void {
        this.controls.dampingFactor = 1 - (
            1 - CONTROLS_DAMPING_FACTOR
        ) ** (elapsed * CONTROLS_REFERENCE_FPS);
        if (this.autoRotate && !this.controlsActive) {
            const angle = (
                2 * Math.PI
                / 60
                * this.controls.autoRotateSpeed
                * elapsed
            );
            const sine = Math.sin(-angle);
            const cosine = Math.cos(angle);
            const offsetX = this.camera.position.x - this.controls.target.x;
            const offsetZ = this.camera.position.z - this.controls.target.z;
            this.camera.position.x =
                this.controls.target.x + offsetX * cosine + offsetZ * sine;
            this.camera.position.z =
                this.controls.target.z - offsetX * sine + offsetZ * cosine;
        }
        this.controls.update(elapsed);
    }

    dispose(): void {
        window.clearTimeout(this.extendedFitTimer);
        this.controls.removeEventListener('start', this.onControlsStart);
        this.controls.removeEventListener('end', this.onControlsEnd);
        this.controls.dispose();
    }

    private clearControlMomentum(): void {
        const damping = this.controls.enableDamping;
        const autoRotate = this.autoRotate;
        this.controls.enableDamping = false;
        this.autoRotate = false;
        this.controls.update();
        this.controls.enableDamping = damping;
        this.autoRotate = autoRotate;
    }

    private rememberFit(): void {
        this.fittedTarget.copy(this.controls.target);
        this.fittedDistance = this.camera.position.distanceTo(
            this.controls.target,
        );
    }

    private readonly onControlsStart = (): void => {
        this.controlsActive = true;
        this.adjusted = true;
    };

    private readonly onControlsEnd = (): void => {
        this.controlsActive = false;
    };
}
