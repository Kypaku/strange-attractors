import { ref } from 'vue';
import type { Ref } from 'vue';
import type { AttractorParameters } from '../definitions';
import {
    POLYNOMIAL_AXES,
    POLYNOMIAL_TERMS,
    coefficientKey,
    formatPolynomialNumber,
} from './polynomial';

interface CoefficientDraft {
    draft: Ref<string[][]>;
    negative: Ref<boolean[][]>;
    active: Ref<boolean[][]>;
    set: (parameters: AttractorParameters) => void;
    clear: () => void;
    add: (term: number, axis: number) => void;
    remove: (term: number, axis: number) => void;
    toggleSign: (term: number, axis: number) => void;
    focus: (term: number, axis: number) => void;
    input: (term: number, axis: number, value: string) => void;
    blur: (term: number, axis: number) => void;
    resolve: (parse: (value: string) => number | null) => (number | null)[];
}

export function useCoefficientDraft(
    parameters: AttractorParameters,
): CoefficientDraft {
    const draft = ref<string[][]>([]);
    const exact = ref<number[][]>([]);
    const negative = ref<boolean[][]>([]);
    const active = ref<boolean[][]>([]);
    const dirty = new Set<string>();

    function set(values: AttractorParameters): void {
        exact.value = POLYNOMIAL_TERMS.map(term =>
            POLYNOMIAL_AXES.map(axis =>
                values[coefficientKey(axis, term.key)],
            ),
        );
        draft.value = exact.value.map(row =>
            row.map(value => formatPolynomialNumber(Math.abs(value))),
        );
        negative.value = exact.value.map(row => row.map(value => value < 0));
        active.value = exact.value.map(row => row.map(value => value !== 0));
        dirty.clear();
    }

    function clear(): void {
        POLYNOMIAL_TERMS.forEach((_term, term) => {
            POLYNOMIAL_AXES.forEach((_axis, axis) => {
                active.value[term][axis] = false;
                draft.value[term][axis] = '';
                dirty.add(`${term}:${axis}`);
            });
        });
    }

    function add(term: number, axis: number): void {
        active.value[term][axis] = true;
        draft.value[term][axis] = '1';
        negative.value[term][axis] = false;
        dirty.add(`${term}:${axis}`);
    }

    function remove(term: number, axis: number): void {
        active.value[term][axis] = false;
        draft.value[term][axis] = '';
        dirty.add(`${term}:${axis}`);
    }

    function toggleSign(term: number, axis: number): void {
        negative.value[term][axis] = !negative.value[term][axis];
    }

    function focus(term: number, axis: number): void {
        const key = `${term}:${axis}`;
        if (!dirty.has(key)) {
            draft.value[term][axis] = String(
                Math.abs(exact.value[term][axis]),
            );
        }
    }

    function input(term: number, axis: number, value: string): void {
        const trimmed = value.trimStart();
        if (trimmed.startsWith('-') || trimmed.startsWith('+')) {
            negative.value[term][axis] = trimmed.startsWith('-');
            draft.value[term][axis] = trimmed.slice(1);
        } else {
            draft.value[term][axis] = value;
        }
        dirty.add(`${term}:${axis}`);
    }

    function blur(term: number, axis: number): void {
        const key = `${term}:${axis}`;
        if (!dirty.has(key)) {
            draft.value[term][axis] =
                formatPolynomialNumber(Math.abs(exact.value[term][axis]));
        }
    }

    function resolve(
        parse: (value: string) => number | null,
    ): (number | null)[] {
        return draft.value.flatMap((row, term) =>
            row.map((value, axis) => {
                if (!active.value[term][axis]) return 0;
                const untouched = !dirty.has(`${term}:${axis}`);
                if (!untouched && !value.trim()) return 0;
                const number = untouched
                    ? Math.abs(exact.value[term][axis])
                    : parse(value);
                return number === null
                    ? null
                    : negative.value[term][axis] ? -number : number;
            }),
        );
    }

    set(parameters);
    return {
        draft,
        negative,
        active,
        set,
        clear,
        add,
        remove,
        toggleSign,
        focus,
        input,
        blur,
        resolve,
    };
}
