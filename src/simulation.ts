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
    private readonly state: SimulationState;
    private readonly onFps: (fps: string) => void;
    private frameId = 0;
    private fpsAccumulator = 0;
    private fpsCount = 0;
    private disposed = false;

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
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setClearColor(0x05070a, 1);
        this.host.appendChild(this.renderer.domElement);

        this.camera = new THREE.PerspectiveCamera(
            50,
            window.innerWidth / window.innerHeight,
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

        window.addEventListener('resize', this.resize);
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
        window.removeEventListener('resize', this.resize);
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

    // Автоподбор центра и масштаба: пробная траектория -> bounding box -> камера
    private fitView(start: Vector3Tuple, definition: AttractorDefinition): void {
        const sample: Vector3Tuple = [start[0], start[1], start[2]];
        const step = this.state.dt;
        const sampleCount = Math.min(8000, Math.max(500, Math.round(30 / step)));
        let minX = Infinity;
        let minY = Infinity;
        let minZ = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        let maxZ = -Infinity;

        for (let index = 0; index < sampleCount; index++) {
            rk4(sample, definition.derivative, definition.parameters, step);
            if (!isStateValid(sample)) {
                copyState(sample, start);
                continue;
            }
            if (sample[0] < minX) minX = sample[0];
            if (sample[0] > maxX) maxX = sample[0];
            if (sample[1] < minY) minY = sample[1];
            if (sample[1] > maxY) maxY = sample[1];
            if (sample[2] < minZ) minZ = sample[2];
            if (sample[2] > maxZ) maxZ = sample[2];
        }

        if (!Number.isFinite(minX)) {
            minX = -1;
            minY = -1;
            minZ = -1;
            maxX = 1;
            maxY = 1;
            maxZ = 1;
        }
        const radiusCandidate = 0.5 * Math.max(maxX - minX, maxY - minY, maxZ - minZ);
        const radius =
            Number.isFinite(radiusCandidate) && radiusCandidate > 1e-6
                ? radiusCandidate
                : 1;
        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        const centerZ = (minZ + maxZ) / 2;
        const tangent = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
        const distance = radius * 1.25 / Math.min(tangent, tangent * this.camera.aspect);
        const direction = new THREE.Vector3(0.6, 0.35, 1).normalize();

        this.controls.target.set(centerX, centerY, centerZ);
        this.camera.position.set(
            centerX + direction.x * distance,
            centerY + direction.y * distance,
            centerZ + direction.z * distance,
        );
        this.camera.near = Math.max(distance * 0.01, 0.01);
        this.camera.far = distance * 100 + radius * 20;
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

    private readonly resize = (): void => {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    };

    // ——— главный цикл ———
    private readonly animate = (): void => {
        if (this.disposed) {
            return;
        }
        this.frameId = window.requestAnimationFrame(this.animate);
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
