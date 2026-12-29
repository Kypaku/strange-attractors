import * as THREE from 'three';
import { ATTRACTORS } from '../attractors/definitions';
import {
    copyState,
    isStateRenderable,
    isStateValid,
    rk4,
} from '../attractors/integration';
import type { CoordinateGrid } from '../render/coordinateGrid';
import type { SimulationState } from '../render/state';
import type { ProjectionGraphRenderer } from '../views/projection';
import type { TimeGraphRenderer } from '../views/time';
import type { SimulationCamera } from './camera';
import type { SimulationDiagnostic } from './engine';
import type { ParticleBuffers } from './particles';
import { axisNames, projectedCoordinate } from './helpers/axes';

interface RebuildContext {
    state: SimulationState;
    graphs: TimeGraphRenderer;
    camera: SimulationCamera;
    particles: ParticleBuffers;
    coordinateGrid: CoordinateGrid;
    projections: ProjectionGraphRenderer;
    projectionOrigin: number[];
    projectionBounds: THREE.Box3;
    fit: boolean | 'settled';
    onDiagnostic: (value: SimulationDiagnostic) => void;
}

// Полная перестройка: выходим на аттрактор транзитом, частицы стартуют рядом
export function rebuildSimulation(context: RebuildContext): void {
    const { state } = context;
    context.graphs.reset();
    const definition = ATTRACTORS[state.key];
    const step = state.dt;
    const source = state.key === 'custom'
        ? state.customStart
        : definition.start;
    const start = Array.from(
        { length: state.dimensions },
        (_, index) => source[index] ?? 0,
    );
    const transitCount = Math.min(12000, Math.max(400, Math.round(40 / step)));
    let runaway = false;
    for (let index = 0; index < transitCount; index++) {
        rk4(start, definition.derivative, state.parameters, step);
        if (!isStateValid(start) || !isStateRenderable(start, source)) {
            runaway = true;
            copyState(start, source);
        }
    }
    const derivative = Array(state.dimensions).fill(0);
    definition.derivative(start, state.parameters, derivative);
    let derivativeMagnitude = 0;
    for (let index = 0; index < derivative.length; index++) {
        derivativeMagnitude += Math.abs(derivative[index]);
    }
    const stationary = derivativeMagnitude < 1e-10;
    context.onDiagnostic(
        state.key === 'custom'
            ? runaway ? 'runaway' : stationary ? 'stationary' : null
            : null,
    );
    context.projectionOrigin.length = start.length;
    copyState(context.projectionOrigin, start);
    let bounds: THREE.Box3;
    context.coordinateGrid.setAxisNames(axisNames(state.axes));
    context.coordinateGrid.setOrigin([
        projectedCoordinate(start, state.axes[0]),
        projectedCoordinate(start, state.axes[1]),
        projectedCoordinate(start, state.axes[2]),
    ]);
    context.particles.setRenderOrigin(start);
    if (context.fit) {
        const fitCamera = context.fit === 'settled'
            ? context.camera.fitSettled.bind(context.camera)
            : context.camera.fit.bind(context.camera);
        bounds = fitCamera(start, definition, state.parameters, step, state.axes);
        context.coordinateGrid.update(bounds);
        if (state.coordinateGrid) {
            fitCamera(
                start,
                definition,
                state.parameters,
                step,
                state.axes,
                context.coordinateGrid.expandedBounds,
            );
        }
    } else {
        bounds = context.camera.measure(
            start,
            definition,
            state.parameters,
            step,
            state.axes,
        );
        context.coordinateGrid.update(bounds);
    }
    context.particles.rebuild(start);
    context.projectionBounds.copy(bounds);
    context.projections.reset(
        context.projectionOrigin,
        context.projectionBounds,
    );
}
