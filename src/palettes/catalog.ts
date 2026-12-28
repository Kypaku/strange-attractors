export const PALETTE_KEYS = [
    'rainbow',
    'fire',
    'ocean',
    'forest',
    'neon',
    'single',
] as const;

export type PaletteKey = typeof PALETTE_KEYS[number];
export type CustomPaletteMode = 'cycle' | 'gradient';
export type PaletteSelection = PaletteKey | `custom:${string}`;

export interface PaletteColor {
    r: number;
    g: number;
    b: number;
}

export interface PaletteDefinition {
    name: string;
    preview: readonly string[];
}

export interface CustomPalette {
    id: string;
    name: string;
    mode: CustomPaletteMode;
    colors: string[];
}

export const DEFAULT_PALETTE: PaletteKey = 'rainbow';
export const DEFAULT_SINGLE_COLOR = '#ff668c';

export const PALETTES: Readonly<Record<PaletteKey, PaletteDefinition>> = {
    rainbow: {
        name: 'Rainbow',
        preview: ['#ff4f77', '#dfff4f', '#4fffaa', '#4f9fff', '#df4fff'],
    },
    fire: {
        name: 'Fire',
        preview: ['#8f1d2c', '#ef3b26', '#ff6b19', '#ffb21a', '#ffe75b'],
    },
    ocean: {
        name: 'Ocean',
        preview: ['#287dff', '#1eabff', '#18d6e8', '#26f0cb', '#60ffe0'],
    },
    forest: {
        name: 'Forest',
        preview: ['#35a853', '#58d45b', '#8de33d', '#b9ef4f', '#e1f26a'],
    },
    neon: {
        name: 'Neon',
        preview: ['#ff3fa4', '#a855ff', '#24e7ff', '#8dff35'],
    },
    single: {
        name: 'Single colour',
        preview: [DEFAULT_SINGLE_COLOR],
    },
};

const GOLDEN_RATIO_FRACTION = 0.6180339887;
const OCEAN_COLORS = [
    [0.59, 0.94, 0.5],
    [0.54, 0.86, 0.68],
    [0.66, 0.88, 0.56],
    [0.49, 0.84, 0.58],
    [0.57, 0.92, 0.76],
    [0.46, 0.86, 0.48],
    [0.63, 0.9, 0.62],
    [0.51, 0.92, 0.38],
] as const;
const FOREST_COLORS = [
    [0.46, 0.82, 0.28],
    [0.34, 0.72, 0.56],
    [0.21, 0.88, 0.57],
    [0.17, 0.9, 0.84],
    [0.41, 0.7, 0.42],
    [0.26, 0.8, 0.65],
    [0.16, 0.86, 0.72],
    [0.32, 0.72, 0.44],
] as const;

function hueFraction(index: number): number {
    const value = index * GOLDEN_RATIO_FRACTION;
    return value - Math.floor(value);
}

function hslToRgb(hue: number, saturation: number, lightness: number): PaletteColor {
    if (saturation === 0) {
        return { r: lightness, g: lightness, b: lightness };
    }

    const q = lightness < 0.5
        ? lightness * (1 + saturation)
        : lightness + saturation - lightness * saturation;
    const p = 2 * lightness - q;
    const channel = (offset: number): number => {
        let value = hue + offset;
        if (value < 0) {
            value += 1;
        }
        if (value > 1) {
            value -= 1;
        }
        if (value < 1 / 6) {
            return p + (q - p) * 6 * value;
        }
        if (value < 0.5) {
            return q;
        }
        if (value < 2 / 3) {
            return p + (q - p) * (2 / 3 - value) * 6;
        }
        return p;
    };
    return {
        r: channel(1 / 3),
        g: channel(0),
        b: channel(-1 / 3),
    };
}

function hexToRgb(value: string): PaletteColor {
    return {
        r: Number.parseInt(value.slice(1, 3), 16) / 255,
        g: Number.parseInt(value.slice(3, 5), 16) / 255,
        b: Number.parseInt(value.slice(5, 7), 16) / 255,
    };
}

export function rgbToHex(color: PaletteColor): string {
    const channel = (value: number): string =>
        Math.round(Math.min(1, Math.max(0, value)) * 255)
            .toString(16)
            .padStart(2, '0');
    return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
}

export function normalizeHexColor(value: string): string | null {
    const match = value.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!match) {
        return null;
    }
    const digits = match[1].length === 3
        ? [...match[1]].map((character) => character.repeat(2)).join('')
        : match[1];
    return `#${digits.toLowerCase()}`;
}

function linearize(value: number): number {
    return value <= 0.04045
        ? value / 12.92
        : Math.pow((value + 0.055) / 1.055, 2.4);
}

function delinearize(value: number): number {
    return value <= 0.0031308
        ? value * 12.92
        : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
}

function rgbToOklab(color: PaletteColor): [number, number, number] {
    const red = linearize(color.r);
    const green = linearize(color.g);
    const blue = linearize(color.b);
    const lightness = Math.cbrt(
        0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue,
    );
    const medium = Math.cbrt(
        0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue,
    );
    const short = Math.cbrt(
        0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue,
    );
    return [
        0.2104542553 * lightness + 0.793617785 * medium - 0.0040720468 * short,
        1.9779984951 * lightness - 2.428592205 * medium + 0.4505937099 * short,
        0.0259040371 * lightness + 0.7827717662 * medium - 0.808675766 * short,
    ];
}

function oklabToRgb(value: [number, number, number]): PaletteColor {
    const lightness = value[0] + 0.3963377774 * value[1] + 0.2158037573 * value[2];
    const medium = value[0] - 0.1055613458 * value[1] - 0.0638541728 * value[2];
    const short = value[0] - 0.0894841775 * value[1] - 1.291485548 * value[2];
    const l3 = lightness ** 3;
    const m3 = medium ** 3;
    const s3 = short ** 3;
    const clamp = (channel: number): number =>
        Math.min(1, Math.max(0, delinearize(channel)));
    return {
        r: clamp(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3),
        g: clamp(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3),
        b: clamp(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3),
    };
}

export function colorDistance(first: string, second: string): number {
    const firstLab = rgbToOklab(hexToRgb(first));
    const secondLab = rgbToOklab(hexToRgb(second));
    return Math.hypot(
        firstLab[0] - secondLab[0],
        firstLab[1] - secondLab[1],
        firstLab[2] - secondLab[2],
    );
}

function customPaletteColor(
    palette: CustomPalette,
    particleIndex: number,
    particleCount: number,
): PaletteColor {
    const index = Math.max(0, particleIndex);
    if (palette.mode === 'cycle' || palette.colors.length === 1) {
        return hexToRgb(palette.colors[index % palette.colors.length]);
    }
    const position = particleCount <= 1
        ? 0
        : Math.min(1, index / (particleCount - 1));
    const segmentPosition = position * (palette.colors.length - 1);
    const firstIndex = Math.min(
        palette.colors.length - 2,
        Math.floor(segmentPosition),
    );
    const amount = segmentPosition - firstIndex;
    const first = rgbToOklab(hexToRgb(palette.colors[firstIndex]));
    const second = rgbToOklab(hexToRgb(palette.colors[firstIndex + 1]));
    return oklabToRgb([
        first[0] + (second[0] - first[0]) * amount,
        first[1] + (second[1] - first[1]) * amount,
        first[2] + (second[2] - first[2]) * amount,
    ]);
}

export function paletteColor(
    palette: PaletteSelection,
    particleIndex: number,
    particleCount: number,
    singleColor: string,
    customPalette?: CustomPalette,
): PaletteColor {
    if (palette.startsWith('custom:')) {
        return customPalette
            ? customPaletteColor(customPalette, particleIndex, particleCount)
            : hexToRgb(DEFAULT_SINGLE_COLOR);
    }
    const sequence = hueFraction(particleIndex);
    switch (palette) {
        case 'rainbow':
            return hslToRgb(sequence, 0.85, 0.62);
        case 'fire':
            return hslToRgb(
                sequence * 0.15,
                0.92,
                0.46 + (particleIndex % 2) * 0.12,
            );
        case 'ocean': {
            const [hue, saturation, lightness] = OCEAN_COLORS[
                particleIndex % OCEAN_COLORS.length
            ];
            return hslToRgb(hue, saturation, lightness);
        }
        case 'forest': {
            const [hue, saturation, lightness] = FOREST_COLORS[
                particleIndex % FOREST_COLORS.length
            ];
            return hslToRgb(hue, saturation, lightness);
        }
        case 'neon': {
            const hues = [0.92, 0.76, 0.52, 0.24];
            return hslToRgb(
                hues[particleIndex % hues.length]
                    + hueFraction(Math.floor(particleIndex / hues.length)) * 0.035,
                1,
                0.58 + (particleIndex % 2) * 0.08,
            );
        }
        case 'single':
            return hexToRgb(singleColor);
    }
    return hexToRgb(DEFAULT_SINGLE_COLOR);
}

export function isPaletteKey(value: unknown): value is PaletteKey {
    return typeof value === 'string'
        && (PALETTE_KEYS as readonly string[]).includes(value);
}

export function isPaletteSelection(value: unknown): value is PaletteSelection {
    return isPaletteKey(value)
        || (
            typeof value === 'string'
            && /^custom:[^:]+$/.test(value)
        );
}

export function customPaletteSelection(id: string): PaletteSelection {
    return `custom:${id}`;
}

export function isSingleColor(value: unknown): value is string {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value);
}
