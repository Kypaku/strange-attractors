import type { SimulationState } from '../render/state';
import type { StillRenderSource } from '../render/stillTypes';
import type { SimulationCamera } from './camera';
import type { SimulationLayout } from './layout';
import type { RenderAxes } from '../parameters/schema';
import type { ParticleBuffers } from './particles';

export function createStillRenderSource(
    state: SimulationState,
    camera: SimulationCamera,
    layout: SimulationLayout,
    origin: readonly number[],
    axes: RenderAxes,
    particles: ParticleBuffers,
): StillRenderSource {
    const starts = Array.from(
        { length: state.count },
        (_, index) => Array.from(
            { length: state.dimensions },
            (_, coordinate) => (origin[coordinate] ?? 0)
                + (
                    coordinate === 0
                        ? 0.8
                        : coordinate === 1
                            ? 1
                            : coordinate === 2
                                ? 0.6
                                : 0.5 + (coordinate % 3) * 0.1
                ) * index * 0.004,
        ),
    );
    const position = camera.camera.position;
    const up = camera.camera.up;
    const target = camera.target;
    return {
        attractor: state.key,
        parameters: { ...state.parameters },
        dt: state.dt,
        dimensions: state.dimensions,
        axes: [axes[0], axes[1], axes[2]],
        origin: Array.from(origin),
        starts,
        camera: {
            fov: camera.camera.fov,
            near: camera.camera.near,
            far: camera.camera.far,
            position: [position.x, position.y, position.z],
            target: [target.x, target.y, target.z],
            up: [up.x, up.y, up.z],
            fittedCenter: [
                camera.fitCenter.x,
                camera.fitCenter.y,
                camera.fitCenter.z,
            ],
            fittedRadius: camera.fitRadius,
            fittedPoints: camera.fitPoints,
            adjusted: camera.wasAdjusted,
        },
        palette: state.palette,
        singleColor: state.singleColor,
        customPalette: state.customPalette
            ? {
                ...state.customPalette,
                colors: [...state.customPalette.colors],
            }
            : undefined,
        windowWidth: layout.width,
        windowHeight: layout.height,
        movingParticles: particles.getMovingParticles(),
    };
}
