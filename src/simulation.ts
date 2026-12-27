import * as THREE from 'three';
import { ATTRACTORS } from './attractors';
import type {
    AttractorKey,
    AttractorParameters,
} from './attractors';
import { copyState, isStateValid, rk4 } from './math';
import type { Vector3Tuple } from './math';
import type { CustomPalette, PaletteSelection } from './palettes';
import { DEFAULT_PARTICLE_COUNT, DEFAULT_TAIL } from './parameters';
import type {
    TrajectoryMode,
    ViewerView,
    VisibleGraphs,
} from './parameters';
import { SimulationCamera } from './simulationCamera';
import { SimulationLayout } from './simulationLayout';
import { ParticleBuffers } from './simulationParticles';
import { SimulationTiming } from './simulationTiming';
import { TimeGraphRenderer } from './views/timeGraphs';
import { createTrajectoryPointMaterial } from './trajectoryRendering';

interface SimulationState {
    key: AttractorKey;
    parameters: AttractorParameters;
    dt: number;
    count: number;
    tail: number;
    paused: boolean;
    palette: PaletteSelection;
    singleColor: string;
    customPalette?: CustomPalette;
    trajectory: TrajectoryMode;
    view: ViewerView;
    graphs: VisibleGraphs;
}

export interface SimulationOptions {
    attractor: AttractorKey;
    parameters: AttractorParameters;
    dt: number;
    count: number;
    tail: number;
    paused: boolean;
    autoRotate: boolean;
    palette: PaletteSelection;
    singleColor: string;
    customPalette?: CustomPalette;
    trajectory: TrajectoryMode;
    view: ViewerView;
    graphs: VisibleGraphs;
    frameRateLimit: number;
    onFps: (fps: string) => void;
}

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
    private readonly state: SimulationState;
    private simulationTime = 0;
    private frameId = 0;
    private disposed = false;

    constructor(
        private readonly host: HTMLElement,
        options: SimulationOptions,
    ) {
        this.state = {
            key: options.attractor,
            parameters: { ...options.parameters },
            dt: options.dt,
            count: options.count,
            tail: options.tail,
            paused: options.paused,
            palette: options.palette,
            singleColor: options.singleColor,
            customPalette: options.customPalette,
            trajectory: options.trajectory,
            view: options.view,
            graphs: { ...options.graphs },
        };

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setClearColor(0x05070a, 1);
        this.camera = new SimulationCamera(this.renderer.domElement);
        this.camera.setAutoRotate(options.autoRotate);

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
        const graphView = value === '1d';
        if (graphView) {
            this.renderer.domElement.remove();
        } else if (!this.renderer.domElement.isConnected) {
            this.host.appendChild(this.renderer.domElement);
        }
        this.graphs.setActive(graphView);
        this.graphs.render();
    }

    setGraphs(value: VisibleGraphs): void {
        this.state.graphs = { ...value };
        this.graphs.setOptions(this.state.graphs, this.state.trajectory);
        this.graphs.render();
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

    applyParameters(options: {
        attractor: AttractorKey;
        parameters: AttractorParameters;
        dt: number;
        count: number;
        tail: number;
        autoRotate: boolean;
        palette: PaletteSelection;
        singleColor: string;
        customPalette?: CustomPalette;
        trajectory: TrajectoryMode;
        view: ViewerView;
        graphs: VisibleGraphs;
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
        this.camera.setAutoRotate(options.autoRotate);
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
        this.camera.dispose();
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
            this.camera.fit(
                state,
                definition,
                this.state.parameters,
                step,
            );
        }
        this.particles.rebuild(state);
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
        }
        if (!this.timing.beginFrame(frameTime, this.state.paused, resized)) {
            return;
        }

        if (!this.state.paused) {
            const definition = ATTRACTORS[this.state.key];
            const steps = this.timing.consumeSteps();
            this.particles.advance(
                steps,
                definition.derivative,
                this.state.parameters,
                this.state.dt,
                this.simulationTime,
            );
            this.simulationTime += steps * this.state.dt;
        }

        const controlElapsed = this.timing.consumeControlElapsed();
        if (this.state.view === '1d') {
            this.graphs.render();
        } else {
            this.camera.update(controlElapsed);
            this.renderer.render(this.scene, this.camera.camera);
        }
        this.timing.markRendered();
    };
}
