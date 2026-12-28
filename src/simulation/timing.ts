export const STEPS_PER_SECOND = 180;
const MAX_FRAME_ELAPSED = 0.25;
const FRAME_TIME_TOLERANCE = 0.0005;
const MAXIMUM_FRAME_SHARE = 0.6;
const MAXIMUM_REPORT_INTERVAL = 0.5;

export class SimulationTiming {
    private previousFrameTime = -1;
    private frameAccumulator = 0;
    private simulationElapsed = 0;
    private controlElapsed = 0;
    private stepAccumulator = 0;
    private fpsAccumulator = 0;
    private fpsCount = 0;
    private frameInterval: number;
    private renderElapsed = 0;
    private renderWallElapsed = 0;
    private maximumThroughput = 1000;
    private maximumSteps = 0;
    private maximumElapsed = 0;
    private hasRendered = false;

    constructor(
        frameRateLimit: number,
        private speed: number,
        private maximumSpeed: boolean,
        private readonly onFps: (fps: string) => void,
        private readonly onStepsPerSecond: (value: number) => void,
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
            this.renderElapsed = Math.min(elapsed, MAX_FRAME_ELAPSED);
            this.renderWallElapsed = elapsed;
            this.frameAccumulator = 0;
        } else if (this.frameAccumulator >= this.frameInterval) {
            this.renderElapsed = Math.min(
                this.frameAccumulator,
                MAX_FRAME_ELAPSED,
            );
            this.renderWallElapsed = this.frameAccumulator;
            this.frameAccumulator %= this.frameInterval;
        } else {
            this.renderElapsed = Math.min(elapsed, MAX_FRAME_ELAPSED);
            this.renderWallElapsed = elapsed;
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
        if (this.maximumSpeed) {
            this.simulationElapsed = 0;
            this.stepAccumulator = 0;
            return Math.max(
                1,
                Math.round(
                    this.maximumThroughput
                    * this.renderElapsed
                    * MAXIMUM_FRAME_SHARE,
                ),
            );
        }
        this.stepAccumulator += this.simulationElapsed
            * STEPS_PER_SECOND
            * this.speed;
        this.simulationElapsed = 0;
        const steps = Math.floor(this.stepAccumulator);
        this.stepAccumulator -= steps;
        return steps;
    }

    finishSteps(steps: number, elapsed: number): void {
        if (!this.maximumSpeed || steps === 0 || elapsed <= 0) {
            return;
        }
        const throughput = steps * 1000 / elapsed;
        this.maximumThroughput = Math.max(
            1,
            this.maximumThroughput * 0.35 + throughput * 0.65,
        );
        this.maximumSteps += steps;
        this.maximumElapsed += this.renderWallElapsed;
        if (this.maximumElapsed >= MAXIMUM_REPORT_INTERVAL) {
            this.onStepsPerSecond(
                Math.round(this.maximumSteps / this.maximumElapsed),
            );
            this.maximumSteps = 0;
            this.maximumElapsed = 0;
        }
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

    setSpeed(value: number): void {
        this.speed = value;
    }

    setMaximumSpeed(value: boolean): void {
        if (this.maximumSpeed !== value) {
            this.resetSimulationElapsed();
            this.resetMaximumMeasurement();
            if (value) {
                this.onStepsPerSecond(0);
            }
        }
        this.maximumSpeed = value;
    }

    setPaused(): void {
        this.resetSimulationElapsed();
        this.resetMaximumMeasurement();
        if (this.maximumSpeed) {
            this.onStepsPerSecond(0);
        }
    }

    private resetMaximumMeasurement(): void {
        this.maximumSteps = 0;
        this.maximumElapsed = 0;
    }
}
