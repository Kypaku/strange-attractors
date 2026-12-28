interface Disposable {
    dispose(): void;
}

export interface SimulationDisposables {
    layout: Disposable;
    graphs: Disposable;
    projections: Disposable;
    camera: Disposable;
    coordinateGrid: Disposable;
    particles: Disposable;
    lineMaterial: Disposable;
    trajectoryPointMaterial: Disposable;
    headMaterial: Disposable;
}

export function disposeSimulation(value: SimulationDisposables): void {
    value.layout.dispose();
    value.graphs.dispose();
    value.projections.dispose();
    value.camera.dispose();
    value.coordinateGrid.dispose();
    value.particles.dispose();
    value.lineMaterial.dispose();
    value.trajectoryPointMaterial.dispose();
    value.headMaterial.dispose();
}
