const STEPS_PER_SECOND = 180;
const MAX_FRAME_ELAPSED = 0.25;
const FRAME_TIME_TOLERANCE = 0.0005;

export class SimulationTiming {
    private previousFrameTime = -1;
    private frameAccumulator = 0;
    private simulationElapsed = 0;
    private controlElapsed = 0;
    private stepAccumulator = 0;
    private fpsAccumulator = 0;
    private fpsCount = 0;
    private frameInterval: number;
    private hasRendered = false;

    constructor(
        frameRateLimit: number,
        private readonly onFps: (fps: string) => void,
    ) {
        this.frameInterval = 1 / frameRateLimit;
    }

    beginFrame(
        frameTime: number,
        paused: boolean,
        resized: boolean,
    ): boolean {
        const elapsed = this.previousFrameTime < 0
            ? 0
            : Math.max(0, (frameTime - this.previousFrameTime) / 1000);
        this.previousFrameTime = frameTime;
        const activeElapsed = Math.min(elapsed, MAX_FRAME_ELAPSED);
        this.frameAccumulator += elapsed;
        this.controlElapsed += activeElapsed;
        this.fpsAccumulator += elapsed;
        if (!paused) {
            this.simulationElapsed += activeElapsed;
        }

        const shouldRender = !this.hasRendered
            || resized
            || this.frameAccumulator + FRAME_TIME_TOLERANCE
                >= this.frameInterval;
        if (!shouldRender) {
            return false;
        }
        if (resized || !this.hasRendered) {
            this.frameAccumulator = 0;
        } else if (this.frameAccumulator >= this.frameInterval) {
            this.frameAccumulator %= this.frameInterval;
        } else {
            this.frameAccumulator = 0;
        }

        this.fpsCount++;
        if (this.fpsAccumulator >= 0.5) {
            this.onFps(`${Math.round(this.fpsCount / this.fpsAccumulator)} FPS`);
            this.fpsAccumulator = 0;
            this.fpsCount = 0;
        }
        return true;
    }

    consumeControlElapsed(): number {
        const elapsed = this.controlElapsed;
        this.controlElapsed = 0;
        return elapsed;
    }

    consumeSteps(): number {
        this.stepAccumulator += this.simulationElapsed * STEPS_PER_SECOND;
        this.simulationElapsed = 0;
        const steps = Math.floor(this.stepAccumulator);
        this.stepAccumulator -= steps;
        return steps;
    }

    markRendered(): void {
        this.hasRendered = true;
    }

    reset(): void {
        this.simulationElapsed = 0;
        this.stepAccumulator = 0;
        this.frameAccumulator = 0;
        this.controlElapsed = 0;
        this.previousFrameTime = -1;
    }

    resetSimulationElapsed(): void {
        this.simulationElapsed = 0;
        this.stepAccumulator = 0;
    }

    resetControlElapsed(): void {
        this.controlElapsed = 0;
        this.previousFrameTime = -1;
    }

    setFrameRateLimit(value: number): void {
        this.frameInterval = 1 / value;
    }
}
