import type { TrajectoryMode } from '../parameters/schema';
import { isTrajectoryMode } from '../parameters/schema';
import type { StillRenderSettings, StillSizePreset } from './stillTypes';

export const STILL_SETTINGS_KEY = 'strange-attractors:still-render';
const PRESETS = ['window', '1080p', '4k', 'square', 'custom'] as const;

export function defaultStillSettings(
    particles: number,
    trajectory: TrajectoryMode,
): StillRenderSettings {
    return {
        sizePreset: '4k',
        width: 3840,
        height: 2160,
        particles,
        pointsPerParticle: 200000,
        trajectory,
        heads: false,
        brightness: 1,
    };
}

function validInteger(value: unknown): value is number {
    return typeof value === 'number'
        && Number.isFinite(value)
        && Number.isInteger(value)
        && value >= 1;
}

function validPositive(value: unknown): value is number {
    return typeof value === 'number'
        && Number.isFinite(value)
        && value > 0;
}

export function normalizeStillSettings(
    value: unknown,
    particles: number,
    trajectory: TrajectoryMode,
): StillRenderSettings {
    const defaults = defaultStillSettings(particles, trajectory);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return defaults;
    }
    const stored = value as Record<string, unknown>;
    const preset = PRESETS.includes(stored.sizePreset as StillSizePreset)
        ? stored.sizePreset as StillSizePreset
        : defaults.sizePreset;
    const width = validInteger(stored.width) ? stored.width : defaults.width;
    const height = validInteger(stored.height) ? stored.height : defaults.height;
    return {
        sizePreset: preset,
        width,
        height,
        particles: validInteger(stored.particles)
            ? stored.particles
            : particles,
        pointsPerParticle: validInteger(stored.pointsPerParticle)
            ? stored.pointsPerParticle
            : defaults.pointsPerParticle,
        trajectory: isTrajectoryMode(stored.trajectory)
            ? stored.trajectory
            : trajectory,
        heads: typeof stored.heads === 'boolean'
            ? stored.heads
            : defaults.heads,
        brightness: validPositive(stored.brightness)
            ? stored.brightness
            : defaults.brightness,
    };
}

export function loadStillSettings(
    particles: number,
    trajectory: TrajectoryMode,
): StillRenderSettings {
    try {
        const raw = localStorage.getItem(STILL_SETTINGS_KEY);
        return normalizeStillSettings(
            raw === null ? null : JSON.parse(raw),
            particles,
            trajectory,
        );
    } catch {
        return defaultStillSettings(particles, trajectory);
    }
}

export function saveStillSettings(settings: StillRenderSettings): void {
    try {
        localStorage.setItem(STILL_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
        // Настройки продолжают работать до закрытия страницы.
    }
}

export function resolveStillSize(
    settings: StillRenderSettings,
    windowWidth: number,
    windowHeight: number,
): [number, number] {
    switch (settings.sizePreset) {
        case 'window':
            return [Math.max(1, windowWidth), Math.max(1, windowHeight)];
        case '1080p':
            return [1920, 1080];
        case '4k':
            return [3840, 2160];
        case 'square':
            return [4096, 4096];
        case 'custom':
            return [settings.width, settings.height];
    }
}
