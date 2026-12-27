import { t } from '../i18n';
import type {
    GraphAxis,
    TrajectoryMode,
    VisibleGraphs,
} from '../parameters';
import type { ParticleBuffers } from '../simulationParticles';

const AXES: readonly GraphAxis[] = ['x', 'y', 'z'];
const AXIS_INDEX: Record<GraphAxis, number> = { x: 0, y: 1, z: 2 };
const MINIMUM_SIZE = 1; const PLOT_LEFT = 68; const PLOT_RIGHT = 22;
const COMPACT_PLOT_LEFT = 36; const COMPACT_PLOT_RIGHT = 8; const FPS_LABEL_CLEARANCE = 64;
const TITLE_HEIGHT = 23; const TIME_AXIS_HEIGHT = 31;

interface VerticalScale {
    minimum: number;
    maximum: number;
    step: number;
    initialized: boolean;
}

function createScale(): VerticalScale {
    return {
        minimum: -1,
        maximum: 1,
        step: 0.5,
        initialized: false,
    };
}

function niceStep(range: number, targetTicks: number): number {
    const rough = Math.max(range, Number.EPSILON) / targetTicks;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const fraction = rough / magnitude;
    const nice = fraction <= 1
        ? 1
        : fraction <= 2
            ? 2
            : fraction <= 5
                ? 5
                : 10;
    return nice * magnitude;
}

function tickText(value: number, step: number): string {
    const absolute = Math.abs(value);
    if ((absolute !== 0 && absolute < 0.001) || absolute >= 100000) {
        return value.toExponential(1);
    }
    const decimals = Math.max(0, Math.min(6, -Math.floor(Math.log10(step))));
    return value.toFixed(decimals);
}

export class TimeGraphRenderer {
    private readonly canvas = document.createElement('canvas');
    private readonly context: CanvasRenderingContext2D;
    private readonly pointCanvas = document.createElement('canvas');
    private readonly pointContext: CanvasRenderingContext2D;
    private pointImage: ImageData | null = null;
    private graphs: VisibleGraphs = { x: true, y: true, z: true };
    private trajectory: TrajectoryMode = 'lines';
    private readonly scales: Record<GraphAxis, VerticalScale> = {
        x: createScale(),
        y: createScale(),
        z: createScale(),
    };
    private active = false;
    private width = 1;
    private height = 1;
    private pixelRatio = 1;

    constructor(
        private readonly host: HTMLElement,
        private readonly particles: ParticleBuffers,
    ) {
        this.canvas.id = 'time-graphs';
        this.canvas.setAttribute('aria-label', t('Time graphs'));
        this.canvas.style.position = 'fixed';
        this.canvas.style.top = '0';
        const context = this.canvas.getContext('2d', {
            alpha: false,
            desynchronized: true,
        });
        if (!context) {
            throw new Error('Не удалось создать поверхность графиков');
        }
        this.context = context;
        const pointContext = this.pointCanvas.getContext('2d');
        if (!pointContext) {
            throw new Error('Не удалось создать поверхность точек');
        }
        this.pointContext = pointContext;
    }

    setOptions(graphs: VisibleGraphs, trajectory: TrajectoryMode): void {
        this.graphs = graphs;
        this.trajectory = trajectory;
    }

    setActive(value: boolean): void {
        this.active = value;
        if (value) {
            if (!this.canvas.isConnected) {
                this.host.appendChild(this.canvas);
            }
        } else {
            this.canvas.remove();
        }
    }

    reset(): void {
        for (const axis of AXES) {
            this.scales[axis] = createScale();
        }
    }

    resize(left: number, width: number, height: number): void {
        this.width = Math.max(MINIMUM_SIZE, width);
        this.height = Math.max(MINIMUM_SIZE, height);
        this.pixelRatio = Math.max(1, Math.min(window.devicePixelRatio, 2));
        this.canvas.style.left = `${left}px`;
        this.canvas.style.width = `${this.width}px`;
        this.canvas.style.height = `${this.height}px`;
        this.canvas.width = Math.round(this.width * this.pixelRatio);
        this.canvas.height = Math.round(this.height * this.pixelRatio);
        this.pointCanvas.width = this.canvas.width;
        this.pointCanvas.height = this.canvas.height;
        this.pointImage = new ImageData(this.canvas.width, this.canvas.height);
    }

    render(): void {
        if (!this.active) {
            return;
        }
        this.canvas.setAttribute('aria-label', t('Time graphs'));
        const context = this.context;
        context.setTransform(
            this.pixelRatio,
            0,
            0,
            this.pixelRatio,
            0,
            0,
        );
        context.fillStyle = '#05070a';
        context.fillRect(0, 0, this.width, this.height);

        let graphCount = 0;
        for (const axis of AXES) {
            if (this.graphs[axis]) {
                graphCount++;
                this.updateScale(axis);
            }
        }
        if (graphCount === 0) {
            return;
        }

        const graphHeight = this.height / graphCount;
        if (this.trajectory === 'points') {
            this.pointImage?.data.fill(0);
        }
        const [timeMinimum, timeMaximum, timeStep] = this.timeRange();
        let graphIndex = 0;
        for (const axis of AXES) {
            if (!this.graphs[axis]) {
                continue;
            }
            this.drawGraph(
                axis,
                graphIndex * graphHeight,
                graphHeight,
                graphIndex === graphCount - 1,
                timeMinimum,
                timeMaximum,
                timeStep,
            );
            graphIndex++;
        }
        if (this.trajectory === 'points' && this.pointImage) {
            this.pointContext.putImageData(this.pointImage, 0, 0);
            context.setTransform(1, 0, 0, 1, 0, 0);
            context.drawImage(this.pointCanvas, 0, 0);
        }
    }

    dispose(): void {
        this.canvas.remove();
    }

    private get compact(): boolean { return this.width < 240; }
    private get plotLeft(): number { return this.compact ? COMPACT_PLOT_LEFT : PLOT_LEFT; }
    private get plotRight(): number { return this.compact ? COMPACT_PLOT_RIGHT : PLOT_RIGHT; }
    private updateScale(axis: GraphAxis): void {
        let minimum = Number.POSITIVE_INFINITY;
        let maximum = Number.NEGATIVE_INFINITY;
        const coordinate = AXIS_INDEX[axis];
        for (let index = 0; index < this.particles.getActiveCount(); index++) {
            const position = this.particles.getPosition(index);
            const count = this.particles.getTailCount(index);
            for (let point = 0; point < count; point++) {
                const value = position[point * 3 + coordinate];
                if (value < minimum) minimum = value;
                if (value > maximum) maximum = value;
            }
        }
        if (minimum === Number.POSITIVE_INFINITY) {
            return;
        }
        const scale = this.scales[axis];
        if (
            scale.initialized
            && minimum >= scale.minimum
            && maximum <= scale.maximum
        ) {
            return;
        }
        const padding = Math.max(1, (maximum - minimum) * 0.12);
        minimum -= padding;
        maximum += padding;
        const step = niceStep(
            Math.max(maximum - minimum, padding * 4),
            5,
        );
        scale.minimum = Math.min(
            scale.initialized ? scale.minimum : Number.POSITIVE_INFINITY,
            Math.floor(minimum / step) * step,
        );
        scale.maximum = Math.max(
            scale.initialized ? scale.maximum : Number.NEGATIVE_INFINITY,
            Math.ceil(maximum / step) * step,
        );
        scale.step = step;
        scale.initialized = true;
    }

    private timeRange(): [number, number, number] {
        let minimum = Number.POSITIVE_INFINITY;
        let maximum = Number.NEGATIVE_INFINITY;
        for (let index = 0; index < this.particles.getActiveCount(); index++) {
            const time = this.particles.getTime(index);
            const count = this.particles.getTailCount(index);
            for (let point = 0; point < count; point++) {
                if (time[point] < minimum) minimum = time[point];
                if (time[point] > maximum) maximum = time[point];
            }
        }
        if (minimum === Number.POSITIVE_INFINITY) {
            return [0, 1, 0.2];
        }
        if (maximum === minimum) {
            maximum = minimum + 1;
        }
        const step = niceStep(maximum - minimum, 6);
        minimum = Math.floor(minimum / step) * step;
        return [minimum, maximum, step];
    }

    private drawGraph(
        axis: GraphAxis,
        top: number,
        graphHeight: number,
        showTimeAxis: boolean,
        timeMinimum: number,
        timeMaximum: number,
        timeStep: number,
    ): void {
        const plotTop = top + TITLE_HEIGHT;
        const bottom = showTimeAxis ? TIME_AXIS_HEIGHT : 8;
        const plotBottom = top + graphHeight - bottom;
        const plotHeight = plotBottom - plotTop;
        const plotWidth = this.width - this.plotLeft - this.plotRight;
        if (plotWidth <= 0 || plotHeight <= 0) {
            return;
        }
        this.drawGrid(
            axis,
            plotTop,
            plotBottom,
            plotWidth,
            showTimeAxis,
            timeMinimum,
            timeMaximum,
            timeStep,
        );
        this.drawTrajectories(
            axis,
            plotTop,
            plotBottom,
            plotWidth,
            timeMinimum,
            timeMaximum,
        );
    }

    private drawGrid(
        axis: GraphAxis,
        plotTop: number,
        plotBottom: number,
        plotWidth: number,
        showTimeAxis: boolean,
        timeMinimum: number,
        timeMaximum: number,
        timeStep: number,
    ): void {
        const context = this.context;
        const scale = this.scales[axis];
        const plotHeight = plotBottom - plotTop;
        context.save();
        context.font = `${this.compact ? 10 : 12}px "Segoe UI", sans-serif`;
        context.lineWidth = 1;
        context.textBaseline = 'middle';
        context.fillStyle = '#aeb8c9';
        context.fillText(t(`${axis}(t)`), this.compact ? 5 : 12, plotTop - 10);

        for (
            let value = Math.ceil(scale.minimum / scale.step) * scale.step;
            value <= scale.maximum + scale.step * 0.001;
            value += scale.step
        ) {
            const y = plotBottom
                - (value - scale.minimum)
                    / (scale.maximum - scale.minimum)
                    * plotHeight;
            context.strokeStyle = '#1c2431';
            context.beginPath();
            context.moveTo(this.plotLeft, y);
            context.lineTo(this.plotLeft + plotWidth, y);
            context.stroke();
            context.fillStyle = '#7f899c';
            context.textAlign = 'right';
            const labelOffset = this.compact ? 4 : 8;
            context.fillText(
                tickText(value, scale.step),
                this.plotLeft - labelOffset,
                y,
            );
        }

        if (showTimeAxis) {
            this.drawTimeAxis(
                plotTop,
                plotBottom,
                plotWidth,
                timeMinimum,
                timeMaximum,
                timeStep,
            );
        }
        context.restore();
    }

    private drawTimeAxis(
        plotTop: number,
        plotBottom: number,
        plotWidth: number,
        minimum: number,
        maximum: number,
        step: number,
    ): void {
        const context = this.context;
        const first = Math.ceil(minimum / step) * step;
        context.textBaseline = 'top';
        context.textAlign = 'center';
        for (
            let value = first;
            value <= maximum + step * 0.001;
            value += step
        ) {
            const x = this.plotLeft
                + (value - minimum) / (maximum - minimum) * plotWidth;
            context.strokeStyle = '#1c2431';
            context.beginPath();
            context.moveTo(x, plotBottom - 1);
            context.lineTo(x, plotTop);
            context.stroke();
            context.fillStyle = '#7f899c';
            context.fillText(tickText(value, step), x, plotBottom + 5);
        }
        context.fillStyle = '#aeb8c9';
        context.textAlign = 'right';
        const clearance = this.compact ? 28 : FPS_LABEL_CLEARANCE;
        context.fillText(
            t('t'),
            Math.max(this.plotLeft, this.plotLeft + plotWidth - clearance),
            plotBottom + 18,
        );
    }

    private drawTrajectories(
        axis: GraphAxis,
        plotTop: number,
        plotBottom: number,
        plotWidth: number,
        timeMinimum: number,
        timeMaximum: number,
    ): void {
        if (this.trajectory === 'points') {
            this.drawPoints(
                axis,
                plotTop,
                plotBottom,
                plotWidth,
                timeMinimum,
                timeMaximum,
            );
            return;
        }
        const context = this.context; const coordinate = AXIS_INDEX[axis];
        const scale = this.scales[axis];
        const plotHeight = plotBottom - plotTop;
        for (let index = 0; index < this.particles.getActiveCount(); index++) {
            const position = this.particles.getPosition(index);
            const time = this.particles.getTime(index);
            const count = this.particles.getTailCount(index);
            context.strokeStyle = this.particles.getGraphColor(index);
            context.fillStyle = context.strokeStyle;
            context.beginPath();
            for (let point = 0; point < count; point++) {
                const x = this.plotLeft
                    + (time[point] - timeMinimum)
                        / (timeMaximum - timeMinimum)
                        * plotWidth;
                const y = plotBottom
                    - (position[point * 3 + coordinate] - scale.minimum)
                        / (scale.maximum - scale.minimum)
                        * plotHeight;
                if (point === 0) {
                    context.moveTo(x, y);
                } else {
                    context.lineTo(x, y);
                }
            }
            if (count === 0) {
                continue;
            }
            context.lineWidth = 1;
            context.stroke();
        }
    }

    private drawPoints(
        axis: GraphAxis,
        plotTop: number,
        plotBottom: number,
        plotWidth: number,
        timeMinimum: number,
        timeMaximum: number,
    ): void {
        const image = this.pointImage;
        if (!image) {
            return;
        }
        const data = image.data; const coordinate = AXIS_INDEX[axis];
        const scale = this.scales[axis];
        const plotHeight = plotBottom - plotTop;
        const pixelRatio = this.pixelRatio; const dotSize = Math.max(1, Math.round(pixelRatio));
        const left = Math.round(this.plotLeft * pixelRatio);
        const top = Math.round(plotTop * pixelRatio);
        const width = Math.round(plotWidth * pixelRatio);
        const height = Math.round(plotHeight * pixelRatio);
        for (let index = 0; index < this.particles.getActiveCount(); index++) {
            const position = this.particles.getPosition(index);
            const time = this.particles.getTime(index);
            const count = this.particles.getTailCount(index);
            const color = this.particles.getGraphRgb(index);
            for (let point = 0; point < count; point++) {
                const x = Math.round((this.plotLeft
                    + (time[point] - timeMinimum)
                        / (timeMaximum - timeMinimum)
                        * plotWidth) * pixelRatio);
                const y = Math.round((plotBottom
                    - (position[point * 3 + coordinate] - scale.minimum)
                        / (scale.maximum - scale.minimum)
                        * plotHeight) * pixelRatio);
                for (
                    let pixelY = Math.max(top, y);
                    pixelY < Math.min(top + height, y + dotSize);
                    pixelY++
                ) {
                    let offset = (pixelY * image.width
                        + Math.max(left, x)) * 4;
                    const end = Math.min(left + width, x + dotSize);
                    for (
                        let pixelX = Math.max(left, x);
                        pixelX < end;
                        pixelX++
                    ) {
                        data[offset] = color[0];
                        data[offset + 1] = color[1];
                        data[offset + 2] = color[2];
                        data[offset + 3] = 255;
                        offset += 4;
                    }
                }
            }
        }
    }
}
