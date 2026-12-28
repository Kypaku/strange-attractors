<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { parseNumberInput } from '../../components/controls/numberInput';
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
import EquationRow from './EquationRow.vue';
import InlineNumberField from './InlineNumberField.vue';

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
const negative = coefficientDraft.negative;
const active = coefficientDraft.active;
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
    return value.trim() ? parseNumberInput(value) : 0;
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
        <div class="equation-editor">
            <EquationRow
                v-for="(axis, axisIndex) in POLYNOMIAL_AXES"
                :key="axis"
                :axis="axis"
                :axis-index="axisIndex"
                :draft="draft"
                :negative="negative"
                :active="active"
                @input="coefficientDraft.input"
                @focus="coefficientDraft.focus"
                @blur="coefficientDraft.blur"
                @toggle-sign="coefficientDraft.toggleSign"
                @remove="coefficientDraft.remove"
                @add="coefficientDraft.add"
            />
        </div>
        <div class="equation-start">
            <span>{{ t('Start point') }}</span>
            <label
                v-for="(axis, index) in ['x₀', 'y₀', 'z₀']"
                :key="axis"
            >
                <span>{{ axis }} =</span>
                <InlineNumberField
                    :value="draftStart[index]"
                    :label="axis"
                    :invalid="invalid(draftStart[index])"
                    @input="draftStart[index] = $event"
                />
            </label>
        </div>
        <div class="equation-actions">
            <button type="button" @click="close">{{ t('Cancel') }}</button>
            <button type="button" class="primary" @click="apply">{{ t('Apply') }}</button>
        </div>
    </dialog>
</template>
