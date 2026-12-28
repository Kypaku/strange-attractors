export function niceStep(range: number, targetTicks: number): number {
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

export function tickText(value: number, step: number): string {
    // Погрешность сложения не должна превращать ноль в 1.2e-15 или -0.
    const tick = Math.abs(value) < step * 1e-6 ? 0 : value;
    const absolute = Math.abs(tick);
    if (absolute >= 100000 && absolute < 1000000000) {
        return formatInteger(tick, 6);
    }
    if ((absolute !== 0 && absolute < 0.001) || absolute >= 1000000000) {
        const decimals = Math.min(
            15,
            Math.max(
                1,
                Math.ceil(Math.log10(absolute / Math.abs(step))),
            ),
        );
        const [mantissa, exponent] = tick.toExponential(decimals).split('e');
        return `${Number(mantissa)}e${exponent}`;
    }
    const decimals = Math.max(0, Math.min(6, -Math.floor(Math.log10(step))));
    return tick.toFixed(decimals);
}

export function formatInteger(value: number, maximumFractionDigits = 0): string {
    return new Intl.NumberFormat(
        locale.value === 'ru' ? 'ru-RU' : 'en-US',
        {
            useGrouping: true,
            maximumFractionDigits,
        },
    ).format(value);
}
import { locale } from '../i18n';

