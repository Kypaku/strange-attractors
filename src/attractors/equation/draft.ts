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
    set: (parameters: AttractorParameters) => void;
    clear: () => void;
    focus: (term: number, axis: number) => void;
    input: (term: number, axis: number) => void;
    blur: (term: number, axis: number) => void;
    resolve: (parse: (value: string) => number | null) => (number | null)[];
}

export function useCoefficientDraft(
    parameters: AttractorParameters,
): CoefficientDraft {
    const draft = ref<string[][]>([]);
    const exact = ref<number[][]>([]);
    const dirty = new Set<string>();

    function set(values: AttractorParameters): void {
        exact.value = POLYNOMIAL_TERMS.map(term =>
            POLYNOMIAL_AXES.map(axis =>
                values[coefficientKey(axis, term.key)],
            ),
        );
        draft.value = exact.value.map(row => row.map(formatPolynomialNumber));
        dirty.clear();
    }

    function clear(): void {
        draft.value = POLYNOMIAL_TERMS.map(() => ['', '', '']);
        exact.value.forEach((row, term) => {
            row.forEach((_value, axis) => dirty.add(`${term}:${axis}`));
        });
    }

    function focus(term: number, axis: number): void {
        const key = `${term}:${axis}`;
        if (!dirty.has(key)) {
            draft.value[term][axis] = String(exact.value[term][axis]);
        }
    }

    function input(term: number, axis: number): void {
        dirty.add(`${term}:${axis}`);
    }

    function blur(term: number, axis: number): void {
        const key = `${term}:${axis}`;
        if (!dirty.has(key)) {
            draft.value[term][axis] =
                formatPolynomialNumber(exact.value[term][axis]);
        }
    }

    function resolve(
        parse: (value: string) => number | null,
    ): (number | null)[] {
        return draft.value.flatMap((row, term) =>
            row.map((value, axis) =>
                dirty.has(`${term}:${axis}`)
                    ? parse(value)
                    : exact.value[term][axis],
            ),
        );
    }

    set(parameters);
    return { draft, set, clear, focus, input, blur, resolve };
}
