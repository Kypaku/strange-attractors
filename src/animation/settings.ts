import type { TrajectoryMode } from '../parameters/schema';
import { isTrajectoryMode } from '../parameters/schema';
import type {
    ParameterAnimationSettings,
} from './parameters/changes';
import {
    emptyParameterAnimations,
    normalizeParameterAnimations,
} from './parameters/changes';

export type AnimationContent = 'particles' | 'attractor';
export type AnimationSizePreset =
    | '1080p'
    | '4k'
    | 'square'
    | 'vertical'
    | 'custom';

export interface AnimationSettings {
    content: AnimationContent;
    duration: number;
    fps: 30 | 60;
    sizePreset: AnimationSizePreset;
    width: number;
    height: number;
    turns: number;
    speed: number;
    particles: number;
    tail: number;
    pointsPerParticle: number;
    trajectory: TrajectoryMode;
    brightness: number;
    parameterAnimations: ParameterAnimationSettings;
}

export interface AnimationDefaults {
    particles: number;
    tail: number;
    trajectory: TrajectoryMode;
    speed: number;
    maximumSpeed: boolean;
}

export const ANIMATION_SETTINGS_KEY = 'strange-attractors:animation';
const CONTENTS = ['particles', 'attractor'] as const;
const PRESETS = ['1080p', '4k', 'square', 'vertical', 'custom'] as const;

function finite(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function positiveInteger(value: unknown): value is number {
    return finite(value) && Number.isInteger(value) && value >= 1;
}

function positiveNumber(value: unknown): value is number {
    return finite(value) && value > 0;
}

export function defaultAnimationSettings(
    options: AnimationDefaults,
): AnimationSettings {
    return {
        content: 'particles',
        duration: 10,
        fps: 30,
        sizePreset: '1080p',
        width: 1920,
        height: 1080,
        turns: 1,
        speed: options.maximumSpeed ? 1 : options.speed,
        particles: options.particles,
        tail: options.tail,
        pointsPerParticle: 20000,
        trajectory: options.trajectory,
        brightness: 1,
        parameterAnimations: emptyParameterAnimations(),
    };
}

export function normalizeAnimationSettings(
    value: unknown,
    options: AnimationDefaults,
): AnimationSettings {
    const defaults = defaultAnimationSettings(options);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return defaults;
    }
    const stored = value as Record<string, unknown>;
    return {
        content: CONTENTS.includes(stored.content as AnimationContent)
            ? stored.content as AnimationContent
            : defaults.content,
        duration: positiveInteger(stored.duration)
            ? stored.duration
            : defaults.duration,
        fps: stored.fps === 60 ? 60 : 30,
        sizePreset: PRESETS.includes(stored.sizePreset as AnimationSizePreset)
            ? stored.sizePreset as AnimationSizePreset
            : defaults.sizePreset,
        width: positiveInteger(stored.width) ? stored.width : defaults.width,
        height: positiveInteger(stored.height) ? stored.height : defaults.height,
        turns: finite(stored.turns) ? stored.turns : defaults.turns,
        speed: positiveNumber(stored.speed) ? stored.speed : defaults.speed,
        particles: positiveInteger(stored.particles)
            ? stored.particles
            : defaults.particles,
        tail: positiveInteger(stored.tail) ? stored.tail : defaults.tail,
        pointsPerParticle: positiveInteger(stored.pointsPerParticle)
            ? stored.pointsPerParticle
            : defaults.pointsPerParticle,
        trajectory: isTrajectoryMode(stored.trajectory)
            ? stored.trajectory
            : defaults.trajectory,
        brightness: positiveNumber(stored.brightness)
            ? stored.brightness
            : defaults.brightness,
        parameterAnimations: normalizeParameterAnimations(
            stored.parameterAnimations,
        ),
    };
}

export function loadAnimationSettings(
    options: AnimationDefaults,
): AnimationSettings {
    try {
        const raw = localStorage.getItem(ANIMATION_SETTINGS_KEY);
        return normalizeAnimationSettings(
            raw === null ? null : JSON.parse(raw),
            options,
        );
    } catch {
        return defaultAnimationSettings(options);
    }
}

export function hasStoredAnimationSettings(): boolean {
    try {
        const raw = localStorage.getItem(ANIMATION_SETTINGS_KEY);
        if (raw === null) return false;
        const value = JSON.parse(raw);
        return typeof value === 'object'
            && value !== null
            && !Array.isArray(value);
    } catch {
        return false;
    }
}

export function saveAnimationSettings(settings: AnimationSettings): void {
    try {
        localStorage.setItem(ANIMATION_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
        // Настройки продолжают работать до закрытия страницы.
    }
}

export function resolveAnimationSize(
    settings: AnimationSettings,
): [number, number] {
    let width = settings.width;
    let height = settings.height;
    switch (settings.sizePreset) {
        case '1080p':
            width = 1920;
            height = 1080;
            break;
        case '4k':
            width = 3840;
            height = 2160;
            break;
        case 'square':
            width = 1080;
            height = 1080;
            break;
        case 'vertical':
            width = 1080;
            height = 1920;
            break;
        case 'custom':
            break;
    }
    return [makeEven(width), makeEven(height)];
}

function makeEven(value: number): number {
    return Math.max(2, Math.round(value / 2) * 2);
}
