import * as THREE from 'three';
import { ATTRACTORS } from '../attractors/definitions';
import type {
    AttractorKey,
    AttractorParameters,
} from '../attractors/definitions';
import {
    copyState,
    isStateRenderable,
    isStateValid,
    rk4,
} from '../attractors/integration';
import type { Vector3Tuple } from '../attractors/integration';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import { DEFAULT_PARTICLE_COUNT, DEFAULT_TAIL } from '../parameters/schema';
import type {
    TrajectoryMode,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
} from '../parameters/schema';
import { CoordinateGrid } from '../render/coordinateGrid';
import {
    createSimulationState,
    type SimulationOptions,
    type SimulationState,
} from '../render/state';
import { SimulationCamera } from './camera';
import { SimulationLayout } from './layout';
import { ParticleBuffers } from './particles';
import { SimulationTiming } from './timing';
import { TimeGraphRenderer } from '../views/time';
import { ProjectionGraphRenderer } from '../views/projection';
import { createTrajectoryPointMaterial } from './trajectory';
import type { PolynomialStart } from '../attractors/equation/polynomial';
export type SimulationDiagnostic = 'runaway' | 'stationary' | null;

export class AttractorSimulation {
    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly camera: SimulationCamera;
    private readonly lineMaterial: THREE.LineBasicMaterial;
    private readonly trajectoryPointMaterial: THREE.ShaderMaterial;
    private readonly headMaterial: THREE.PointsMaterial;
    private readonly particles: ParticleBuffers;
    private readonly layout: SimulationLayout;
    private readonly timing: SimulationTiming;
    private readonly graphs: TimeGraphRenderer;
    private readonly projections!: ProjectionGraphRenderer;
    private readonly coordinateGrid: CoordinateGrid;
    private readonly state: SimulationState;
    private simulationTime = 0; private readonly projectionOrigin: Vector3Tuple = [0, 0, 0];
    private readonly projectionBounds = new THREE.Box3();
    private readonly diagnosticCallback: ((value: SimulationDiagnostic) => void) | undefined;
    private frameId = 0;
    private disposed = false;

    constructor(
        private readonly host: HTMLElement,
        options: SimulationOptions,
    ) {
        this.diagnosticCallback = options.onDiagnostic;
        this.state = createSimulationState(options);

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setClearColor(0x05070a, 1);
        this.camera = new SimulationCamera(this.renderer.domElement);
        this.camera.setAutoRotate(options.autoRotate);
        this.coordinateGrid = new CoordinateGrid();
        this.coordinateGrid.setVisible(options.coordinateGrid);
        this.scene.add(this.coordinateGrid.group);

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
        this.headMaterial = new THREE.PointsMaterial({
            vertexColors: true,
            size: 6,
            sizeAttenuation: false,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        try {
            this.particles = this.createParticles();
        } catch {
            this.state.count = DEFAULT_PARTICLE_COUNT;
            this.state.tail = DEFAULT_TAIL;
            this.particles = this.createParticles();
        }
        this.particles.setPalette(
            this.state.palette,
            this.state.singleColor,
            this.state.customPalette,
        );
        this.layout = new SimulationLayout(
            host,
            this.renderer,
            this.camera,
        );
        this.layout.initialize();
        this.graphs = new TimeGraphRenderer(host, this.particles);
        this.graphs.setOptions(this.state.graphs, this.state.trajectory);
        this.graphs.resize(
            this.layout.left,
            this.layout.width,
            this.layout.height,
        );
        this.projections = new ProjectionGraphRenderer(
            host,
            this.renderer,
            this.scene,
        );
        this.projections.setOptions(this.state.projections);
        this.projections.resize(this.layout.left, this.layout.width, this.layout.height);
        this.setView(this.state.view);
        this.timing = new SimulationTiming(
            options.frameRateLimit,
            options.onFps,
        );
        this.rebuild(true);
        this.frameId = window.requestAnimationFrame(this.animate);
    }

    setAttractor(key: AttractorKey, parameters: AttractorParameters): void {
        this.state.key = key;
        this.state.parameters = { ...parameters };
        this.rebuild(true);
    }

    setCustomEquation(
        parameters: AttractorParameters,
        start: PolynomialStart,
    ): void {
        this.state.parameters = { ...parameters };
        this.state.customStart = [...start];
        this.rebuild(true);
    }

    setParameter(key: string, value: number): void {
        this.state.parameters[key] = value;
        this.rebuild(false);
    }

    setDt(value: number): void {
        this.state.dt = value;
    }

    setPalette(
        palette: PaletteSelection,
        singleColor: string,
        customPalette?: CustomPalette,
    ): void {
        this.state.palette = palette;
        this.state.singleColor = singleColor;
        this.state.customPalette = customPalette;
        this.particles.setPalette(palette, singleColor, customPalette);
        this.graphs.render();
    }

    setTrajectory(value: TrajectoryMode): void {
        this.state.trajectory = value;
        this.particles.setTrajectory(value);
        this.graphs.setOptions(this.state.graphs, value);
        this.graphs.render();
    }

    setView(value: ViewerView): void {
        this.state.view = value;
        this.timing?.resetControlElapsed();
        const graphView = value === '1d';
        const projectionView = value === '2d';
        if (graphView) {
            this.renderer.domElement.remove();
        } else if (!this.renderer.domElement.isConnected) {
            this.host.appendChild(this.renderer.domElement);
        }
        this.graphs.setActive(graphView);
        this.graphs.render();
        this.projections.setActive(projectionView);
        this.coordinateGrid.setVisible(
            value === '3d' && this.state.coordinateGrid,
        );
        if (projectionView) {
            this.projections.render(this.particles.getBounds());
        }
    }

    setGraphs(value: VisibleGraphs): void {
        this.state.graphs = { ...value };
        this.graphs.setOptions(this.state.graphs, this.state.trajectory);
        this.graphs.render();
    }

    setProjections(value: VisibleProjections): void {
        this.state.projections = { ...value };
        this.projections.setOptions(this.state.projections);
        this.projections.reset(
            this.projectionBounds,
            this.projectionOrigin,
        );
        this.projections.render(this.particles.getBounds());
    }

    setParticleCount(value: number): boolean {
        if (!this.particles.setParticleCount(value)) {
            return false;
        }
        this.state.count = value;
        return true;
    }

    setTail(value: number): boolean {
        if (!this.particles.setTail(value)) {
            return false;
        }
        this.state.tail = value;
        return true;
    }

    setAutoRotate(value: boolean): void {
        this.camera.setAutoRotate(value);
    }

    setCoordinateGrid(value: boolean): void {
        this.state.coordinateGrid = value;
        this.coordinateGrid.setVisible(value && this.state.view === '3d');
    }

    applyParameters(options: {
        attractor: AttractorKey;
        parameters: AttractorParameters;
        dt: number;
        count: number;
        tail: number;
        autoRotate: boolean;
        palette: PaletteSelection;
        coordinateGrid: boolean;
        singleColor: string;
        customPalette?: CustomPalette;
        trajectory: TrajectoryMode;
        view: ViewerView;
        graphs: VisibleGraphs;
        projections: VisibleProjections;
        customStart: PolynomialStart;
    }): boolean {
        if (!this.particles.applyCapacity(options.count, options.tail)) {
            return false;
        }
        this.state.key = options.attractor;
        this.state.parameters = { ...options.parameters };
        this.state.dt = options.dt;
        this.state.count = options.count;
        this.state.tail = options.tail;
        this.state.palette = options.palette;
        this.state.singleColor = options.singleColor;
        this.state.customPalette = options.customPalette;
        this.state.trajectory = options.trajectory;
        this.state.view = options.view;
        this.state.graphs = { ...options.graphs };
        this.state.projections = { ...options.projections };
        this.state.customStart = [...options.customStart];
        this.state.coordinateGrid = options.coordinateGrid;
        this.camera.setAutoRotate(options.autoRotate);
        this.coordinateGrid.setVisible(
            options.coordinateGrid && options.view === '3d',
        );
        this.timing.reset();
        this.particles.configure({
            count: options.count,
            tail: options.tail,
            palette: options.palette,
            singleColor: options.singleColor,
            customPalette: options.customPalette,
            trajectory: options.trajectory,
        });
        this.rebuild(true);
        this.setView(options.view);
        this.setGraphs(options.graphs);
        this.setProjections(options.projections);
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
            this.timing.resetSimulationElapsed();
        }
        this.state.paused = value;
    }

    setFrameRateLimit(value: number): void {
        this.timing.setFrameRateLimit(value);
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
        this.layout.dispose();
        this.graphs.dispose();
        this.projections.dispose();
        this.camera.dispose();
        this.coordinateGrid.dispose();
        this.particles.dispose();
        this.lineMaterial.dispose();
        this.trajectoryPointMaterial.dispose();
        this.headMaterial.dispose();
        this.renderer.dispose();
        this.renderer.domElement.remove();
    }

    private createParticles(): ParticleBuffers {
        return new ParticleBuffers(
            this.scene,
            this.headMaterial,
            this.lineMaterial,
            this.trajectoryPointMaterial,
            {
                count: this.state.count,
                tail: this.state.tail,
                palette: this.state.palette,
                singleColor: this.state.singleColor,
                customPalette: this.state.customPalette,
                trajectory: this.state.trajectory,
            },
        );
    }

    // Полная перестройка: выходим на аттрактор транзитом, частицы стартуют рядом
    private rebuild(fit: boolean): void {
        this.simulationTime = 0;
        this.graphs.reset();
        const definition = ATTRACTORS[this.state.key];
        const step = this.state.dt;
        const start = this.startPoint();
        const state: Vector3Tuple = [
            start[0],
            start[1],
            start[2],
        ];
        const transitCount = Math.min(12000, Math.max(400, Math.round(40 / step)));
        let runaway = false;

        for (let index = 0; index < transitCount; index++) {
            rk4(state, definition.derivative, this.state.parameters, step);
            if (!isStateValid(state)
                || !isStateRenderable(state, start)
            ) {
                runaway = true;
                copyState(state, start);
            }
        }
        const derivative: Vector3Tuple = [0, 0, 0];
        definition.derivative(
            state[0],
            state[1],
            state[2],
            this.state.parameters,
            derivative,
        );
        const stationary = (
            Math.abs(derivative[0])
            + Math.abs(derivative[1])
            + Math.abs(derivative[2])
        ) < 1e-10;
        this.onDiagnostic?.(
            this.state.key === 'custom'
                ? runaway ? 'runaway' : stationary ? 'stationary' : null
                : null,
        );
        this.projectionOrigin[0] = state[0];
        this.projectionOrigin[1] = state[1];
        this.projectionOrigin[2] = state[2];
        let trajectoryBounds: THREE.Box3;
        if (fit) {
            this.coordinateGrid.setOrigin(state);
            this.particles.setRenderOrigin(state);
            trajectoryBounds = this.camera.fit(
                state,
                definition,
                this.state.parameters,
                step,
            );
            this.coordinateGrid.update(trajectoryBounds);
            if (this.state.coordinateGrid) {
                this.camera.fit(
                    state,
                    definition,
                    this.state.parameters,
                    step,
                    this.coordinateGrid.expandedBounds,
                );
            }
        } else {
            this.coordinateGrid.setOrigin(state);
            this.particles.setRenderOrigin(state);
            trajectoryBounds = this.camera.measure(
                state,
                definition,
                this.state.parameters,
                step,
            );
            this.coordinateGrid.update(trajectoryBounds);
        }
        this.particles.rebuild(state);
        this.projectionBounds.copy(trajectoryBounds);
        this.projections.reset(trajectoryBounds, this.projectionOrigin);
    }

    private startPoint(): PolynomialStart {
        const source = this.state.key === 'custom'
            ? this.state.customStart
            : ATTRACTORS[this.state.key].start;
        return [...source];
    }

    private readonly animate = (frameTime: number): void => {
        if (this.disposed) {
            return;
        }
        this.frameId = window.requestAnimationFrame(this.animate);
        const resized = this.layout.resizePending;
        if (resized) {
            this.layout.resize();
            this.graphs.resize(
                this.layout.left,
                this.layout.width,
                this.layout.height,
            );
            this.projections.resize(
                this.layout.left,
                this.layout.width,
                this.layout.height,
            );
        }
        if (!this.timing.beginFrame(frameTime, this.state.paused, resized)) {
            return;
        }

        if (!this.state.paused) {
            const definition = ATTRACTORS[this.state.key];
            const steps = this.timing.consumeSteps();
            const runaway = this.particles.advance(
                steps,
                definition.derivative,
                this.state.parameters,
                this.state.dt,
                this.simulationTime,
            );
            this.simulationTime += steps * this.state.dt;
            if (runaway && this.state.key === 'custom') {
                this.onDiagnostic('runaway');
            }
        }

        const controlElapsed = this.timing.consumeControlElapsed();
        if (this.state.view === '1d') {
            this.graphs.render();
        } else if (this.state.view === '2d') {
            this.projections.render(this.particles.getBounds());
        } else {
            this.camera.update(controlElapsed);
            this.coordinateGrid.updateOrientation(
                this.camera.camera,
                this.renderer.domElement.clientWidth,
                this.renderer.domElement.clientHeight,
            );
            this.renderer.render(this.scene, this.camera.camera);
        }
        this.timing.markRendered();
    };

    private readonly onDiagnostic = (value: SimulationDiagnostic): void => {
        this.diagnosticCallback?.(value);
    };
}
