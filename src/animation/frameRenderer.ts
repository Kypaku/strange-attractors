import { ATTRACTORS } from '../attractors/definitions';
import { DensityCanvas } from '../render/helpers/densityCanvas';
import type { DensityChunk } from '../render/helpers/densityCanvas';
import {
    STILL_CHUNK_POINTS,
    StillIntegrator,
} from '../render/stillIntegration';
import type { StillRenderSource } from '../render/stillTypes';
import { MovingParticles } from './movingParticles';
import type { AnimationSettings } from './settings';
import {
    animationFrameCount,
    cameraTurnsAt,
    frameTime,
    motionStepsAt,
} from './timeline';
import {
    AnimationCancelled,
    throwIfCancelled,
    yieldToBrowser,
} from './types';

const MAX_WORK_MS = 18;

export class AnimationFrameRenderer {
    private readonly drawing: DensityCanvas;
    private readonly wholeChunks: DensityChunk[] = [];
    private readonly moving?: MovingParticles;
    private reference = 0.01;
    private prepared = false;
    private cancelled = false;

    constructor(
        private readonly source: StillRenderSource,
        width: number,
        height: number,
        private readonly settings: AnimationSettings,
    ) {
        this.drawing = new DensityCanvas(source, width, height, {
            ...settings,
            directOutput: settings.content === 'particles',
            fitForTurns: true,
        });
        if (settings.content === 'particles') {
            this.moving = new MovingParticles(
                source,
                settings,
                () => this.cancelled,
            );
        }
    }

    get canvas(): HTMLCanvasElement {
        return this.drawing.canvas;
    }

    async prepare(
        onProgress?: (percent: number) => void,
    ): Promise<void> {
        if (this.settings.content === 'particles') {
            await this.moving!.prepare(
                this.source,
                (index) => this.drawing.particleRgb(index),
            );
            onProgress?.(100);
        } else {
            await this.prepareWhole(onProgress);
        }
        throwIfCancelled(this.cancelled);
        this.drawing.fitCameraToChunks(
            this.moving ? this.moving.chunks() : this.wholeChunks,
        );
        await this.renderFrame(0, undefined);
        this.prepared = true;
    }

    async renderFrame(
        frame: number,
        onProgress?: (frame: number) => void,
    ): Promise<void> {
        throwIfCancelled(this.cancelled);
        const time = frameTime(frame, this.settings.fps);
        this.drawing.setCameraTurns(cameraTurnsAt(time, this.settings));
        if (this.moving) {
            await this.moving.advanceTo(
                this.source,
                motionStepsAt(time, this.settings.speed),
            );
        }
        this.drawing.beginFrame();
        const chunks = this.moving
            ? this.moving.chunks()
            : this.wholeChunks;
        let workStarted = performance.now();
        for (const chunk of chunks) {
            for (const part of splitChunk(
                chunk,
                this.settings.trajectory === 'lines'
                    ? STILL_CHUNK_POINTS
                    : Number.POSITIVE_INFINITY,
            )) {
                throwIfCancelled(this.cancelled);
                this.drawing.draw(part);
                if (performance.now() - workStarted >= MAX_WORK_MS) {
                    await yieldToBrowser();
                    workStarted = performance.now();
                }
            }
        }
        if (this.moving) this.drawing.drawHeads(this.moving.heads());
        this.reference = await this.drawing.endFrame(
            this.prepared || frame > 0 ? this.reference : undefined,
        );
        onProgress?.(frame);
    }

    cancel(): void {
        this.cancelled = true;
    }

    dispose(): void {
        this.cancel();
        this.drawing.dispose();
        this.wholeChunks.length = 0;
    }

    private async prepareWhole(
        onProgress?: (percent: number) => void,
    ): Promise<void> {
        const integrator = new StillIntegrator(
            this.source,
            this.settings.particles,
            this.settings.pointsPerParticle,
            ATTRACTORS[this.source.attractor].derivative,
        );
        let lastPercent = -1;
        while (!integrator.done) {
            throwIfCancelled(this.cancelled);
            const chunk = integrator.next(
                this.source,
                (index) => this.drawing.particleRgb(index),
            );
            if (chunk && chunk.length > 0) {
                this.wholeChunks.push({
                    points: chunk.points.slice(0, chunk.length * 3),
                    colors: chunk.colors.slice(0, chunk.length * 3),
                    length: chunk.length,
                });
            }
            const percent = Math.round(integrator.progress * 100);
            if (percent !== lastPercent) {
                onProgress?.(percent);
                lastPercent = percent;
            }
            await yieldToBrowser();
        }
    }
}

function splitChunk(chunk: DensityChunk, maximum: number): DensityChunk[] {
    if (chunk.length <= maximum) return [chunk];
    const result: DensityChunk[] = [];
    for (let offset = 0; offset < chunk.length; offset += maximum) {
        const length = Math.min(maximum, chunk.length - offset);
        result.push({
            points: chunk.points.subarray(
                offset * 3,
                (offset + length) * 3,
            ),
            colors: chunk.colors.subarray(
                offset * 3,
                (offset + length) * 3,
            ),
            length,
        });
    }
    return result;
}

export function isAnimationCancellation(reason: unknown): boolean {
    return reason instanceof AnimationCancelled;
}

export function totalAnimationFrames(settings: AnimationSettings): number {
    return animationFrameCount(settings.duration, settings.fps);
}
