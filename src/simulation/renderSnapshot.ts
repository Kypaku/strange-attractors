import type { SimulationState } from '../render/state';
import type { StillRenderSource } from '../render/stillTypes';
import type { SimulationCamera } from './camera';
import type { SimulationLayout } from './layout';

export function createStillRenderSource(
    state: SimulationState,
    camera: SimulationCamera,
    layout: SimulationLayout,
    origin: readonly number[],
): StillRenderSource {
    const starts = Array.from(
        { length: state.count },
        (_, index) => [
            origin[0] + 0.8 * index * 0.004,
            origin[1] + index * 0.004,
            origin[2] + 0.6 * index * 0.004,
        ] as [number, number, number],
    );
    const position = camera.camera.position;
    const up = camera.camera.up;
    const target = camera.target;
    return {
        attractor: state.key,
        parameters: { ...state.parameters },
        dt: state.dt,
        origin: [origin[0], origin[1], origin[2]],
        starts,
        camera: {
            fov: camera.camera.fov,
            near: camera.camera.near,
            far: camera.camera.far,
            position: [position.x, position.y, position.z],
            target: [target.x, target.y, target.z],
            up: [up.x, up.y, up.z],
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
    };
}
