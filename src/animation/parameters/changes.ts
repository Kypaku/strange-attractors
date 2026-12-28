import { ATTRACTOR_KEYS, ATTRACTORS } from '../../attractors/definitions';
import type {
    AttractorKey,
    AttractorParameters,
    ParameterSpec,
} from '../../attractors/definitions';
import {
    axisName,
    coefficientKey,
    termFromFactors,
} from '../../attractors/equation/polynomial';

export type ParameterCourse = 'one-way' | 'round-trip';

export interface ParameterChange {
    key: string;
    from: number;
    to: number;
}

export interface ParameterAnimation {
    changes: ParameterChange[];
    course: ParameterCourse;
    smooth: boolean;
}

export type ParameterAnimationSettings = Record<AttractorKey, ParameterAnimation>;

export interface AnimationParameterSpec extends ParameterSpec {
    custom: boolean;
}

export function emptyParameterAnimations(): ParameterAnimationSettings {
    return Object.fromEntries(ATTRACTOR_KEYS.map(key => [
        key,
        { changes: [], course: 'round-trip', smooth: true },
    ])) as unknown as ParameterAnimationSettings;
}

export function normalizeParameterAnimations(
    value: unknown,
): ParameterAnimationSettings {
    const result = emptyParameterAnimations();
    if (!isRecord(value)) return result;
    for (const attractor of ATTRACTOR_KEYS) {
        const stored = value[attractor];
        if (!isRecord(stored)) continue;
        const seen = new Set<string>();
        const changes: ParameterChange[] = [];
        if (Array.isArray(stored.changes)) {
            for (const candidate of stored.changes) {
                if (
                    isRecord(candidate)
                    && typeof candidate.key === 'string'
                    && candidate.key.length > 0
                    && !seen.has(candidate.key)
                    && isFinite(candidate.from)
                    && isFinite(candidate.to)
                    && validStoredKey(attractor, candidate.key)
                ) {
                    seen.add(candidate.key);
                    changes.push({
                        key: candidate.key,
                        from: candidate.from,
                        to: candidate.to,
                    });
                }
            }
        }
        result[attractor] = {
            changes,
            course: stored.course === 'one-way' ? 'one-way' : 'round-trip',
            smooth: typeof stored.smooth === 'boolean'
                ? stored.smooth
                : true,
        };
    }
    return result;
}

export function availableParameterSpecs(
    attractor: AttractorKey,
    parameters: AttractorParameters,
): AnimationParameterSpec[] {
    if (attractor !== 'custom') {
        return ATTRACTORS[attractor].spec.map(spec => ({
            ...spec,
            custom: false,
        }));
    }
    return Object.entries(parameters)
        .filter(([key]) => key !== '__dimensions')
        .sort((left, right) => {
            const byPresence = Number(right[1] !== 0) - Number(left[1] !== 0);
            return byPresence || left[0].localeCompare(right[0]);
        })
        .map(([key, value]) => customSpec(key, value));
}

export function customParameterSpec(
    axis: number,
    factors: number[],
    parameters: AttractorParameters,
): AnimationParameterSpec {
    const term = termFromFactors(factors);
    const key = coefficientKey(axis, term.key);
    return customSpec(key, parameters[key] ?? 0);
}

export function suggestedTarget(
    spec: AnimationParameterSpec,
    from: number,
): number {
    if (spec.key === 'rho') return from < 44 ? 60 : 24;
    if (spec.key === 'b' && spec.label === 'b') {
        return from >= 0.15 && from < 0.3 ? 0.16 : from + 0.05;
    }
    if (spec.custom) return from === 0 ? 0.1 : from * 1.25;
    const span = spec.max - spec.min;
    const direction = Math.abs(from - spec.max) >= Math.abs(from - spec.min)
        ? 1
        : -1;
    return Math.min(spec.max, Math.max(
        spec.min,
        from + direction * span * 0.2,
    ));
}

export function animationParametersAt(
    source: AttractorParameters,
    animation: ParameterAnimation,
    progress: number,
): AttractorParameters {
    if (animation.changes.length === 0) return source;
    const amount = interpolationAmount(progress, animation);
    const parameters = { ...source };
    for (const change of animation.changes) {
        const value = change.from + (change.to - change.from) * amount;
        parameters[change.key] = Number.isFinite(value) ? value : change.from;
    }
    return parameters;
}

export function isAvailableParameterKey(
    attractor: AttractorKey,
    parameters: AttractorParameters,
    key: string,
): boolean {
    if (attractor !== 'custom') {
        return ATTRACTORS[attractor].spec.some(spec => spec.key === key);
    }
    const dimensions = Number(parameters.__dimensions ?? 3);
    const match = /^(d(?:[xyzwvu]|x\d+))_(.+)$/u.exec(key);
    if (!match) return false;
    const axis = customAxisIndex(match[1]);
    const factors = polynomialFactors(match[2]);
    return axis >= 0 && axis < dimensions
        && factors !== null
        && factors.every(factor => factor >= 0 && factor < dimensions);
}

export function parameterFrameProgress(
    frame: number,
    totalFrames: number,
): number {
    if (totalFrames <= 1) return 1;
    return Math.min(1, Math.max(0, frame / (totalFrames - 1)));
}

export function interpolationAmount(
    progress: number,
    animation: Pick<ParameterAnimation, 'course' | 'smooth'>,
): number {
    const bounded = Math.min(1, Math.max(0, progress));
    const linear = animation.course === 'round-trip'
        ? 1 - Math.abs(2 * bounded - 1)
        : bounded;
    return animation.smooth
        ? linear * linear * (3 - 2 * linear)
        : linear;
}

function customSpec(key: string, value: number): AnimationParameterSpec {
    const separator = key.indexOf('_');
    const label = separator >= 0
        ? `${axisNameLabel(key.slice(0, separator))}: ${key.slice(separator + 1)}`
        : key;
    const magnitude = Math.max(1, Math.abs(value) * 2);
    return {
        key,
        label,
        min: -magnitude,
        max: magnitude,
        step: 0.01,
        defaultValue: value,
        custom: true,
    };
}

function axisNameLabel(value: string): string {
    const match = /^dx(\d+)$/u.exec(value);
    if (match) return axisName(Number(match[1]) - 1);
    return value;
}

function validStoredKey(attractor: AttractorKey, key: string): boolean {
    if (attractor !== 'custom') {
        return ATTRACTORS[attractor].spec.some(spec => spec.key === key);
    }
    return /^d(?:[xyzwvu]|x\d+)_\S+$/u.test(key);
}

function customAxisIndex(axis: string): number {
    const base = ['x', 'y', 'z', 'w', 'v', 'u'].indexOf(axis.slice(1));
    if (base >= 0) return base;
    const numeric = /^dx(\d+)$/u.exec(axis);
    return numeric ? Number(numeric[1]) - 1 : -1;
}

function polynomialFactors(term: string): number[] | null {
    if (term === 'one') return [];
    const names = term.includes('*')
        ? term.split('*')
        : /^(?:[wvu]|x(?:[4-9]|\d{2,}))$/u.test(term)
            ? [term]
            : term.match(/x[23]?|y[23]?|z[23]?/gu);
    const joined = term.includes('*') ? names?.join('*') : names?.join('');
    if (!names || joined !== term) return null;
    const result: number[] = [];
    for (const name of names) {
        const variable = name[0];
        const base = ['x', 'y', 'z', 'w', 'v', 'u'].indexOf(variable);
        const numeric = /^x(\d+)$/u.exec(name);
        const index = numeric ? Number(numeric[1]) - 1 : base;
        if (index < 0) return null;
        const count = numeric ? 1 : Number(name.slice(1) || 1);
        for (let repeat = 0; repeat < count; repeat++) result.push(index);
    }
    return result.length <= 3 ? result : null;
}

function isFinite(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
