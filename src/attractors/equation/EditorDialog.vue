<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { ATTRACTORS } from '../definitions';
import type { AttractorParameters } from '../definitions';
import { t } from '../../i18n/index';
import type { AttractorParameterValues } from '../../parameters/schema';
import type { PolynomialStart } from './polynomial';
import {
    POLYNOMIAL_AXES,
    POLYNOMIAL_TERMS,
    coefficientKey,
    customPolynomial,
    halvorsenPolynomial,
    lorenzPolynomial,
    rosslerPolynomial,
} from './polynomial';
import { useCoefficientDraft } from './draft';

const props = defineProps<{
    parameters: AttractorParameters;
    start: PolynomialStart;
    sourceParameters: AttractorParameterValues;
}>();

const emit = defineEmits<{
    apply: [parameters: AttractorParameters, start: PolynomialStart];
}>();

const trigger = ref<HTMLButtonElement | null>(null);
const dialog = ref<HTMLDialogElement | null>(null);
const coefficientDraft = useCoefficientDraft(props.parameters);
const draft = coefficientDraft.draft;
const draftStart = ref<string[]>([]);
let pointerStartedOnBackdrop = false;

function text(value: number): string {
    return String(value);
}

function resetDraft(): void {
    coefficientDraft.set(props.parameters);
    draftStart.value = props.start.map(text);
}

resetDraft();

async function open(): Promise<void> {
    resetDraft();
    dialog.value?.showModal();
    await nextTick();
    dialog.value?.querySelector<HTMLInputElement>('input')?.focus();
}

function close(): void {
    dialog.value?.close();
}

function isBackdrop(event: MouseEvent | PointerEvent): boolean {
    const element = dialog.value;
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    return event.clientX < rect.left
        || event.clientX > rect.right
        || event.clientY < rect.top
        || event.clientY > rect.bottom;
}

function parse(value: string): number | null {
    const normalized = value.trim().replace(',', '.');
    if (!normalized) return 0;
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) {
        return null;
    }
    const number = Number(normalized);
    return Number.isFinite(number) ? number : null;
}

function invalid(value: string): boolean {
    return parse(value) === null;
}

function onPointerDown(event: PointerEvent): void {
    pointerStartedOnBackdrop = isBackdrop(event);
}

function onClick(event: MouseEvent): void {
    if (pointerStartedOnBackdrop && isBackdrop(event)) {
        close();
    }
    pointerStartedOnBackdrop = false;
}

function apply(): void {
    const values = coefficientDraft.resolve(parse);
    const start = draftStart.value.map(parse);
    if (values.some(value => value === null) || start.some(value => value === null)) {
        return;
    }
    const parameters = customPolynomial();
    POLYNOMIAL_TERMS.forEach((term, termIndex) => {
        POLYNOMIAL_AXES.forEach((axis, axisIndex) => {
            parameters[coefficientKey(axis, term.key)] =
                values[termIndex * 3 + axisIndex] as number;
        });
    });
    emit('apply', parameters, start as PolynomialStart);
    close();
}

function fillFrom(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const key = select.value;
    const source = props.sourceParameters;
    let parameters: AttractorParameters | null = null;
    if (key === 'lorenz') parameters = lorenzPolynomial(source.lorenz);
    if (key === 'rossler') parameters = rosslerPolynomial(source.rossler);
    if (key === 'halvorsen') parameters = halvorsenPolynomial(source.halvorsen);
    if (!parameters) return;
    coefficientDraft.set(parameters);
    draftStart.value = ATTRACTORS[key as 'lorenz' | 'rossler' | 'halvorsen']
        .start.map(text);
    select.value = '';
}

</script>

<template>
    <button
        ref="trigger"
        class="equation-edit"
        type="button"
        aria-haspopup="dialog"
        @click="open"
    >
        {{ t('Edit equation…') }}
    </button>

    <dialog
        ref="dialog"
        class="settings-dialog equation-dialog"
        aria-labelledby="equation-title"
        @pointerdown="onPointerDown"
        @click="onClick"
        @close="trigger?.focus()"
    >
        <div class="settings-dialog__header">
            <h2 id="equation-title">{{ t('Edit equation') }}</h2>
            <button
                class="settings-dialog__close"
                type="button"
                :aria-label="t('Close equation editor')"
                @click="close"
            >×</button>
        </div>
        <div class="equation-tools">
            <label for="equation-fill">{{ t('Fill from') }}</label>
            <select id="equation-fill" @change="fillFrom">
                <option value="">{{ t('Choose a system') }}</option>
                <option value="lorenz">{{ t('Lorenz') }}</option>
                <option value="rossler">{{ t('Rössler') }}</option>
                <option value="halvorsen">{{ t('Halvorsen') }}</option>
            </select>
            <button type="button" @click="coefficientDraft.clear">{{ t('Clear') }}</button>
        </div>
        <div class="equation-table-wrap">
            <table class="equation-table">
                <thead>
                    <tr>
                        <th scope="col">{{ t('Term') }}</th>
                        <th scope="col">dx/dt</th>
                        <th scope="col">dy/dt</th>
                        <th scope="col">dz/dt</th>
                    </tr>
                </thead>
                <tbody>
                    <template v-for="(term, termIndex) in POLYNOMIAL_TERMS" :key="term.key">
                        <tr
                            v-if="termIndex === 0 || term.degree !== POLYNOMIAL_TERMS[termIndex - 1].degree"
                            class="equation-degree"
                        >
                            <th colspan="4">{{ t('Degree') }} {{ term.degree }}</th>
                        </tr>
                        <tr>
                            <th scope="row">{{ term.label }}</th>
                            <td v-for="(axis, axisIndex) in POLYNOMIAL_AXES" :key="axis">
                                <input
                                    v-model="draft[termIndex][axisIndex]"
                                    type="text"
                                    inputmode="decimal"
                                    :aria-label="`${term.label}, ${axis}/dt`"
                                    :aria-invalid="invalid(draft[termIndex][axisIndex])"
                                    :class="{ invalid: invalid(draft[termIndex][axisIndex]) }"
                                    @focus="coefficientDraft.focus(termIndex, axisIndex)"
                                    @input="coefficientDraft.input(termIndex, axisIndex)"
                                    @blur="coefficientDraft.blur(termIndex, axisIndex)"
                                >
                            </td>
                        </tr>
                    </template>
                </tbody>
            </table>
        </div>
        <div class="equation-start">
            <span>{{ t('Start point') }}</span>
            <label v-for="(axis, index) in ['x0', 'y0', 'z0']" :key="axis">
                {{ axis }}
                <input
                    v-model="draftStart[index]"
                    type="text"
                    inputmode="decimal"
                    :aria-label="axis"
                    :aria-invalid="invalid(draftStart[index])"
                    :class="{ invalid: invalid(draftStart[index]) }"
                >
            </label>
        </div>
        <div class="equation-actions">
            <button type="button" @click="close">{{ t('Cancel') }}</button>
            <button type="button" class="primary" @click="apply">{{ t('Apply') }}</button>
        </div>
    </dialog>
</template>
