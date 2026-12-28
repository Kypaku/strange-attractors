import * as THREE from 'three';
import { ATTRACTORS } from '../attractors/definitions';
import type {
    AttractorKey,
    AttractorParameters,
} from '../attractors/definitions';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import { DEFAULT_PARTICLE_COUNT, DEFAULT_TAIL } from '../parameters/schema';
import type {
    TrajectoryMode,
    ViewerView,
    RenderAxes,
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
import { createParticleBuffers } from './particleFactory';
import { createStillRenderSource } from './renderSnapshot';
import { rebuildSimulation } from './rebuild';
import { applyViewMode } from './helpers/viewMode';
import { disposeSimulation } from './helpers/disposal';
import { SimulationTiming } from './timing';
import { TimeGraphRenderer } from '../views/time';
import { ProjectionGraphRenderer } from '../views/projection';
import { createTrajectoryPointMaterial } from './trajectory';
import type { PolynomialStart } from '../attractors/equation/polynomial';
import { customDimensions } from '../attractors/equation/polynomial';
import type { StillRenderSource } from '../render/stillTypes';
import { axisNames, projectedCoordinate } from './helpers/axes';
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
    private simulationTime = 0;
    private readonly projectionOrigin: number[] = [0, 0, 0];
    private readonly projectionBounds = new THREE.Box3();
    private readonly diagnosticCallback: ((value: SimulationDiagnostic) => void) | undefined;
    private frameId = 0;
    private disposed = false;
    private renderSuspended = false;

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
            this.particles = this.createParticleBuffers();
        } catch {
            this.state.count = DEFAULT_PARTICLE_COUNT;
            this.state.tail = DEFAULT_TAIL;
            this.particles = this.createParticleBuffers();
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
            this.particles,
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
        this.state.dimensions = key === 'custom'
            ? customDimensions(parameters)
            : ATTRACTORS[key].dimensions;
        this.state.axes = this.state.axes.map((axis, index) =>
            axis < this.state.dimensions ? axis : index,
        ) as RenderAxes;
        this.state.parameters = { ...parameters };
        this.particles.setDimensions(this.state.dimensions, this.state.axes);
        this.rebuild(true);
    }

    setCustomEquation(
        parameters: AttractorParameters,
        start: PolynomialStart,
        dimensions = start.length,
    ): void {
        this.state.dimensions = dimensions;
        this.state.parameters = { ...parameters };
        this.state.customStart = [...start];
        this.particles.setDimensions(dimensions, this.state.axes);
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
        applyViewMode(value, {
            host: this.host,
            renderer: this.renderer,
            graphs: this.graphs,
            projections: this.projections,
            coordinateGrid: this.coordinateGrid,
            particles: this.particles,
            coordinateGridEnabled: this.state.coordinateGrid,
        });
    }

    setGraphs(value: VisibleGraphs): void {
        this.state.graphs = [...value];
        this.graphs.setOptions(this.state.graphs, this.state.trajectory);
        this.graphs.render();
    }

    setProjections(value: VisibleProjections): void {
        this.state.projections = value.map(
            (pair) => [pair[0], pair[1]],
        );
        this.projections.setOptions(this.state.projections);
        this.projections.reset(this.projectionOrigin, this.projectionBounds);
        this.projections.render();
    }

    setAxes(value: RenderAxes): void {
        this.state.axes = [value[0], value[1], value[2]];
        this.particles.setAxes(this.state.axes);
        this.coordinateGrid.setAxisNames(axisNames(this.state.axes));
        this.coordinateGrid.setOrigin([
            projectedCoordinate(this.projectionOrigin, this.state.axes[0]),
            projectedCoordinate(this.projectionOrigin, this.state.axes[1]),
            projectedCoordinate(this.projectionOrigin, this.state.axes[2]),
        ]);
        const definition = ATTRACTORS[this.state.key];
        const bounds = this.camera.fit(
            this.projectionOrigin,
            definition,
            this.state.parameters,
            this.state.dt,
            this.state.axes,
            this.particles.getBounds(),
        );
        this.coordinateGrid.update(bounds);
        if (this.state.coordinateGrid) {
            this.camera.fit(
                this.projectionOrigin,
                definition,
                this.state.parameters,
                this.state.dt,
                this.state.axes,
                this.coordinateGrid.expandedBounds,
            );
        }
        this.projectionBounds.copy(this.particles.getBounds());
        this.projections.reset(this.projectionOrigin, this.projectionBounds);
        this.projections.render();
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
        dimensions: number;
        axes: RenderAxes;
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
        if (
            !this.particles.setDimensions(options.dimensions, options.axes)
            || !this.particles.applyCapacity(options.count, options.tail)
        ) {
            return false;
        }
        this.state.key = options.attractor;
        this.state.dimensions = options.dimensions;
        this.state.axes = [
            options.axes[0],
            options.axes[1],
            options.axes[2],
        ];
        this.state.parameters = { ...options.parameters };
        this.state.dt = options.dt;
        this.state.count = options.count;
        this.state.tail = options.tail;
        this.state.palette = options.palette;
        this.state.singleColor = options.singleColor;
        this.state.customPalette = options.customPalette;
        this.state.trajectory = options.trajectory;
        this.state.view = options.view;
        this.state.graphs = [...options.graphs];
        this.state.projections = options.projections.map(
            (pair) => [pair[0], pair[1]],
        );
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
            dimensions: options.dimensions,
            axes: options.axes,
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

    setRenderSuspended(value: boolean): void {
        if (this.renderSuspended === value) return;
        this.renderSuspended = value;
        this.timing.reset();
    }

    getStillRenderSource(): StillRenderSource {
        return createStillRenderSource(
            this.state,
            this.camera,
            this.layout,
            this.projectionOrigin,
            this.state.axes,
        );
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
        disposeSimulation({
            layout: this.layout,
            graphs: this.graphs,
            projections: this.projections,
            camera: this.camera,
            coordinateGrid: this.coordinateGrid,
            particles: this.particles,
            lineMaterial: this.lineMaterial,
            trajectoryPointMaterial: this.trajectoryPointMaterial,
            headMaterial: this.headMaterial,
        });
        this.renderer.dispose();
        this.renderer.domElement.remove();
    }

    private createParticleBuffers(): ParticleBuffers {
        return createParticleBuffers(
            this.scene,
            this.headMaterial,
            this.lineMaterial,
            this.trajectoryPointMaterial,
            this.state,
        );
    }

    private rebuild(fit: boolean): void {
        this.simulationTime = 0;
        rebuildSimulation({
            state: this.state,
            graphs: this.graphs,
            camera: this.camera,
            particles: this.particles,
            coordinateGrid: this.coordinateGrid,
            projections: this.projections,
            projectionOrigin: this.projectionOrigin,
            projectionBounds: this.projectionBounds,
            fit,
            onDiagnostic: this.onDiagnostic,
        });
    }

    private readonly animate = (frameTime: number): void => {
        if (this.disposed) {
            return;
        }
        this.frameId = window.requestAnimationFrame(this.animate);
        if (this.renderSuspended) {
            return;
        }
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
