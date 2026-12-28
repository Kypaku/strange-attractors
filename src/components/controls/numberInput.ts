export function parseNumberInput(value: string): number | null {
    const normalized = value.trim().replace(',', '.');
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) {
        return null;
    }
    const number = Number(normalized);
    return Number.isFinite(number) ? number : null;
}
