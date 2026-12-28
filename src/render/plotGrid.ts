import { tickText } from '../views/scale';

export interface PlotAxis {
    minimum: number;
    maximum: number;
    step: number;
    origin: number;
    label: string;
}

interface PlotGridOptions {
    left: number;
    top: number;
    width: number;
    height: number;
    horizontal?: PlotAxis;
    vertical: PlotAxis;
    compact: boolean;
    horizontalTitle?: string;
    verticalTitle: string;
    verticalTitleLeft?: number;
    rightLabelClearance?: number;
}

// Деления кратны шагу в настоящих координатах, а не относительно начала отсчёта.
function ticks(axis: PlotAxis): [number, number] {
    const { minimum, maximum, origin, step } = axis;
    const first = Math.ceil((minimum + origin) / step) * step - origin;
    const last = Math.floor(
        (maximum + origin + step * 0.001) / step,
    ) * step - origin;
    return [first, last];
}

function drawHorizontalAxis(
    context: CanvasRenderingContext2D,
    axis: PlotAxis,
    options: PlotGridOptions,
): void {
    const { left, top, width, height, rightLabelClearance = 0 } = options;
    const first = ticks(axis)[0];
    let previousRight = Number.NEGATIVE_INFINITY;
    context.textBaseline = 'top';
    context.textAlign = 'center';
    for (
        let value = first;
        value <= axis.maximum + axis.step * 0.001;
        value += axis.step
    ) {
        const x = left
            + (value - axis.minimum)
                / (axis.maximum - axis.minimum)
                * width;
        context.strokeStyle = '#1c2431';
        context.beginPath();
        context.moveTo(x, top + height);
        context.lineTo(x, top);
        context.stroke();
        if (x > left + width - rightLabelClearance) {
            continue;
        }
        const text = tickText(value + axis.origin, axis.step);
        const halfWidth = context.measureText(text).width / 2;
        if (x - halfWidth > previousRight + 7) {
            context.fillStyle = '#7f899c';
            context.fillText(text, x, top + height + 5);
            previousRight = x + halfWidth;
        }
    }
    if (options.horizontalTitle) {
        context.fillStyle = '#aeb8c9';
        context.textAlign = 'right';
        context.fillText(
            options.horizontalTitle,
            Math.max(left, left + width - rightLabelClearance),
            top + height + (options.compact ? 16 : 18),
        );
    }
}

function drawVerticalAxis(
    context: CanvasRenderingContext2D,
    axis: PlotAxis,
    options: PlotGridOptions,
): void {
    const { left, top, width, height } = options;
    const [first, last] = ticks(axis);
    context.textBaseline = 'middle';
    context.textAlign = 'right';
    for (
        let value = first;
        value <= last + axis.step * 0.001;
        value += axis.step
    ) {
        const y = top + height
            - (value - axis.minimum)
                / (axis.maximum - axis.minimum)
                * height;
        context.strokeStyle = '#1c2431';
        context.beginPath();
        context.moveTo(left, y);
        context.lineTo(left + width, y);
        context.stroke();
        context.fillStyle = '#7f899c';
        context.fillText(
            tickText(value + axis.origin, axis.step),
            left - (options.compact ? 4 : 8),
            y,
        );
    }
}

export function drawPlotGrid(
    context: CanvasRenderingContext2D,
    options: PlotGridOptions,
): void {
    context.save();
    context.font = `${options.compact ? 10 : 12}px "Segoe UI", sans-serif`;
    context.lineWidth = 1;
    context.fillStyle = '#aeb8c9';
    context.textBaseline = 'middle';
    context.textAlign = 'left';
    context.fillText(
        options.verticalTitle,
        options.verticalTitleLeft
            ?? (options.compact ? 5 : 12),
        options.top - 10,
    );
    drawVerticalAxis(context, options.vertical, options);
    if (options.horizontal) {
        drawHorizontalAxis(context, options.horizontal, options);
    }
    context.restore();
}
