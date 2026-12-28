<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { parseNumberInput } from '../../components/controls/numberInput';
import { ATTRACTORS } from '../definitions';
import type { AttractorParameters } from '../definitions';
import { t } from '../../i18n/index';
import type { AttractorParameterValues } from '../../parameters/schema';
import {
    customDimensions,
    halvorsenPolynomial,
    hyperchaoticRosslerPolynomial,
    lorenzPolynomial,
    rosslerPolynomial,
    vanDerPolPolynomial,
    variableName,
} from './polynomial';
import type { PolynomialStart } from './polynomial';
import { useCoefficientDraft } from './draft';
import EquationRow from './EquationRow.vue';
import InlineNumberField from './InlineNumberField.vue';
import DimensionSelector from './DimensionSelector.vue';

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
const dimensions = coefficientDraft.dimensions;
const draftStart = ref<string[]>([]);
const customDimensionsMode = ref(false);
const error = ref('');
const visibleAxes = computed(() =>
    Array.from({ length: dimensions.value }, (_, index) => index),
);
let pointerStartedOnBackdrop = false;

function text(value: number): string {
    return String(value);
}

function resetDraft(): void {
    coefficientDraft.set(props.parameters);
    draftStart.value = props.start.map(text);
    customDimensionsMode.value = dimensions.value > 6;
    error.value = '';
}

resetDraft();

async function open(): Promise<void> {
    resetDraft();
    dialog.value?.showModal();
    await nextTick();
    dialog.value?.querySelector<HTMLInputElement>('input, select')?.focus();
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
    if (pointerStartedOnBackdrop && isBackdrop(event)) close();
    pointerStartedOnBackdrop = false;
}

function resize(next: number): void {
    if (!Number.isInteger(next) || next < 2) return;
    const previous = dimensions.value;
    try {
        while (draftStart.value.length < next) draftStart.value.push('0');
        if (!coefficientDraft.resize(next)) throw new Error('dimensions');
        error.value = '';
    } catch {
        draftStart.value.length = Math.min(draftStart.value.length, previous);
        coefficientDraft.resize(previous);
        error.value = t('The browser could not allocate this many dimensions.');
    }
}

function chooseDimensions(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    customDimensionsMode.value = value === 'other';
    if (value !== 'other') resize(Number(value));
}

function apply(): void {
    const parameters = coefficientDraft.resolve(parse);
    const start = draftStart.value
        .slice(0, dimensions.value)
        .map(parse);
    if (!parameters || start.some(value => value === null)) return;
    emit('apply', parameters, start as number[]);
    close();
}

function fillFrom(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const source = props.sourceParameters;
    let parameters: AttractorParameters | null = null;
    let start: readonly number[] = [];
    if (select.value === 'lorenz') {
        parameters = lorenzPolynomial(source.lorenz);
        start = ATTRACTORS.lorenz.start;
    } else if (select.value === 'rossler') {
        parameters = rosslerPolynomial(source.rossler);
        start = ATTRACTORS.rossler.start;
    } else if (select.value === 'halvorsen') {
        parameters = halvorsenPolynomial(source.halvorsen);
        start = ATTRACTORS.halvorsen.start;
    } else if (select.value === 'van-der-pol') {
        parameters = vanDerPolPolynomial();
        start = [0.1, 0];
    } else if (select.value === 'hyperchaotic-rossler') {
        parameters = hyperchaoticRosslerPolynomial();
        start = [-10, -6, 0, 10];
    }
    if (!parameters) return;
    coefficientDraft.set(parameters);
    draftStart.value = start.map(text);
    customDimensionsMode.value = customDimensions(parameters) > 6;
    error.value = '';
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
        <DimensionSelector
            :dimensions="dimensions"
            :custom="customDimensionsMode"
            :error="error"
            @choose="chooseDimensions"
            @resize="resize"
        />
        <div class="equation-tools">
            <label for="equation-fill">{{ t('Fill from') }}</label>
            <select id="equation-fill" @change="fillFrom">
                <option value="">{{ t('Choose a system') }}</option>
                <option value="lorenz">{{ t('Lorenz') }}</option>
                <option value="rossler">{{ t('Rössler') }}</option>
                <option value="halvorsen">{{ t('Halvorsen') }}</option>
                <option value="van-der-pol">{{ t('Van der Pol (2D)') }}</option>
                <option value="hyperchaotic-rossler">
                    {{ t('Hyperchaotic Rössler (4D)') }}
                </option>
            </select>
            <button type="button" @click="coefficientDraft.clear">
                {{ t('Clear') }}
            </button>
        </div>
        <div class="equation-editor">
            <EquationRow
                v-for="axis in visibleAxes"
                :key="axis"
                :axis="axis"
                :dimensions="dimensions"
                :terms="coefficientDraft.present(axis)"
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
            <label v-for="index in visibleAxes" :key="index">
                <span>{{ variableName(index) }}₀ =</span>
                <InlineNumberField
                    :value="draftStart[index]"
                    :label="`${variableName(index)}₀`"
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
