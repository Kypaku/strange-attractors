import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ATTRACTORS } from './attractors';
import type { AttractorDefinition, AttractorKey } from './attractors';
import { copyState, isStateValid, rk4 } from './math';
import type { Vector3Tuple } from './math';

const MAX_PARTICLES = 20;
const MAX_TAIL = 4000;
const SUBSTEPS = 3;
const SEPARATION = 0.004;

interface Particle {
    geometry: THREE.BufferGeometry;
    position: Float32Array;
    positionAttribute: THREE.BufferAttribute;
    color: THREE.Color;
    line: THREE.Line;
    start: Vector3Tuple;
    state: Vector3Tuple;
    count: number;
}

interface SimulationState {
    key: AttractorKey;
    dt: number;
    count: number;
    tail: number;
    paused: boolean;
}

export interface SimulationOptions {
    attractor: AttractorKey;
    dt: number;
    count: number;
    tail: number;
    paused: boolean;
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
    private readonly headMaterial: THREE.PointsMaterial;
    private readonly particles: Particle[] = [];
    private readonly headPosition = new Float32Array(MAX_PARTICLES * 3);
    private readonly headPositionAttribute: THREE.BufferAttribute;
    private readonly headGeometry: THREE.BufferGeometry;
    private readonly clock = new THREE.Clock();
    private readonly resizeObserver: ResizeObserver;
    private readonly state: SimulationState;
    private readonly onFps: (fps: string) => void;
    private frameId = 0;
    private fpsAccumulator = 0;
    private fpsCount = 0;
    private disposed = false;
    private resizePending = true;
    private viewportLeft = -1;
    private viewportWidth = -1;
    private viewportHeight = -1;

    constructor(host: HTMLElement, options: SimulationOptions) {
        this.host = host;
        this.onFps = options.onFps;
        this.state = {
            key: options.attractor,
            dt: options.dt,
            count: options.count,
            tail: options.tail,
            paused: options.paused,
        };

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
        this.controls.dampingFactor = 0.08;
        this.controls.autoRotateSpeed = 1.5;

        // Линии-хвосты: геометрия выделяется один раз, дальше только drawRange и запись в буфер
        this.lineMaterial = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        for (let index = 0; index < MAX_PARTICLES; index++) {
            const position = new Float32Array(MAX_TAIL * 3);
            const colorValues = new Float32Array(MAX_TAIL * 3);
            const geometry = new THREE.BufferGeometry();
            const positionAttribute = new THREE.BufferAttribute(position, 3);
            positionAttribute.setUsage(THREE.DynamicDrawUsage);
            geometry.setAttribute('position', positionAttribute);
            geometry.setAttribute('color', new THREE.BufferAttribute(colorValues, 3));
            geometry.setDrawRange(0, 0);

            const line = new THREE.Line(geometry, this.lineMaterial);
            line.frustumCulled = false;
            this.scene.add(line);
            const color = new THREE.Color().setHSL(
                (index * 0.6180339887) % 1,
                0.85,
                0.62,
                THREE.SRGBColorSpace,
            );
            this.particles.push({
                geometry,
                position,
                positionAttribute,
                color,
                line,
                start: [0, 0, 0],
                state: [0, 0, 0],
                count: 0,
            });
        }

        // Головки частиц
        const headColor = new Float32Array(MAX_PARTICLES * 3);
        for (let index = 0; index < MAX_PARTICLES; index++) {
            const color = this.particles[index].color;
            headColor[index * 3] = color.r;
            headColor[index * 3 + 1] = color.g;
            headColor[index * 3 + 2] = color.b;
        }
        this.headGeometry = new THREE.BufferGeometry();
        this.headPositionAttribute = new THREE.BufferAttribute(this.headPosition, 3);
        this.headPositionAttribute.setUsage(THREE.DynamicDrawUsage);
        this.headGeometry.setAttribute('position', this.headPositionAttribute);
        this.headGeometry.setAttribute('color', new THREE.BufferAttribute(headColor, 3));
        this.headGeometry.setDrawRange(0, this.state.count);

        this.headMaterial = new THREE.PointsMaterial({
            vertexColors: true,
            size: 6,
            sizeAttenuation: false,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const heads = new THREE.Points(this.headGeometry, this.headMaterial);
        heads.frustumCulled = false;
        this.scene.add(heads);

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

    setAttractor(key: AttractorKey): void {
        this.state.key = key;
        this.rebuild(true);
    }

    setParameter(key: string, value: number): void {
        ATTRACTORS[this.state.key].parameters[key] = value;
        this.rebuild(false);
    }

    setDt(value: number): void {
        this.state.dt = value;
    }

    setParticleCount(value: number): void {
        const previous = this.state.count;
        this.state.count = value;
        for (let index = 0; index < MAX_PARTICLES; index++) {
            this.particles[index].line.visible = index < value;
        }
        for (let index = previous; index < value; index++) {
            this.seed(this.particles[index]);
        }
        this.headGeometry.setDrawRange(0, value);
    }

    setTail(value: number): void {
        this.state.tail = value;
        for (let index = 0; index < MAX_PARTICLES; index++) {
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
    }

    setAutoRotate(value: boolean): void {
        this.controls.autoRotate = value;
    }

    setPaused(value: boolean): void {
        this.state.paused = value;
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
        this.controls.dispose();
        for (const particle of this.particles) {
            particle.geometry.dispose();
        }
        this.headGeometry.dispose();
        this.lineMaterial.dispose();
        this.headMaterial.dispose();
        this.renderer.dispose();
        this.renderer.domElement.remove();
    }

    private seed(particle: Particle): void {
        copyState(particle.state, particle.start);
        particle.count = 0;
        particle.geometry.setDrawRange(0, 0);
    }

    // Автоподбор центра и масштаба: пробная траектория -> проекция -> камера
    private fitView(start: Vector3Tuple, definition: AttractorDefinition): void {
        const sample: Vector3Tuple = [start[0], start[1], start[2]];
        const step = this.state.dt;
        const sampleCount = Math.min(8000, Math.max(500, Math.round(30 / step)));
        const points = new Float64Array(sampleCount * 3);
        const direction = new THREE.Vector3(0.6, 0.35, 1).normalize();
        const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
        const up = new THREE.Vector3().crossVectors(direction, right);
        let pointCount = 0;

        for (let index = 0; index < sampleCount; index++) {
            rk4(sample, definition.derivative, definition.parameters, step);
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
        for (let index = 0; index < MAX_PARTICLES; index++) {
            const particle = this.particles[index];
            const color = particle.color;
            const values = particle.geometry.getAttribute('color');
            const array = values.array as Float32Array;
            for (let point = 0; point < tail; point++) {
                const gradient = Math.pow(point / Math.max(1, tail - 1), 1.7);
                array[point * 3] = color.r * gradient;
                array[point * 3 + 1] = color.g * gradient;
                array[point * 3 + 2] = color.b * gradient;
            }
            values.needsUpdate = true;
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
            rk4(state, definition.derivative, definition.parameters, step);
            if (!isStateValid(state)) {
                copyState(state, definition.start);
            }
        }
        if (fit) {
            this.fitView(state, definition);
        }

        for (let index = 0; index < MAX_PARTICLES; index++) {
            const particle = this.particles[index];
            particle.start[0] = state[0] + 0.8 * index * SEPARATION;
            particle.start[1] = state[1] + index * SEPARATION;
            particle.start[2] = state[2] + 0.6 * index * SEPARATION;
            this.seed(particle);
            particle.line.visible = index < this.state.count;
            this.headPosition[index * 3] = particle.state[0];
            this.headPosition[index * 3 + 1] = particle.state[1];
            this.headPosition[index * 3 + 2] = particle.state[2];
        }
        this.headPositionAttribute.needsUpdate = true;
        this.headGeometry.setDrawRange(0, this.state.count);
    }

    private readonly requestResize = (): void => {
        this.resizePending = true;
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
    private readonly animate = (): void => {
        if (this.disposed) {
            return;
        }
        this.frameId = window.requestAnimationFrame(this.animate);
        if (this.resizePending) {
            this.resizeCanvas();
        }
        const elapsed = this.clock.getDelta();
        this.fpsAccumulator += elapsed;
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
            for (let index = 0; index < this.state.count; index++) {
                const particle = this.particles[index];
                let count = particle.count;
                const excess = count + SUBSTEPS - tail;
                if (excess > 0) {
                    particle.position.copyWithin(0, excess * 3, count * 3);
                    count -= excess;
                }
                for (let substep = 0; substep < SUBSTEPS; substep++) {
                    rk4(particle.state, definition.derivative, definition.parameters, step);
                    if (!isStateValid(particle.state)) {
                        copyState(particle.state, particle.start);
                        count = 0;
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
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    };
}
