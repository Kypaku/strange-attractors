import * as THREE from 'three';
import type { CoordinateGrid } from '../../render/coordinateGrid';
import type { ViewerView } from '../../parameters/schema';
import type { ProjectionGraphRenderer } from '../../views/projection';
import type { TimeGraphRenderer } from '../../views/time';
import type { ParticleBuffers } from '../particles';

interface ViewModeContext {
    host: HTMLElement;
    renderer: THREE.WebGLRenderer;
    graphs: TimeGraphRenderer;
    projections: ProjectionGraphRenderer;
    coordinateGrid: CoordinateGrid;
    particles: ParticleBuffers;
    coordinateGridEnabled: boolean;
}

export function applyViewMode(
    value: ViewerView,
    context: ViewModeContext,
): void {
    const graphView = value === '1d';
    const projectionView = value === '2d';
    if (graphView) {
        context.renderer.domElement.remove();
    } else if (!context.renderer.domElement.isConnected) {
        context.host.appendChild(context.renderer.domElement);
    }
    context.graphs.setActive(graphView);
    context.graphs.render();
    context.projections.setActive(projectionView);
    context.coordinateGrid.setVisible(
        value === '3d' && context.coordinateGridEnabled,
    );
    if (projectionView) {
        context.projections.render(context.particles.getBounds());
    }
}
