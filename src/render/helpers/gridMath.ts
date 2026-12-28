const TARGET_CELL_COUNT = 6;

export interface AxisRange {
    min: number;
    max: number;
    step: number;
    ticks: number[];
}

function niceStep(span: number): number {
    const rough = Math.max(span / TARGET_CELL_COUNT, 1e-6);
    const power = 10 ** Math.floor(Math.log10(rough));
    const fraction = rough / power;
    const multiplier = fraction < 1.5
        ? 1
        : fraction < 3.5
            ? 2
            : fraction < 7.5
                ? 5
                : 10;
    return multiplier * power;
}

export function axisRange(min: number, max: number, origin = 0): AxisRange {
    const center = 0.5 * (min + max);
    const originalSpan = Math.max(0, max - min);
    const minimumSpan = Math.max(
        1,
        Math.abs(center) * 1e-5,
        Math.abs(origin) * 1e-5,
    );
    const span = Math.max(originalSpan, minimumSpan);
    const step = niceStep(span);
    // Деления кратны шагу в настоящих координатах, а не относительно начала отсчёта.
    const low = Math.floor((center + origin - 0.5 * span) / step) * step - origin;
    let high = Math.ceil((center + origin + 0.5 * span) / step) * step - origin;
    if (high <= low) high = low + step;
    const count = Math.max(1, Math.round((high - low) / step));
    const ticks = Array.from(
        { length: count + 1 },
        (_, index) => low + index * step,
    );
    return { min: low, max: high, step, ticks };
}

export function tickText(value: number, step: number): string {
    const magnitude = Math.abs(value);
    if ((magnitude !== 0 && magnitude >= 1e5) || step < 1e-4) {
        const decimals = Math.min(
            15,
            Math.max(1, Math.ceil(Math.log10(magnitude / Math.abs(step)))),
        );
        const [mantissa, exponent] = value.toExponential(decimals).split('e');
        return `${Number(mantissa)}e${exponent}`.replace('+', '');
    }
    const decimals = Math.min(6, Math.max(0, -Math.floor(Math.log10(step))));
    const rounded = Number(value.toFixed(decimals));
    return Object.is(rounded, -0) ? '0' : rounded.toFixed(decimals);
}
