import { ATTRACTORS } from '../attractors/definitions';
import { StillIntegrator } from './stillIntegration';
import { DensityCanvas } from './helpers/densityCanvas';
import {
    StillRenderCancelled,
    type StillRenderProgress,
    type StillRenderSource,
    type StillRenderSettings,
} from './stillTypes';

const CHUNK_DELAY = 0;

export class StillRenderer {
    private readonly drawing: DensityCanvas;
    private readonly started = performance.now();
    private cancelled = false;
    private disposed = false;

    constructor(
        private readonly source: StillRenderSource,
        width: number,
        height: number,
        private readonly settings: StillRenderSettings,
    ) {
        this.drawing = new DensityCanvas(source, width, height, settings);
    }

    get canvas(): HTMLCanvasElement {
        return this.drawing.canvas;
    }

    cancel(): void {
        this.cancelled = true;
    }

    async render(
        onProgress: (progress: StillRenderProgress) => void,
    ): Promise<void> {
        const definition = ATTRACTORS[this.source.attractor];
        const integrator = new StillIntegrator(
            this.source,
            this.settings.particles,
            this.settings.pointsPerParticle,
            definition.derivative,
        );
        const colors = Array.from({ length: this.settings.particles }, (_, index) =>
            this.colorValue(index),
        );
        const colorAt = (index: number): [number, number, number] => colors[index];
        this.drawing.beginFrame();
        while (!integrator.done) {
            this.throwIfCancelled();
            const chunk = integrator.next(this.source, colorAt);
            if (chunk === null || chunk.length === 0) {
                await this.yieldFrame();
                continue;
            }
            this.drawing.draw(chunk);
            onProgress({
                percent: integrator.progress * 95,
                elapsedMs: performance.now() - this.started,
            });
            await this.yieldFrame();
        }
        if (this.settings.heads) {
            this.drawing.drawHeads(integrator.heads);
        }
        this.throwIfCancelled();
        await this.drawing.endFrame();
        onProgress({ percent: 100, elapsedMs: performance.now() - this.started });
    }

    setBrightness(value: number): void {
        this.drawing.setBrightness(value);
    }

    toBlob(): Promise<Blob> {
        return this.drawing.toBlob();
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.drawing.dispose();
    }

    private colorValue(index: number): [number, number, number] {
        const value = this.drawing.particleRgb(index);
        const color = Array.from(value);
        return [color[0], color[1], color[2]];
    }

    private async yieldFrame(): Promise<void> {
        await new Promise<void>((resolve) => window.setTimeout(resolve, CHUNK_DELAY));
    }

    private throwIfCancelled(): void {
        if (this.cancelled || this.disposed) {
            throw new StillRenderCancelled();
        }
    }
}
