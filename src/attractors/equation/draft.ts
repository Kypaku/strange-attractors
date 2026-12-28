import { ref } from 'vue';
import type { AttractorParameters } from '../definitions';
import {
    coefficientKey,
    customDimensions,
    formatPolynomialNumber,
    polynomialTerms,
    termFromFactors,
} from './polynomial';
import type { PolynomialTerm } from './polynomial';

export interface DraftTerm {
    term: PolynomialTerm;
    value: string;
    negative: boolean;
    exact: number;
    dirty: boolean;
}

export function useCoefficientDraft(
    parameters: AttractorParameters,
) {
    const dimensions = ref(customDimensions(parameters));
    const rows = ref<DraftTerm[][]>([]);

    function set(values: AttractorParameters): void {
        dimensions.value = customDimensions(values);
        rows.value = Array.from({ length: Math.max(dimensions.value, rows.value.length) },
            (_, axis) => polynomialTerms(values, axis).map(term => {
                const value = values[coefficientKey(axis, term.key)] ?? 0;
                return {
                    term,
                    value: formatPolynomialNumber(Math.abs(value)),
                    negative: value < 0,
                    exact: value,
                    dirty: false,
                };
            }),
        );
    }

    function resize(value: number): boolean {
        try {
            while (rows.value.length < value) rows.value.push([]);
            dimensions.value = value;
            return true;
        } catch {
            return false;
        }
    }

    function add(axis: number, term: PolynomialTerm): void {
        if (rows.value[axis].some(item => item.term.key === term.key)) return;
        rows.value[axis].push({
            term,
            value: '1',
            negative: false,
            exact: 1,
            dirty: true,
        });
    }

    function remove(axis: number, term: PolynomialTerm): void {
        rows.value[axis] = rows.value[axis].filter(
            item => item.term.key !== term.key,
        );
    }

    function input(axis: number, key: string, value: string): void {
        const item = rows.value[axis].find(entry => entry.term.key === key);
        if (!item) return;
        const trimmed = value.trimStart();
        if (trimmed.startsWith('-') || trimmed.startsWith('+')) {
            item.negative = trimmed.startsWith('-');
            item.value = trimmed.slice(1);
        } else {
            item.value = value;
        }
        item.dirty = true;
    }

    function toggleSign(axis: number, key: string): void {
        const item = rows.value[axis].find(entry => entry.term.key === key);
        if (item) item.negative = !item.negative;
    }

    function focus(axis: number, key: string): void {
        const item = rows.value[axis].find(entry => entry.term.key === key);
        if (item && !item.dirty) item.value = String(Math.abs(item.exact));
    }

    function blur(axis: number, key: string): void {
        const item = rows.value[axis].find(entry => entry.term.key === key);
        if (item && !item.dirty) {
            item.value = formatPolynomialNumber(Math.abs(item.exact));
        }
    }

    function clear(): void {
        for (let axis = 0; axis < dimensions.value; axis++) {
            rows.value[axis] = [];
        }
    }

    function present(axis: number): DraftTerm[] {
        return rows.value[axis].filter(
            item => item.term.factors.every(factor => factor < dimensions.value),
        );
    }

    function hasTerm(axis: number, term: PolynomialTerm): boolean {
        return rows.value[axis].some(item => item.term.key === term.key);
    }

    function resolve(
        parse: (value: string) => number | null,
    ): AttractorParameters | null {
        const result = { __dimensions: dimensions.value } as AttractorParameters;
        for (let axis = 0; axis < dimensions.value; axis++) {
            for (const item of rows.value[axis]) {
                if (item.term.factors.some(factor => factor >= dimensions.value)) {
                    continue;
                }
                const parsed = item.dirty
                    ? parse(item.value)
                    : Math.abs(item.exact);
                if (parsed === null) return null;
                if (!parsed) continue;
                result[coefficientKey(axis, item.term.key)] =
                    item.negative ? -parsed : parsed;
            }
        }
        return result;
    }

    set(parameters);
    return {
        dimensions,
        rows,
        set,
        resize,
        add,
        remove,
        input,
        toggleSign,
        focus,
        blur,
        clear,
        present,
        hasTerm,
        resolve,
        termFromFactors,
    };
}
