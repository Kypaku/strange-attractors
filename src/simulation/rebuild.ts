import * as THREE from 'three';
import { ATTRACTORS } from '../attractors/definitions';
import {
    copyState,
    isStateRenderable,
    isStateValid,
    rk4,
} from '../attractors/integration';
import type { Vector3Tuple } from '../attractors/integration';
import type { CoordinateGrid } from '../render/coordinateGrid';
import type { SimulationState } from '../render/state';
import type { ProjectionGraphRenderer } from '../views/projection';
import type { TimeGraphRenderer } from '../views/time';
import type { SimulationCamera } from './camera';
import type { SimulationDiagnostic } from './engine';
import type { ParticleBuffers } from './particles';

interface RebuildContext {
    state: SimulationState;
    graphs: TimeGraphRenderer;
    camera: SimulationCamera;
    particles: ParticleBuffers;
    coordinateGrid: CoordinateGrid;
    projections: ProjectionGraphRenderer;
    projectionOrigin: Vector3Tuple;
    projectionBounds: THREE.Box3;
    fit: boolean;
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
    const start: Vector3Tuple = [source[0], source[1], source[2]];
    const transitCount = Math.min(12000, Math.max(400, Math.round(40 / step)));
    let runaway = false;
    for (let index = 0; index < transitCount; index++) {
        rk4(start, definition.derivative, state.parameters, step);
        if (!isStateValid(start) || !isStateRenderable(start, source)) {
            runaway = true;
            copyState(start, source);
        }
    }
    const derivative: Vector3Tuple = [0, 0, 0];
    definition.derivative(start[0], start[1], start[2], state.parameters, derivative);
    const stationary = (
        Math.abs(derivative[0])
        + Math.abs(derivative[1])
        + Math.abs(derivative[2])
    ) < 1e-10;
    context.onDiagnostic(
        state.key === 'custom'
            ? runaway ? 'runaway' : stationary ? 'stationary' : null
            : null,
    );
    copyState(context.projectionOrigin, start);
    let bounds: THREE.Box3;
    context.coordinateGrid.setOrigin(start);
    context.particles.setRenderOrigin(start);
    if (context.fit) {
        bounds = context.camera.fit(
            start,
            definition,
            state.parameters,
            step,
        );
        context.coordinateGrid.update(bounds);
        if (state.coordinateGrid) {
            context.camera.fit(
                start,
                definition,
                state.parameters,
                step,
                context.coordinateGrid.expandedBounds,
            );
        }
    } else {
        bounds = context.camera.measure(
            start,
            definition,
            state.parameters,
            step,
        );
        context.coordinateGrid.update(bounds);
    }
    context.particles.rebuild(start);
    context.projectionBounds.copy(bounds);
    context.projections.reset(bounds, context.projectionOrigin);
}
