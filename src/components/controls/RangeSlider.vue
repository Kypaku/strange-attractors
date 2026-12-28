<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { parseNumberInput } from './numberInput';

const props = defineProps<{
    id: string;
    label: string;
    modelValue: number;
    min: number;
    max: number;
    step: number;
    defaultValue: number;
    integer?: boolean;
    logarithmic?: boolean;
    disabled?: boolean;
    isValid: (value: number) => boolean;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: number];
}>();

const editing = ref(false);
const draft = ref('');
const field = ref<HTMLInputElement | null>(null);
const displayValue = computed(() => editing.value ? draft.value : formatValue());
const sliderValue = computed(() => props.logarithmic
    ? Math.log10(Math.min(props.max, Math.max(props.min, props.modelValue)))
    : props.modelValue);

function formatNumber(value: number): string {
    const absolute = Math.abs(value);
    return absolute >= 100
        ? value.toFixed(0)
        : absolute >= 10
            ? value.toFixed(1)
            : absolute >= 1
                ? value.toFixed(2)
                : absolute >= 0.01
                    ? value.toFixed(3)
                    : value.toFixed(4);
}

function formatValue(): string {
    if (props.integer) {
        return String(props.modelValue);
    }
    if (props.modelValue === props.defaultValue) {
        return formatNumber(props.modelValue);
    }
    const rounded = formatNumber(props.modelValue);
    return Number(rounded) === props.modelValue ? rounded : String(props.modelValue);
}

function parseDraft(): number | null {
    const value = parseNumberInput(draft.value);
    return value !== null && props.isValid(value) ? value : null;
}

function restore(): void {
    draft.value = String(props.modelValue);
}

async function focus(): Promise<void> {
    editing.value = true;
    draft.value = String(props.modelValue);
    await nextTick();
    field.value?.select();
}

async function commit(): Promise<void> {
    const value = parseDraft();
    if (value === null) {
        restore();
        return;
    }
    if (value === props.modelValue) {
        restore();
        return;
    }

    emit('update:modelValue', value);
    await nextTick();
    if (props.modelValue === value) {
        draft.value = String(value);
    } else {
        restore();
    }
}

async function blur(): Promise<void> {
    await commit();
    editing.value = false;
    restore();
}

function cancel(event: KeyboardEvent): void {
    event.preventDefault();
    restore();
    field.value?.blur();
}

function stepValue(event: KeyboardEvent, direction: number): void {
    event.preventDefault();
    const value = parseDraft() ?? props.modelValue;
    const stepped = Number((value + direction * props.step).toPrecision(15));
    draft.value = String(stepped);
}

function keydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
        event.preventDefault();
        void commit();
    } else if (event.key === 'Escape') {
        cancel(event);
    } else if (event.key === 'ArrowUp') {
        stepValue(event, 1);
    } else if (event.key === 'ArrowDown') {
        stepValue(event, -1);
    }
}

function sliderInput(event: Event): void {
    const sliderValue = Number((event.target as HTMLInputElement).value);
    const value = props.logarithmic
        ? Number((10 ** sliderValue).toPrecision(4))
        : sliderValue;
    emit('update:modelValue', value);
}

watch(
    () => props.modelValue,
    () => {
        if (!editing.value) {
            restore();
        }
    },
);
</script>

<template>
    <div class="slider-control">
        <div class="lv">
            <label :for="id">{{ label }}</label>
            <input
                :id="`${id}-value`"
                ref="field"
                class="control-value"
                type="text"
                inputmode="decimal"
                role="spinbutton"
                :aria-label="label"
                :aria-valuenow="modelValue"
                :disabled="disabled"
                :value="displayValue"
                @focus="focus"
                @input="draft = ($event.target as HTMLInputElement).value"
                @keydown="keydown"
                @blur="blur"
            >
        </div>
        <input
            :id="id"
            type="range"
            :aria-label="label"
            :min="logarithmic ? Math.log10(min) : min"
            :max="logarithmic ? Math.log10(max) : max"
            :step="logarithmic ? 0.001 : step"
            :value="sliderValue"
            :disabled="disabled"
            @input="sliderInput"
        >
    </div>
</template>
