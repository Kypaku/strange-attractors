import * as THREE from 'three';
import type { AttractorParameters, Derivative } from '../attractors/definitions';
import {
    copyState,
    isStateRenderable,
    isStateValid,
    rk4,
} from '../attractors/integration';
import { paletteColor } from '../palettes/catalog';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import type { RenderAxes, TrajectoryMode } from '../parameters/schema';
import {
    setTrajectoryVisibility,
} from './trajectory';
import type {
    HeadBuffers,
    Particle,
    ParticleBufferOptions,
} from '../render/particleBufferTypes';
import { ParticleBounds } from '../render/particleBounds';
import {
    cloneAxes,
    createParticleStart,
    projectState,
    remapParticleAxes,
} from './helpers/axes';
import {
    buildParticleBuffers,
    createHeadBuffers,
    createParticle,
} from './helpers/particleStorage';

const INITIAL_PARTICLE_CAPACITY = 20;
const INITIAL_TAIL_CAPACITY = 4000;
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
    private dimensions: number;
    private axes: RenderAxes;
    private tailGradient: Float32Array;
    private renderOrigin: number[] = [0, 0, 0];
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
        this.dimensions = options.dimensions;
        this.axes = cloneAxes(options.axes);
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
    setAxes(value: RenderAxes): void {
        this.axes = cloneAxes(value);
        remapParticleAxes(
            this.particles,
            this.count,
            this.dimensions,
            this.axes,
            this.renderOrigin,
            this.headPosition,
            this.bounds,
        );
        this.headPositionAttribute.needsUpdate = true;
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
            createParticleStart(
                particle.start,
                this.particles[0].start,
                index,
                this.dimensions,
            );
            this.seed(particle);
            this.copyHeadState(index, particle);
            this.bounds.expand(particle.start, this.renderOrigin, this.axes);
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
                    (particle.count - value) * this.dimensions,
                    particle.count * this.dimensions,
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
    setDimensions(value: number, axes: RenderAxes): boolean {
        if (value === this.dimensions) {
            this.axes = cloneAxes(axes);
            return true;
        }
        const previous = this.dimensions;
        this.dimensions = value;
        this.axes = cloneAxes(axes);
        const next = buildParticleBuffers(
            this.particleCapacity,
            (index) => this.createParticle(index, this.tailCapacity),
            (particles) => this.createHeadBuffers(particles),
        );
        if (!next) {
            this.dimensions = previous;
            return false;
        }
        this.adoptBuffers(next.particles, next.head);
        return true;
    }
    configure(options: ParticleBufferOptions): void {
        this.count = options.count;
        this.tail = options.tail;
        this.palette = options.palette;
        this.singleColor = options.singleColor;
        this.customPalette = options.customPalette;
        this.trajectory = options.trajectory;
        this.dimensions = options.dimensions;
        this.axes = cloneAxes(options.axes);
        this.updateTailGradient();
        this.updateColors();
    }
    // Полная перестройка: частицы стартуют рядом с общей точкой.
    rebuild(state: readonly number[]): void {
        this.bounds.reset();
        for (let index = 0; index < this.particles.length; index++) {
            const particle = this.particles[index];
            createParticleStart(
                particle.start,
                state,
                index,
                this.dimensions,
            );
            this.seed(particle);
            setTrajectoryVisibility(
                particle,
                this.trajectory,
                index < this.count,
            );
            this.copyHeadState(index, particle);
            if (index < this.count) {
                this.bounds.expand(particle.start, this.renderOrigin, this.axes);
            }
        }
        this.headPositionAttribute.needsUpdate = true;
        this.headGeometry.setDrawRange(0, this.count);
    }
    setRenderOrigin(origin: readonly number[]): void {
        this.renderOrigin = Array.from(origin);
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
                particle.graphPosition.copyWithin(
                    0,
                    excess * this.dimensions,
                    count * this.dimensions,
                );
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
                projectState(
                    particle.state,
                    this.axes,
                    this.renderOrigin,
                    particle.position,
                    offset,
                );
                particle.graphPosition.set(
                    particle.state,
                    count * this.dimensions,
                );
                particle.time[count] = startTime + (substep + 1) * dt;
                this.bounds.expand(
                    particle.state,
                    this.renderOrigin,
                    this.axes,
                );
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

    getActiveCount(): number { return this.count; }
    getTailCount(index: number): number { return this.particles[index].count; }
    getPosition(index: number): Float64Array { return this.particles[index].graphPosition; }
    getTime(index: number): Float64Array { return this.particles[index].time; }
    getBounds(): THREE.Box3 { return this.bounds.box; }
    getDimensions(): number { return this.dimensions; }
    getGraphColor(index: number): string { return this.particles[index].graphColor; }
    getGraphRgb(index: number): Uint8ClampedArray { return this.particles[index].graphRgb; }
    private seed(particle: Particle): void {
        copyState(particle.state, particle.start);
        particle.count = 0;
        particle.geometry.setDrawRange(0, 0);
    }
    private copyHeadState(index: number, particle: Particle): void {
        this.writeHeadState(index, particle);
    }
    private writeHeadState(index: number, particle: Particle): void {
        projectState(
            particle.state,
            this.axes,
            this.renderOrigin,
            this.headPosition,
            index * 3,
        );
    }

    private createParticle(
        index: number,
        capacity: number,
        source?: Particle,
    ): Particle {
        return createParticle({
            capacity,
            dimensions: this.dimensions,
            index,
            count: this.count,
            palette: this.palette,
            singleColor: this.singleColor,
            customPalette: this.customPalette,
            trajectory: this.trajectory,
            lineMaterial: this.lineMaterial,
            pointMaterial: this.pointMaterial,
            source,
        });
    }

    private createHeadBuffers(particles: readonly Particle[]): HeadBuffers {
        return createHeadBuffers(
            particles,
            this.axes,
            this.renderOrigin,
        );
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
        const next = buildParticleBuffers(
            nextParticleCapacity,
            (index) => this.createParticle(
                index,
                nextTailCapacity,
                this.particles[index],
            ),
            (particles) => this.createHeadBuffers(particles),
        );
        if (!next) {
            return false;
        }
        this.adoptBuffers(next.particles, next.head);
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
            particle.graphRgb[1] = Math.round(palette.g * 255);
            particle.graphRgb[2] = Math.round(palette.b * 255);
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

    private adoptBuffers(
        particles: readonly Particle[],
        head: HeadBuffers,
    ): void {
        this.clearParticles();
        for (const particle of particles) {
            this.particles.push(particle);
            this.scene.add(particle.line);
            this.scene.add(particle.points);
        }
        this.headGeometry.dispose();
        this.headPosition = head.position;
        this.headPositionAttribute = head.attribute;
        this.headGeometry = head.geometry;
        this.headColor = head.color;
        this.headColorAttribute = head.colorAttribute;
        this.headPoints.geometry = head.geometry;
    }
}
