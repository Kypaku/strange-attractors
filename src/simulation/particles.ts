import * as THREE from 'three';
import type { AttractorParameters, Derivative } from '../attractors/definitions';
import {
    copyState,
    isStateRenderable,
    isStateValid,
    rk4,
} from '../attractors/integration';
import type { Vector3Tuple } from '../attractors/integration';
import { paletteColor } from '../palettes/catalog';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import type { TrajectoryMode } from '../parameters/schema';
import {
    createTrajectoryObjects,
    setTrajectoryVisibility,
} from './trajectory';
import type {
    HeadBuffers,
    Particle,
    ParticleBufferOptions,
} from '../render/particleBufferTypes';
import { ParticleBounds } from '../render/particleBounds';

const INITIAL_PARTICLE_CAPACITY = 20;
const INITIAL_TAIL_CAPACITY = 4000;
const SEPARATION = 0.004;
export class ParticleBuffers {
    private readonly scene: THREE.Scene;
    private readonly lineMaterial: THREE.LineBasicMaterial;
    private readonly pointMaterial: THREE.ShaderMaterial;
    private readonly particles: Particle[] = [];
    private readonly headPoints: THREE.Points;
    private headPosition: Float32Array;
    private headPositionAttribute: THREE.BufferAttribute;
    private headGeometry: THREE.BufferGeometry;
    private headColor: Float32Array;
    private headColorAttribute: THREE.BufferAttribute;
    private particleCapacity: number;
    private tailCapacity: number;
    private count: number;
    private tail: number;
    private palette: PaletteSelection;
    private singleColor: string;
    private customPalette?: CustomPalette;
    private trajectory: TrajectoryMode;
    private tailGradient: Float32Array;
    private renderOrigin: Vector3Tuple = [0, 0, 0];
    private readonly bounds = new ParticleBounds();

    constructor(
        scene: THREE.Scene,
        headMaterial: THREE.PointsMaterial,
        lineMaterial: THREE.LineBasicMaterial,
        pointMaterial: THREE.ShaderMaterial,
        options: ParticleBufferOptions,
    ) {
        this.scene = scene;
        this.lineMaterial = lineMaterial;
        this.pointMaterial = pointMaterial;
        this.count = options.count;
        this.tail = options.tail;
        this.palette = options.palette;
        this.singleColor = options.singleColor;
        this.customPalette = options.customPalette;
        this.trajectory = options.trajectory;
        this.particleCapacity = Math.max(
            INITIAL_PARTICLE_CAPACITY,
            this.count,
        );
        this.tailCapacity = Math.max(INITIAL_TAIL_CAPACITY, this.tail);
        this.tailGradient = new Float32Array(this.tailCapacity);
        this.updateTailGradient();
        try {
            this.createInitialBuffers();
            const head = this.createHeadBuffers(this.particles);
            this.headPosition = head.position;
            this.headPositionAttribute = head.attribute;
            this.headGeometry = head.geometry;
            this.headColor = head.color;
            this.headColorAttribute = head.colorAttribute;
        } catch {
            this.clearParticles();
            throw new Error('Не удалось создать буферы частиц');
        }
        this.headGeometry.setDrawRange(0, this.count);
        this.headPoints = new THREE.Points(this.headGeometry, headMaterial);
        this.headPoints.frustumCulled = false;
        this.scene.add(this.headPoints);
    }
    setTrajectory(value: TrajectoryMode): void {
        this.trajectory = value;
        for (let index = 0; index < this.particles.length; index++) {
            setTrajectoryVisibility(
                this.particles[index],
                value,
                index < this.count,
            );
        }
    }
    setPalette(
        palette: PaletteSelection,
        singleColor: string,
        customPalette?: CustomPalette,
    ): void {
        this.palette = palette;
        this.singleColor = singleColor;
        this.customPalette = customPalette;
        this.updateColors();
    }
    setParticleCount(value: number): boolean {
        const previous = this.count;
        if (!this.growBuffers(value, this.tail)) {
            return false;
        }
        this.count = value;
        for (let index = 0; index < this.particles.length; index++) {
            setTrajectoryVisibility(
                this.particles[index],
                this.trajectory,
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
            this.copyHeadState(index, particle);
            this.bounds.expand(particle.start, this.renderOrigin);
        }
        this.updateColors();
        this.headPositionAttribute.needsUpdate = true;
        this.headGeometry.setDrawRange(0, value);
        return true;
    }
    setTail(value: number): boolean {
        if (!this.growBuffers(this.count, value)) {
            return false;
        }
        this.tail = value;
        this.updateTailGradient();
        for (let index = 0; index < this.particles.length; index++) {
            const particle = this.particles[index];
            if (particle.count > value) {
                particle.position.copyWithin(
                    0,
                    (particle.count - value) * 3,
                    particle.count * 3,
                );
                particle.graphPosition.copyWithin(
                    0,
                    (particle.count - value) * 3,
                    particle.count * 3,
                );
                particle.time.copyWithin(
                    0,
                    particle.count - value,
                    particle.count,
                );
                particle.count = value;
                particle.geometry.setDrawRange(0, value);
            }
        }
        this.updateColors();
        return true;
    }
    applyCapacity(count: number, tail: number): boolean {
        return this.growBuffers(count, tail);
    }
    configure(options: ParticleBufferOptions): void {
        this.count = options.count;
        this.tail = options.tail;
        this.palette = options.palette;
        this.singleColor = options.singleColor;
        this.customPalette = options.customPalette;
        this.trajectory = options.trajectory;
        this.updateTailGradient();
        this.updateColors();
    }
    // Полная перестройка: частицы стартуют рядом с общей точкой.
    rebuild(state: Vector3Tuple): void {
        this.bounds.reset();
        for (let index = 0; index < this.particles.length; index++) {
            const particle = this.particles[index];
            particle.start[0] = state[0] + 0.8 * index * SEPARATION;
            particle.start[1] = state[1] + index * SEPARATION;
            particle.start[2] = state[2] + 0.6 * index * SEPARATION;
            this.seed(particle);
            setTrajectoryVisibility(
                particle,
                this.trajectory,
                index < this.count,
            );
            this.copyHeadState(index, particle);
            if (index < this.count) {
                this.bounds.expand(particle.start, this.renderOrigin);
            }
        }
        this.headPositionAttribute.needsUpdate = true;
        this.headGeometry.setDrawRange(0, this.count);
    }
    setRenderOrigin(origin: Vector3Tuple): void {
        this.renderOrigin[0] = origin[0];
        this.renderOrigin[1] = origin[1];
        this.renderOrigin[2] = origin[2];
    }
    advance(
        steps: number,
        derivative: Derivative,
        parameters: AttractorParameters,
        dt: number,
        startTime: number,
    ): boolean {
        const storedSteps = Math.min(steps, this.tail);
        const firstStoredStep = steps - storedSteps;
        let runaway = false;
        for (let index = 0; index < this.count; index++) {
            const particle = this.particles[index];
            let count = particle.count;
            const excess = count + storedSteps - this.tail;
            if (excess > 0) {
                particle.position.copyWithin(0, excess * 3, count * 3);
                particle.graphPosition.copyWithin(0, excess * 3, count * 3);
                particle.time.copyWithin(0, excess, count);
                count -= excess;
            }
            for (let substep = 0; substep < steps; substep++) {
                rk4(particle.state, derivative, parameters, dt);
                if (!isStateValid(particle.state)
                    || !isStateRenderable(
                        particle.state,
                        this.renderOrigin,
                    )
                ) {
                    runaway = true;
                    copyState(particle.state, particle.start);
                    count = 0;
                }
                if (substep < firstStoredStep) {
                    continue;
                }
                const offset = count * 3;
                particle.position[offset] =
                    particle.state[0] - this.renderOrigin[0];
                particle.position[offset + 1] =
                    particle.state[1] - this.renderOrigin[1];
                particle.position[offset + 2] =
                    particle.state[2] - this.renderOrigin[2];
                particle.graphPosition[offset] = particle.state[0];
                particle.graphPosition[offset + 1] = particle.state[1];
                particle.graphPosition[offset + 2] = particle.state[2];
                particle.time[count] = startTime + (substep + 1) * dt;
                this.bounds.expand(particle.state, this.renderOrigin);
                count++;
            }
            particle.count = count;
            particle.geometry.setDrawRange(0, count);
            particle.positionAttribute.needsUpdate = true;
            this.copyHeadState(index, particle);
        }
        if (this.count > 0) {
            this.headPositionAttribute.needsUpdate = true;
        }
        return runaway;
    }
    dispose(): void {
        this.headPoints.removeFromParent();
        this.clearParticles();
        this.headGeometry.dispose();
    }

    getActiveCount(): number { return this.count; } getTailCount(index: number): number { return this.particles[index].count; }

    getPosition(index: number): Float64Array {
        return this.particles[index].graphPosition;
    }

    getTime(index: number): Float64Array { return this.particles[index].time; } getBounds(): THREE.Box3 { return this.bounds.box; }

    getGraphColor(index: number): string { return this.particles[index].graphColor; } getGraphRgb(index: number): Uint8ClampedArray { return this.particles[index].graphRgb; }
    private seed(particle: Particle): void { copyState(particle.state, particle.start); particle.count = 0; particle.geometry.setDrawRange(0, 0); }
    private copyHeadState(index: number, particle: Particle): void { this.writeHeadState(index, particle); }

    private writeHeadState(index: number, particle: Particle): void {
        this.headPosition[index * 3] =
            particle.state[0] - this.renderOrigin[0];
        this.headPosition[index * 3 + 1] =
            particle.state[1] - this.renderOrigin[1];
        this.headPosition[index * 3 + 2] =
            particle.state[2] - this.renderOrigin[2];
    }

    private createParticle(
        index: number,
        capacity: number,
        source?: Particle,
    ): Particle {
        const position = new Float32Array(capacity * 3);
        const graphPosition = new Float64Array(capacity * 3);
        const colorValues = new Float32Array(capacity * 3);
        const geometry = new THREE.BufferGeometry();
        const time = new Float64Array(capacity);
        const positionAttribute = new THREE.BufferAttribute(position, 3);
        positionAttribute.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute('position', positionAttribute);
        geometry.setAttribute('color', new THREE.BufferAttribute(colorValues, 3));
        geometry.setDrawRange(0, 0);
        const trajectoryObjects = createTrajectoryObjects(
            geometry,
            this.lineMaterial,
            this.pointMaterial,
            this.trajectory,
        );
        const palette = paletteColor(
            this.palette,
            index,
            this.count,
            this.singleColor,
            this.customPalette,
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
            graphColor: '', graphRgb: new Uint8ClampedArray(3),
            ...trajectoryObjects,
            start: source ? [...source.start] : [0, 0, 0],
            state: source ? [...source.state] : [0, 0, 0],
            count: source?.count ?? 0,
        };
        if (source) {
            position.set(source.position.subarray(0, particle.count * 3));
            graphPosition.set(source.graphPosition.subarray(0, particle.count * 3));
            time.set(source.time.subarray(0, particle.count));
            geometry.setDrawRange(0, particle.count);
        }
        setTrajectoryVisibility(
            particle,
            this.trajectory,
            index < this.count,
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

    private createInitialBuffers(): void {
        for (let index = 0; index < this.particleCapacity; index++) {
            const particle = this.createParticle(index, this.tailCapacity);
            this.particles.push(particle);
            this.scene.add(particle.line);
            this.scene.add(particle.points);
        }
    }

    private clearParticles(): void {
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
                    this.createParticle(
                        index,
                        nextTailCapacity,
                        this.particles[index],
                    ),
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

        this.clearParticles();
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

    // Градиент вдоль хвоста: старые точки темнее, новые ярче
    private updateColors(): void {
        for (let index = 0; index < this.particles.length; index++) {
            const particle = this.particles[index];
            const color = particle.color;
            const palette = paletteColor(
                this.palette,
                index,
                this.count,
                this.singleColor,
                this.customPalette,
            );
            color.setRGB(
                palette.r,
                palette.g,
                palette.b,
                THREE.SRGBColorSpace,
            );
            particle.graphColor = `rgb(${Math.round(palette.r * 255)} ${
                Math.round(palette.g * 255)
            } ${Math.round(palette.b * 255)})`;
            particle.graphRgb[0] = Math.round(palette.r * 255);
            particle.graphRgb[1] = Math.round(palette.g * 255); particle.graphRgb[2] = Math.round(palette.b * 255);
            const values = particle.geometry.getAttribute('color');
            const array = values.array as Float32Array;
            for (let point = 0; point < this.tail; point++) {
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
        const denominator = Math.max(1, this.tail - 1);
        for (let point = 0; point < this.tail; point++) {
            this.tailGradient[point] = Math.pow(point / denominator, 1.7);
        }
    }
}
