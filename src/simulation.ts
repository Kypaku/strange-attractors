import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ATTRACTORS } from './attractors';
import type {
    AttractorDefinition,
    AttractorKey,
    AttractorParameters,
} from './attractors';
import { copyState, isStateValid, rk4 } from './math';
import type { Vector3Tuple } from './math';
import { paletteColor } from './palettes';
import type { PaletteKey } from './palettes';
import { DEFAULT_PARTICLE_COUNT, DEFAULT_TAIL } from './parameters';
import type { TrajectoryMode } from './parameters';
import {
    createTrajectoryObjects,
    createTrajectoryPointMaterial,
    setTrajectoryVisibility,
} from './trajectoryRendering';
import type { TrajectoryObjects } from './trajectoryRendering';

const INITIAL_PARTICLE_CAPACITY = 20;
const INITIAL_TAIL_CAPACITY = 4000;
const STEPS_PER_SECOND = 180;
const MAX_FRAME_ELAPSED = 0.25;
const FRAME_TIME_TOLERANCE = 0.0005;
const CONTROLS_DAMPING_FACTOR = 0.08;
const CONTROLS_REFERENCE_FPS = 60;
const SEPARATION = 0.004;

interface Particle extends TrajectoryObjects {
    geometry: THREE.BufferGeometry;
    position: Float32Array;
    positionAttribute: THREE.BufferAttribute;
    color: THREE.Color;
    start: Vector3Tuple;
    state: Vector3Tuple;
    count: number;
}

interface SimulationState {
    key: AttractorKey;
    parameters: AttractorParameters;
    dt: number;
    count: number;
    tail: number;
    paused: boolean;
    palette: PaletteKey;
    singleColor: string;
    trajectory: TrajectoryMode;
}

interface HeadBuffers {
    position: Float32Array;
    attribute: THREE.BufferAttribute;
    geometry: THREE.BufferGeometry;
    color: Float32Array;
    colorAttribute: THREE.BufferAttribute;
}

export interface SimulationOptions {
    attractor: AttractorKey;
    parameters: AttractorParameters;
    dt: number;
    count: number;
    tail: number;
    paused: boolean;
    autoRotate: boolean;
    palette: PaletteKey;
    singleColor: string;
    trajectory: TrajectoryMode;
    frameRateLimit: number;
    onFps: (fps: string) => void;
}

export class AttractorSimulation {
    private readonly host: HTMLElement;
    private readonly panel = document.getElementById('panel');
    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly camera: THREE.PerspectiveCamera;
    private readonly controls: OrbitControls;
    private readonly lineMaterial: THREE.LineBasicMaterial;
    private readonly trajectoryPointMaterial: THREE.ShaderMaterial;
    private readonly headMaterial: THREE.PointsMaterial;
    private readonly particles: Particle[] = [];
    private readonly headPoints: THREE.Points;
    private headPosition: Float32Array;
    private headPositionAttribute: THREE.BufferAttribute;
    private headGeometry: THREE.BufferGeometry;
    private headColor: Float32Array;
    private headColorAttribute: THREE.BufferAttribute;
    private readonly resizeObserver: ResizeObserver;
    private readonly state: SimulationState;
    private readonly onFps: (fps: string) => void;
    private frameId = 0;
    private fpsAccumulator = 0;
    private fpsCount = 0;
    private previousFrameTime = -1;
    private frameAccumulator = 0;
    private simulationElapsed = 0;
    private controlElapsed = 0;
    private stepAccumulator = 0;
    private frameInterval: number;
    private hasRendered = false;
    private autoRotate = false;
    private controlsActive = false;
    private disposed = false;
    private resizePending = true;
    private viewportLeft = -1;
    private viewportWidth = -1;
    private viewportHeight = -1;
    private particleCapacity = INITIAL_PARTICLE_CAPACITY;
    private tailCapacity = INITIAL_TAIL_CAPACITY;
    private tailGradient: Float32Array;

    constructor(host: HTMLElement, options: SimulationOptions) {
        this.host = host;
        this.onFps = options.onFps;
        this.particleCapacity = Math.max(
            INITIAL_PARTICLE_CAPACITY,
            options.count,
        );
        this.tailCapacity = Math.max(
            INITIAL_TAIL_CAPACITY,
            options.tail,
        );
        this.frameInterval = 1 / options.frameRateLimit;
        this.autoRotate = options.autoRotate;
        this.state = {
            key: options.attractor,
            parameters: { ...options.parameters },
            dt: options.dt,
            count: options.count,
            tail: options.tail,
            paused: options.paused,
            palette: options.palette,
            singleColor: options.singleColor,
            trajectory: options.trajectory,
        };
        this.tailGradient = new Float32Array(this.tailCapacity);
        this.updateTailGradient();

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setClearColor(0x05070a, 1);
        this.renderer.domElement.style.position = 'fixed';
        this.renderer.domElement.style.top = '0';
        this.host.appendChild(this.renderer.domElement);

        this.camera = new THREE.PerspectiveCamera(
            50,
            1,
            0.1,
            5000,
        );
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = CONTROLS_DAMPING_FACTOR;
        this.controls.autoRotateSpeed = 1.5;
        this.controls.addEventListener('start', this.onControlsStart);
        this.controls.addEventListener('end', this.onControlsEnd);
        this.controls.autoRotate = false;

        // Линии-хвосты: геометрия выделяется один раз, дальше только drawRange и запись в буфер
        this.lineMaterial = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.trajectoryPointMaterial = createTrajectoryPointMaterial(
            this.renderer.getPixelRatio(),
        );
        let head: HeadBuffers;
        try {
            head = this.createInitialBuffers();
        } catch {
            this.clearParticleBuffers();
            this.particleCapacity = INITIAL_PARTICLE_CAPACITY;
            this.tailCapacity = INITIAL_TAIL_CAPACITY;
            this.state.count = DEFAULT_PARTICLE_COUNT;
            this.state.tail = DEFAULT_TAIL;
            this.updateTailGradient();
            head = this.createInitialBuffers();
        }

        // Головки частиц
        this.headPosition = head.position;
        this.headPositionAttribute = head.attribute;
        this.headGeometry = head.geometry;
        this.headColor = head.color;
        this.headColorAttribute = head.colorAttribute;
        this.headGeometry.setDrawRange(0, this.state.count);

        this.headMaterial = new THREE.PointsMaterial({
            vertexColors: true,
            size: 6,
            sizeAttenuation: false,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.headPoints = new THREE.Points(this.headGeometry, this.headMaterial);
        this.headPoints.frustumCulled = false;
        this.scene.add(this.headPoints);

        this.resizeObserver = new ResizeObserver(this.requestResize);
        if (this.panel) {
            this.resizeObserver.observe(this.panel);
        }
        window.addEventListener('resize', this.requestResize);
        this.resizeCanvas();
        this.updateColors();
        this.rebuild(true);
        this.frameId = window.requestAnimationFrame(this.animate);
    }

    setAttractor(key: AttractorKey, parameters: AttractorParameters): void {
        this.state.key = key;
        this.state.parameters = { ...parameters };
        this.rebuild(true);
    }

    setParameter(key: string, value: number): void {
        this.state.parameters[key] = value;
        this.rebuild(false);
    }

    setDt(value: number): void {
        this.state.dt = value;
    }

    setPalette(palette: PaletteKey, singleColor: string): void {
        this.state.palette = palette;
        this.state.singleColor = singleColor;
        this.updateColors();
    }

    setTrajectory(value: TrajectoryMode): void {
        this.state.trajectory = value;
        for (let index = 0; index < this.particles.length; index++) {
            setTrajectoryVisibility(
                this.particles[index],
                value,
                index < this.state.count,
            );
        }
    }

    setParticleCount(value: number): boolean {
        const previous = this.state.count;
        const needsColors = value > this.particleCapacity;
        if (!this.growBuffers(value, this.state.tail)) {
            return false;
        }
        this.state.count = value;
        for (let index = 0; index < this.particles.length; index++) {
            setTrajectoryVisibility(
                this.particles[index],
                this.state.trajectory,
                index < value,
            );
        }
        for (let index = previous; index < value; index++) {
            const particle = this.particles[index];
            const origin = this.particles[0].start;
            particle.start[0] = origin[0] + 0.8 * index * SEPARATION;
            particle.start[1] = origin[1] + index * SEPARATION;
            particle.start[2] = origin[2] + 0.6 * index * SEPARATION;
            this.seed(particle);
            this.headPosition[index * 3] = particle.state[0];
            this.headPosition[index * 3 + 1] = particle.state[1];
            this.headPosition[index * 3 + 2] = particle.state[2];
        }
        if (needsColors) {
            this.updateColors();
        }
        this.headPositionAttribute.needsUpdate = true;
        this.headGeometry.setDrawRange(0, value);
        return true;
    }

    setTail(value: number): boolean {
        if (!this.growBuffers(this.state.count, value)) {
            return false;
        }
        this.state.tail = value;
        this.updateTailGradient();
        for (let index = 0; index < this.particles.length; index++) {
            const particle = this.particles[index];
            if (particle.count > value) {
                particle.position.copyWithin(
                    0,
                    (particle.count - value) * 3,
                    particle.count * 3,
                );
                particle.count = value;
                particle.geometry.setDrawRange(0, particle.count);
            }
        }
        this.updateColors();
        return true;
    }

    setAutoRotate(value: boolean): void {
        this.autoRotate = value;
    }

    applyParameters(options: {
        attractor: AttractorKey;
        parameters: AttractorParameters;
        dt: number;
        count: number;
        tail: number;
        autoRotate: boolean;
        palette: PaletteKey;
        singleColor: string;
        trajectory: TrajectoryMode;
    }): boolean {
        if (!this.growBuffers(options.count, options.tail)) {
            return false;
        }
        this.state.key = options.attractor;
        this.state.parameters = { ...options.parameters };
        this.state.dt = options.dt;
        this.state.count = options.count;
        this.state.tail = options.tail;
        this.state.palette = options.palette;
        this.state.singleColor = options.singleColor;
        this.state.trajectory = options.trajectory;
        this.autoRotate = options.autoRotate;
        this.simulationElapsed = 0;
        this.stepAccumulator = 0;
        this.frameAccumulator = 0;
        this.controlElapsed = 0;
        this.previousFrameTime = -1;
        this.updateTailGradient();
        this.updateColors();
        this.rebuild(true);
        return true;
    }

    getAppliedParticleCount(): number {
        return this.state.count;
    }

    getAppliedTail(): number {
        return this.state.tail;
    }

    setPaused(value: boolean): void {
        if (value !== this.state.paused) {
            this.simulationElapsed = 0;
            this.stepAccumulator = 0;
        }
        this.state.paused = value;
    }

    setFrameRateLimit(value: number): void {
        this.frameInterval = 1 / value;
    }

    reset(): void {
        this.rebuild(true);
        this.state.paused = false;
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        window.cancelAnimationFrame(this.frameId);
        window.removeEventListener('resize', this.requestResize);
        this.resizeObserver.disconnect();
        document.documentElement.style.removeProperty('--panel-edge');
        this.controls.removeEventListener('start', this.onControlsStart);
        this.controls.removeEventListener('end', this.onControlsEnd);
        this.controls.dispose();
        for (const particle of this.particles) {
            particle.geometry.dispose();
        }
        this.headGeometry.dispose();
        this.lineMaterial.dispose();
        this.trajectoryPointMaterial.dispose();
        this.headMaterial.dispose();
        this.renderer.dispose();
        this.renderer.domElement.remove();
    }

    private seed(particle: Particle): void {
        copyState(particle.state, particle.start);
        particle.count = 0;
        particle.geometry.setDrawRange(0, 0);
    }

    private createParticle(
        index: number,
        capacity: number,
        source?: Particle,
    ): Particle {
        const position = new Float32Array(capacity * 3);
        const colorValues = new Float32Array(capacity * 3);
        const geometry = new THREE.BufferGeometry();
        const positionAttribute = new THREE.BufferAttribute(position, 3);
        positionAttribute.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute('position', positionAttribute);
        geometry.setAttribute('color', new THREE.BufferAttribute(colorValues, 3));
        geometry.setDrawRange(0, 0);
        const trajectoryObjects = createTrajectoryObjects(
            geometry,
            this.lineMaterial,
            this.trajectoryPointMaterial,
            this.state.trajectory,
        );
        const palette = paletteColor(
            this.state.palette,
            index,
            this.state.singleColor,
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
            positionAttribute,
            color,
            ...trajectoryObjects,
            start: source ? [...source.start] : [0, 0, 0],
            state: source ? [...source.state] : [0, 0, 0],
            count: source?.count ?? 0,
        };
        if (source) {
            position.set(source.position.subarray(0, particle.count * 3));
            geometry.setDrawRange(0, particle.count);
        }
        setTrajectoryVisibility(
            particle,
            this.state.trajectory,
            index < this.state.count,
        );
        return particle;
    }

    private createHeadBuffers(particles: readonly Particle[]): HeadBuffers {
        const position = new Float32Array(particles.length * 3);
        const color = new Float32Array(particles.length * 3);
        for (let index = 0; index < particles.length; index++) {
            const particle = particles[index];
            position[index * 3] = particle.state[0];
            position[index * 3 + 1] = particle.state[1];
            position[index * 3 + 2] = particle.state[2];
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

    private createInitialBuffers(): HeadBuffers {
        for (let index = 0; index < this.particleCapacity; index++) {
            const particle = this.createParticle(index, this.tailCapacity);
            this.particles.push(particle);
            this.scene.add(particle.line);
            this.scene.add(particle.points);
        }
        return this.createHeadBuffers(this.particles);
    }

    private clearParticleBuffers(): void {
        for (const particle of this.particles) {
            this.scene.remove(particle.line);
            this.scene.remove(particle.points);
            particle.geometry.dispose();
        }
        this.particles.length = 0;
    }

    private growBuffers(count: number, tail: number): boolean {
        const nextParticleCapacity = Math.max(this.particleCapacity, count);
        const nextTailCapacity = Math.max(this.tailCapacity, tail);
        if (
            nextParticleCapacity === this.particleCapacity &&
            nextTailCapacity === this.tailCapacity
        ) {
            return true;
        }

        const nextParticles: Particle[] = [];
        let nextHead: HeadBuffers | null = null;
        try {
            for (let index = 0; index < nextParticleCapacity; index++) {
                nextParticles.push(
                    this.createParticle(index, nextTailCapacity, this.particles[index]),
                );
            }
            nextHead = this.createHeadBuffers(nextParticles);
        } catch {
            for (const particle of nextParticles) {
                particle.geometry.dispose();
            }
            nextHead?.geometry.dispose();
            return false;
        }

        for (const particle of this.particles) {
            this.scene.remove(particle.line);
            this.scene.remove(particle.points);
            particle.geometry.dispose();
        }
        this.particles.length = 0;
        for (const particle of nextParticles) {
            this.particles.push(particle);
            this.scene.add(particle.line);
            this.scene.add(particle.points);
        }
        this.headGeometry.dispose();
        this.headPosition = nextHead.position;
        this.headPositionAttribute = nextHead.attribute;
        this.headGeometry = nextHead.geometry;
        this.headColor = nextHead.color;
        this.headColorAttribute = nextHead.colorAttribute;
        this.headPoints.geometry = nextHead.geometry;
        this.particleCapacity = nextParticleCapacity;
        this.tailCapacity = nextTailCapacity;
        return true;
    }

    // Автоподбор центра и масштаба: пробная траектория -> проекция -> камера
    private fitView(start: Vector3Tuple, definition: AttractorDefinition): void {
        this.clearControlMomentum();
        const sample: Vector3Tuple = [start[0], start[1], start[2]];
        const step = this.state.dt;
        const sampleCount = Math.min(8000, Math.max(500, Math.round(30 / step)));
        const points = new Float64Array(sampleCount * 3);
        const direction = new THREE.Vector3(0.6, 0.35, 1).normalize();
        const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
        const up = new THREE.Vector3().crossVectors(direction, right);
        let pointCount = 0;

        for (let index = 0; index < sampleCount; index++) {
            rk4(sample, definition.derivative, this.state.parameters, step);
            if (!isStateValid(sample)) {
                copyState(sample, start);
            }
            points[pointCount * 3] = sample[0];
            points[pointCount * 3 + 1] = sample[1];
            points[pointCount * 3 + 2] = sample[2];
            pointCount++;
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
            this.controls.target.set(start[0], start[1], start[2]);
            this.camera.position.set(
                start[0] + direction.x,
                start[1] + direction.y,
                start[2] + direction.z,
            );
            this.camera.near = 0.01;
            this.camera.far = 100;
            this.camera.updateProjectionMatrix();
            this.controls.update();
            return;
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
        let lowDistance = maxDepth - centerDepth + Math.max(depthExtent, extent, 1) * 1e-6;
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
        const distance = highDistance;

        this.controls.target.copy(target);
        this.camera.position.set(
            target.x + direction.x * distance,
            target.y + direction.y * distance,
            target.z + direction.z * distance,
        );
        this.camera.near = Math.min(
            closestDistance * 0.5,
            Math.max(closestDistance * 0.01, Number.EPSILON),
        );
        this.camera.far = Math.max(farthestDistance * 100, 1);
        this.camera.updateProjectionMatrix();
        this.controls.update();
    }

    // Градиент вдоль хвоста: старые точки темнее, новые ярче
    private updateColors(): void {
        const tail = this.state.tail;
        for (let index = 0; index < this.particles.length; index++) {
            const particle = this.particles[index];
            const color = particle.color;
            const palette = paletteColor(
                this.state.palette,
                index,
                this.state.singleColor,
            );
            color.setRGB(
                palette.r,
                palette.g,
                palette.b,
                THREE.SRGBColorSpace,
            );
            const values = particle.geometry.getAttribute('color');
            const array = values.array as Float32Array;
            for (let point = 0; point < tail; point++) {
                const gradient = this.tailGradient[point];
                array[point * 3] = color.r * gradient;
                array[point * 3 + 1] = color.g * gradient;
                array[point * 3 + 2] = color.b * gradient;
            }
            values.needsUpdate = true;
            this.headColor[index * 3] = color.r;
            this.headColor[index * 3 + 1] = color.g;
            this.headColor[index * 3 + 2] = color.b;
        }
        this.headColorAttribute.needsUpdate = true;
    }

    private updateTailGradient(): void {
        if (this.tailGradient.length < this.tailCapacity) {
            this.tailGradient = new Float32Array(this.tailCapacity);
        }
        const denominator = Math.max(1, this.state.tail - 1);
        for (let point = 0; point < this.state.tail; point++) {
            this.tailGradient[point] = Math.pow(point / denominator, 1.7);
        }
    }

    // Полная перестройка: выходим на аттрактор транзитом, частицы стартуют рядом
    private rebuild(fit: boolean): void {
        const definition = ATTRACTORS[this.state.key];
        const step = this.state.dt;
        const state: Vector3Tuple = [
            definition.start[0],
            definition.start[1],
            definition.start[2],
        ];
        const transitCount = Math.min(12000, Math.max(400, Math.round(40 / step)));

        for (let index = 0; index < transitCount; index++) {
            rk4(state, definition.derivative, this.state.parameters, step);
            if (!isStateValid(state)) {
                copyState(state, definition.start);
            }
        }
        if (fit) {
            this.fitView(state, definition);
        }

        for (let index = 0; index < this.particles.length; index++) {
            const particle = this.particles[index];
            particle.start[0] = state[0] + 0.8 * index * SEPARATION;
            particle.start[1] = state[1] + index * SEPARATION;
            particle.start[2] = state[2] + 0.6 * index * SEPARATION;
            this.seed(particle);
            setTrajectoryVisibility(
                particle,
                this.state.trajectory,
                index < this.state.count,
            );
            this.headPosition[index * 3] = particle.state[0];
            this.headPosition[index * 3 + 1] = particle.state[1];
            this.headPosition[index * 3 + 2] = particle.state[2];
        }
        this.headPositionAttribute.needsUpdate = true;
        this.headGeometry.setDrawRange(0, this.state.count);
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

    private readonly requestResize = (): void => {
        this.resizePending = true;
    };

    private readonly onControlsStart = (): void => {
        this.controlsActive = true;
    };

    private readonly onControlsEnd = (): void => {
        this.controlsActive = false;
    };

    private resizeCanvas(): void {
        const panelEdge = this.panel?.getBoundingClientRect().right ?? 0;
        const width = Math.max(1, window.innerWidth - panelEdge);
        const height = Math.max(1, window.innerHeight);
        if (
            panelEdge === this.viewportLeft &&
            width === this.viewportWidth &&
            height === this.viewportHeight
        ) {
            this.resizePending = false;
            return;
        }
        this.viewportLeft = panelEdge;
        this.viewportWidth = width;
        this.viewportHeight = height;
        this.renderer.domElement.style.left = `${panelEdge}px`;
        this.renderer.setSize(width, height);
        document.documentElement.style.setProperty('--panel-edge', `${panelEdge}px`);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.resizePending = false;
    }

    // ——— главный цикл ———
    private readonly animate = (frameTime: number): void => {
        if (this.disposed) {
            return;
        }
        this.frameId = window.requestAnimationFrame(this.animate);
        const elapsed = this.previousFrameTime < 0
            ? 0
            : Math.max(0, (frameTime - this.previousFrameTime) / 1000);
        this.previousFrameTime = frameTime;
        const activeElapsed = Math.min(elapsed, MAX_FRAME_ELAPSED);
        this.frameAccumulator += elapsed;
        this.controlElapsed += activeElapsed;
        this.fpsAccumulator += elapsed;
        if (!this.state.paused) {
            this.simulationElapsed += activeElapsed;
        }

        const resized = this.resizePending;
        if (this.resizePending) {
            this.resizeCanvas();
        }

        const shouldRender = !this.hasRendered
            || resized
            || this.frameAccumulator + FRAME_TIME_TOLERANCE >= this.frameInterval;
        if (!shouldRender) {
            return;
        }

        if (resized || !this.hasRendered) {
            this.frameAccumulator = 0;
        } else if (this.frameAccumulator >= this.frameInterval) {
            this.frameAccumulator %= this.frameInterval;
        } else {
            this.frameAccumulator = 0;
        }

        this.fpsCount++;
        if (this.fpsAccumulator >= 0.5) {
            this.onFps(`${Math.round(this.fpsCount / this.fpsAccumulator)} FPS`);
            this.fpsAccumulator = 0;
            this.fpsCount = 0;
        }

        if (!this.state.paused) {
            const definition = ATTRACTORS[this.state.key];
            const step = this.state.dt;
            const tail = this.state.tail;
            this.stepAccumulator += this.simulationElapsed * STEPS_PER_SECOND;
            this.simulationElapsed = 0;
            const steps = Math.floor(this.stepAccumulator);
            this.stepAccumulator -= steps;
            const storedSteps = Math.min(steps, tail);
            const firstStoredStep = steps - storedSteps;
            for (let index = 0; index < this.state.count; index++) {
                const particle = this.particles[index];
                let count = particle.count;
                const excess = count + storedSteps - tail;
                if (excess > 0) {
                    particle.position.copyWithin(0, excess * 3, count * 3);
                    count -= excess;
                }
                for (let substep = 0; substep < steps; substep++) {
                    rk4(
                        particle.state,
                        definition.derivative,
                        this.state.parameters,
                        step,
                    );
                    if (!isStateValid(particle.state)) {
                        copyState(particle.state, particle.start);
                        count = 0;
                    }
                    if (substep < firstStoredStep) {
                        continue;
                    }
                    const offset = count * 3;
                    particle.position[offset] = particle.state[0];
                    particle.position[offset + 1] = particle.state[1];
                    particle.position[offset + 2] = particle.state[2];
                    count++;
                }
                particle.count = count;
                particle.geometry.setDrawRange(0, count);
                particle.positionAttribute.needsUpdate = true;
                this.headPosition[index * 3] = particle.state[0];
                this.headPosition[index * 3 + 1] = particle.state[1];
                this.headPosition[index * 3 + 2] = particle.state[2];
            }
            if (this.state.count > 0) {
                this.headPositionAttribute.needsUpdate = true;
            }
        }

        // Коэффициент контролов рассчитан на вызов 60 раз в секунду.
        this.controls.dampingFactor = 1 - (
            1 - CONTROLS_DAMPING_FACTOR
        ) ** (this.controlElapsed * CONTROLS_REFERENCE_FPS);
        if (this.autoRotate && !this.controlsActive) {
            const angle = (
                2 * Math.PI
                / 60
                * this.controls.autoRotateSpeed
                * this.controlElapsed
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
        this.controls.update(this.controlElapsed);
        this.controlElapsed = 0;
        this.renderer.render(this.scene, this.camera);
        this.hasRendered = true;
    };
}
