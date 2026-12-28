import type { AttractorKey, AttractorParameters } from '../attractors/definitions';
import type { PolynomialStart } from '../attractors/equation/polynomial';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';
import type { TrajectoryMode } from '../parameters/schema';
import type { RenderAxes } from '../parameters/schema';

export type StillSizePreset = 'window' | '1080p' | '4k' | 'square' | 'custom';

export interface StillRenderSettings {
    sizePreset: StillSizePreset;
    width: number;
    height: number;
    particles: number;
    pointsPerParticle: number;
    trajectory: TrajectoryMode;
    heads: boolean;
    brightness: number;
}

export interface StillCameraSnapshot {
    fov: number;
    near: number;
    far: number;
    position: [number, number, number];
    target: [number, number, number];
    up: [number, number, number];
    fittedCenter: [number, number, number];
    fittedRadius: number;
    fittedPoints: Float64Array;
    adjusted: boolean;
}

export interface StillRenderSource {
    attractor: AttractorKey;
    parameters: AttractorParameters;
    dt: number;
    dimensions: number;
    axes: RenderAxes;
    origin: PolynomialStart;
    starts: PolynomialStart[];
    camera: StillCameraSnapshot;
    palette: PaletteSelection;
    singleColor: string;
    customPalette?: CustomPalette;
    windowWidth: number;
    windowHeight: number;
    movingParticles: Array<{
        state: number[];
        points: Float32Array;
    }>;
}

export interface StillRenderProgress {
    percent: number;
    elapsedMs: number;
}

export class StillRenderCancelled extends Error {
    constructor() {
        super('Рендер отменён');
    }
}
