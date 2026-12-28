import { ATTRACTORS } from '../attractors/definitions';
import { DensityCanvas } from '../render/helpers/densityCanvas';
import type { DensityChunk } from '../render/helpers/densityCanvas';
import type { TemporalFitSample } from '../render/helpers/frameCamera';
import {
    STILL_CHUNK_POINTS,
    StillIntegrator,
} from '../render/stillIntegration';
import type { StillRenderSource } from '../render/stillTypes';
import { MovingParticles } from './movingParticles';
import {
    animationParametersAt,
    parameterFrameProgress,
} from './parameters/changes';
import {
    integrateWholeAttractor,
} from './parameters/wholeAttractor';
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
const FIT_SAMPLES = 49;
const EXPOSURE_SAMPLES = 5;

export class AnimationFrameRenderer {
    private readonly drawing: DensityCanvas;
    private readonly wholeChunks: DensityChunk[] = [];
    private readonly moving?: MovingParticles;
    private reference = 0.01;
    private prepared = false;
    private cancelled = false;
    private invalidMoment: number | null = null;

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
        if (!this.parameterAnimation().changes.length) {
            await this.prepareUnchanged(onProgress);
            return;
        }
        if (this.settings.content === 'particles') {
            const initialSource = {
                ...this.source,
                parameters: this.parametersAt(0),
            };
            await this.moving!.prepare(
                initialSource,
                (index) => this.drawing.particleRgb(index),
            );
            await this.prepareFit(onProgress);
        } else {
            await this.prepareChangingWhole(onProgress);
        }
        throwIfCancelled(this.cancelled);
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
                (step) => {
                    const durationSteps = motionStepsAt(
                        this.settings.duration,
                        this.settings.speed,
                    );
                    return this.parametersAt(
                        parameterFrameProgress(step, durationSteps),
                    );
                },
            );
            if (this.moving.invalid && this.invalidMoment === null) {
                this.invalidMoment = time;
            }
        }
        this.drawing.beginFrame();
        let chunks = this.moving ? this.moving.chunks() : this.wholeChunks;
        if (
            !this.moving
            && this.parameterAnimation().changes.length > 0
        ) {
            const whole = await integrateWholeAttractor(
                this.source,
                this.parametersAt(this.frameProgress(frame)),
                this.settings,
                index => this.drawing.particleRgb(index),
                () => this.cancelled,
            );
            chunks = whole.chunks;
            if (
                (whole.invalidRatio > 0.8 || whole.pointSpan < 1e-6)
                && this.invalidMoment === null
            ) {
                this.invalidMoment = time;
            }
        }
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
            this.prepared || frame > 0
                || this.parameterAnimation().changes.length > 0
                ? this.reference
                : undefined,
        );
        onProgress?.(frame);
    }

    takeInvalidMoment(): number | null {
        return this.invalidMoment;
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

    private async prepareUnchanged(
        onProgress?: (percent: number) => void,
    ): Promise<void> {
        if (this.settings.content === 'particles') {
            await this.moving!.prepare(
                this.source,
                index => this.drawing.particleRgb(index),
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

    private async prepareFit(
        onProgress?: (percent: number) => void,
    ): Promise<void> {
        const fit: TemporalFitSample[] = [];
        const moving = this.moving
            ? new MovingParticles(
                this.source,
                this.settings,
                () => this.cancelled,
            )
            : undefined;
        if (moving) {
            const initialSource = {
                ...this.source,
                parameters: this.parametersAt(0),
            };
            await moving.prepare(
                initialSource,
                index => this.drawing.particleRgb(index),
            );
        }
        for (let sample = 0; sample < FIT_SAMPLES; sample++) {
            const progress = sample / (FIT_SAMPLES - 1);
            const previous = Math.max(0, (sample - 1) / (FIT_SAMPLES - 1));
            const next = Math.min(1, (sample + 1) / (FIT_SAMPLES - 1));
            let chunks: DensityChunk[];
            if (moving) {
                await moving.advanceTo(
                    this.source,
                    motionStepsAt(
                        progress * this.settings.duration,
                        this.settings.speed,
                    ),
                    step => this.parametersAt(parameterFrameProgress(
                        step,
                        motionStepsAt(
                            this.settings.duration,
                            this.settings.speed,
                        ),
                    )),
                );
                chunks = moving.chunks();
                chunks.push({
                    points: moving.heads(),
                    colors: new Float32Array(moving.heads().length),
                    length: this.settings.particles,
                });
            } else {
                const whole = await integrateWholeAttractor(
                    this.source,
                    this.parametersAt(progress),
                    this.settings,
                    index => this.drawing.particleRgb(index),
                    () => this.cancelled,
                );
                chunks = whole.chunks;
            }
            const turns = [previous, progress, next].map(
                value => cameraTurnsAt(
                    value * this.settings.duration,
                    this.settings,
                ),
            );
            fit.push({
                chunks: [this.drawing.sampleCameraFitChunks(chunks, turns)],
                turns,
            });
            onProgress?.(Math.round((sample + 1) / FIT_SAMPLES * 60));
        }
        this.drawing.fitCameraToTemporalSamples(fit);
        if (this.moving) {
            onProgress?.(100);
        }
    }

    private async prepareChangingWhole(
        onProgress?: (percent: number) => void,
    ): Promise<void> {
        await this.prepareFit(onProgress);
        const references: number[] = [];
        this.drawing.setCameraTurns(0);
        for (let sample = 0; sample < EXPOSURE_SAMPLES; sample++) {
            const whole = await integrateWholeAttractor(
                this.source,
                this.parametersAt(sample / (EXPOSURE_SAMPLES - 1)),
                this.settings,
                index => this.drawing.particleRgb(index),
                () => this.cancelled,
            );
            await this.drawChunks(whole.chunks);
            references.push(await this.drawing.endFrame());
            onProgress?.(60 + Math.round((sample + 1) / EXPOSURE_SAMPLES * 40));
        }
        this.reference = Math.max(...references, 0.01);
    }

    private async drawChunks(chunks: DensityChunk[]): Promise<void> {
        this.drawing.beginFrame();
        for (const chunk of chunks) {
            throwIfCancelled(this.cancelled);
            this.drawing.draw(chunk);
            await yieldToBrowser();
        }
    }

    private parameterAnimation() {
        return this.settings.parameterAnimations[this.source.attractor];
    }

    private parametersAt(progress: number) {
        return animationParametersAt(
            this.source.parameters,
            this.parameterAnimation(),
            progress,
        );
    }

    private frameProgress(frame: number): number {
        return parameterFrameProgress(
            frame,
            animationFrameCount(this.settings.duration, this.settings.fps),
        );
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
