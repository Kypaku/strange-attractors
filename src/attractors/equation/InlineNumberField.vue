<script setup lang="ts">
import { nextTick } from 'vue';

defineProps<{
    value: string;
    label: string;
    invalid?: boolean;
}>();

const emit = defineEmits<{
    input: [value: string];
    focus: [];
    blur: [];
}>();

function onInput(event: Event): void {
    emit('input', (event.target as HTMLInputElement).value);
}

async function onFocus(event: FocusEvent): Promise<void> {
    const field = event.target as HTMLInputElement;
    emit('focus');
    await nextTick();
    field.select();
}
</script>

<template>
    <span class="equation-number-shell">
        <span class="equation-number-measure" aria-hidden="true">{{ value || ' ' }}</span>
        <input
            class="equation-number"
            type="text"
            inputmode="decimal"
            :value="value"
            :aria-label="label"
            :aria-invalid="invalid || undefined"
            :class="{ invalid }"
            @input="onInput"
            @focus="onFocus"
            @blur="emit('blur')"
        >
    </span>
</template>
