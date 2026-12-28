import { t } from '../i18n/index';
import {
    customPaletteSelection,
    colorDistance,
    normalizeHexColor,
    PALETTES,
    PALETTE_KEYS,
} from './catalog';
import type {
    CustomPalette,
    CustomPaletteMode,
    PaletteSelection,
} from './catalog';

const STORAGE_KEY = 'strange-attractors:custom-palettes';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeCustomPalette(value: unknown): CustomPalette | null {
    if (!isRecord(value)
        || typeof value.id !== 'string'
        || value.id.length === 0
        || value.id.includes(':')
        || typeof value.name !== 'string'
        || value.name.trim().length === 0
        || (value.mode !== 'cycle' && value.mode !== 'gradient')
        || !Array.isArray(value.colors)
        || value.colors.length === 0
    ) {
        return null;
    }
    const colors: string[] = [];
    for (const color of value.colors) {
        const normalized = typeof color === 'string'
            ? normalizeHexColor(color)
            : null;
        if (!normalized) {
            return null;
        }
        colors.push(normalized);
    }
    return {
        id: value.id,
        name: value.name.trim(),
        mode: value.mode as CustomPaletteMode,
        colors,
    };
}

export function parseCustomPalettes(value: unknown): CustomPalette[] {
    if (!Array.isArray(value)) {
        return [];
    }
    const palettes: CustomPalette[] = [];
    const ids = new Set<string>();
    for (const entry of value) {
        const palette = normalizeCustomPalette(entry);
        if (palette && !ids.has(palette.id)) {
            ids.add(palette.id);
            palettes.push(palette);
        }
    }
    return palettes;
}

export function loadCustomPalettes(): CustomPalette[] {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        return stored ? parseCustomPalettes(JSON.parse(stored)) : [];
    } catch {
        return [];
    }
}

export function saveCustomPalettes(palettes: readonly CustomPalette[]): void {
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(palettes));
    } catch {
        // Палитры остаются активными до закрытия страницы при недоступном хранилище.
    }
}

export function createPaletteId(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function findCustomPalette(
    palettes: readonly CustomPalette[],
    selection: PaletteSelection,
): CustomPalette | undefined {
    if (!selection.startsWith('custom:')) {
        return undefined;
    }
    const id = selection.slice('custom:'.length);
    return palettes.find((palette) => palette.id === id);
}

export function uniquePaletteName(
    name: string,
    palettes: readonly CustomPalette[],
    editedId?: string,
): string {
    const base = name.trim();
    const existing = new Set(
        [
            ...palettes
                .filter((palette) => palette.id !== editedId)
                .map((palette) => palette.name.toLocaleLowerCase()),
            ...PALETTE_KEYS.flatMap((key) => [
                PALETTES[key].name.toLocaleLowerCase(),
                t(PALETTES[key].name).toLocaleLowerCase(),
            ]),
        ],
    );
    if (!existing.has(base.toLocaleLowerCase())) {
        return base;
    }
    let suffix = 2;
    while (existing.has(`${base} ${suffix}`.toLocaleLowerCase())) {
        suffix++;
    }
    return `${base} ${suffix}`;
}

export function samePalette(
    first: CustomPalette,
    second: CustomPalette,
): boolean {
    return first.name === second.name
        && first.mode === second.mode
        && first.colors.length === second.colors.length
        && first.colors.every((color, index) => color === second.colors[index]);
}

export function importCustomPalette(
    palettes: readonly CustomPalette[],
    imported: CustomPalette,
): { palettes: CustomPalette[]; selection: PaletteSelection } {
    const same = palettes.find((palette) => samePalette(palette, imported));
    if (same) {
        return {
            palettes: [...palettes],
            selection: customPaletteSelection(same.id),
        };
    }
    const idInUse = palettes.some((palette) => palette.id === imported.id);
    const palette = {
        ...imported,
        id: idInUse ? createPaletteId() : imported.id,
        name: uniquePaletteName(imported.name, palettes),
    };
    return {
        palettes: [...palettes, palette],
        selection: customPaletteSelection(palette.id),
    };
}

export function harmoniousColors(count: number): string[] {
    const baseHue = Math.random();
    return Array.from({ length: count }, (_, index) => {
        const hue = (baseHue + index / count + Math.random() * 0.08) % 1;
        return hslToHex(hue, 0.72 + Math.random() * 0.2, 0.58 + Math.random() * 0.1);
    });
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
    const q = lightness < 0.5
        ? lightness * (1 + saturation)
        : lightness + saturation - lightness * saturation;
    const p = 2 * lightness - q;
    const channel = (offset: number): number => {
        let value = hue + offset;
        if (value < 0) value += 1;
        if (value > 1) value -= 1;
        if (value < 1 / 6) return p + (q - p) * 6 * value;
        if (value < 0.5) return q;
        if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
        return p;
    };
    const hex = [channel(1 / 3), channel(0), channel(-1 / 3)]
        .map((value) => Math.round(value * 255).toString(16).padStart(2, '0'))
        .join('');
    return `#${hex}`;
}

export function distinctColor(colors: readonly string[]): string {
    const normalized = colors
        .map((color) => normalizeHexColor(color))
        .filter((color): color is string => color !== null);
    const candidates = (saturations: readonly number[]) => {
        const result = new Set<string>();
        for (let hue = 0; hue < 36; hue++) {
            for (const saturation of saturations) {
                for (const lightness of [0.46, 0.56, 0.66]) {
                    result.add(hslToHex(hue / 36, saturation, lightness));
                }
            }
        }
        return result;
    };
    const brightestAvailable = (
        available: ReadonlySet<string>,
    ): [string, number] => {
        let best = '#ffffff';
        let bestDistance = -1;
        for (const candidate of available) {
            let distance = Number.POSITIVE_INFINITY;
            for (const color of normalized) {
                distance = Math.min(distance, colorDistance(candidate, color));
            }
            if (distance > bestDistance) {
                best = candidate;
                bestDistance = distance;
            }
        }
        return [best, bestDistance];
    };
    const vibrant = brightestAvailable(candidates([0.85, 1]));
    if (vibrant[1] >= 0.12) {
        return vibrant[0];
    }
    return brightestAvailable(candidates([0, 0.55, 0.85, 1]))[0];
}
