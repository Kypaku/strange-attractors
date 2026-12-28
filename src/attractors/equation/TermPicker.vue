<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { t } from '../../i18n/index';
import type { PolynomialTerm } from './polynomial';
import { termFromFactors, variableName } from './polynomial';

const props = defineProps<{
    equationLabel: string;
    dimensions: number;
}>();

const emit = defineEmits<{
    add: [term: PolynomialTerm];
}>();

const trigger = ref<HTMLButtonElement | null>(null);
const dialog = ref<HTMLDialogElement | null>(null);
const factors = ref<number[]>([]);
const term = computed(() => termFromFactors(factors.value));
const coordinates = computed(() =>
    Array.from({ length: props.dimensions }, (_, index) => index),
);
let pointerStartedOnBackdrop = false;

function isBackdrop(event: MouseEvent | PointerEvent): boolean {
    const rect = dialog.value?.getBoundingClientRect();
    return Boolean(rect && (
        event.clientX < rect.left
        || event.clientX > rect.right
        || event.clientY < rect.top
        || event.clientY > rect.bottom
    ));
}

async function open(): Promise<void> {
    factors.value = [];
    dialog.value?.showModal();
    await nextTick();
    dialog.value?.querySelector<HTMLSelectElement>('select')?.focus();
}

function close(): void {
    dialog.value?.close();
}

function chooseFactor(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value !== '' && factors.value.length < 3) {
        factors.value.push(Number(value));
    }
    (event.target as HTMLSelectElement).value = '';
}

function choose(): void {
    emit('add', term.value);
    close();
}

function onClick(event: MouseEvent): void {
    if (pointerStartedOnBackdrop && isBackdrop(event)) close();
    pointerStartedOnBackdrop = false;
}
</script>

<template>
    <button
        ref="trigger"
        class="equation-add-term"
        type="button"
        aria-haspopup="dialog"
        @click="open"
    >+ {{ t('term') }}</button>
    <dialog
        ref="dialog"
        class="settings-dialog equation-term-picker"
        :aria-label="`${t('Add term')}: ${equationLabel}`"
        @pointerdown="pointerStartedOnBackdrop = isBackdrop($event)"
        @click="onClick"
        @close="trigger?.focus()"
    >
        <div class="settings-dialog__header">
            <h2>{{ t('Add term') }}</h2>
            <button
                class="settings-dialog__close"
                type="button"
                :aria-label="t('Close term list')"
                @click="close"
            >×</button>
        </div>
        <div class="equation-term-picker__content">
            <p class="equation-term-picker__hint">{{ t('Choose up to three factors') }}</p>
            <div class="equation-term-picker__factors">
                <button
                    v-for="(factor, index) in factors"
                    :key="`${factor}-${index}`"
                    type="button"
                    :aria-label="`${t('Remove factor')} ${variableName(factor)}`"
                    @click="factors.splice(index, 1)"
                >{{ variableName(factor) }} ×</button>
                <select
                    v-if="factors.length < 3"
                    :aria-label="t('Choose a factor')"
                    @change="chooseFactor"
                >
                    <option value="">{{ t('Factor') }}</option>
                    <option
                        v-for="coordinate in coordinates"
                        :key="coordinate"
                        :value="coordinate"
                    >{{ variableName(coordinate) }}</option>
                </select>
            </div>
            <output class="equation-term-picker__preview">{{ term.label }}</output>
            <button type="button" class="primary" @click="choose">
                {{ t('Add') }} {{ term.label }}
            </button>
        </div>
    </dialog>
</template>
