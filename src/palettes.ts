export const PALETTE_KEYS = [
    'rainbow',
    'fire',
    'ocean',
    'forest',
    'neon',
    'single',
] as const;

export type PaletteKey = typeof PALETTE_KEYS[number];

export interface PaletteColor {
    r: number;
    g: number;
    b: number;
}

interface PaletteDefinition {
    name: string;
    preview: readonly string[];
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

export function paletteColor(
    palette: PaletteKey,
    particleIndex: number,
    singleColor: string,
): PaletteColor {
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
        case 'ocean':
            return hslToRgb(
                0.52 + sequence * 0.17,
                0.9,
                0.52 + (particleIndex % 3) * 0.055,
            );
        case 'forest':
            return hslToRgb(
                0.23 + sequence * 0.12,
                0.82,
                0.5 + (particleIndex % 3) * 0.07,
            );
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
}

export function isPaletteKey(value: unknown): value is PaletteKey {
    return typeof value === 'string'
        && (PALETTE_KEYS as readonly string[]).includes(value);
}

export function isSingleColor(value: unknown): value is string {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/.test(value);
}
