<script setup lang="ts">
import { computed, nextTick } from 'vue';

const props = defineProps<{
    value: string;
    label: string;
    invalid?: boolean;
}>();

const emit = defineEmits<{
    input: [value: string];
    focus: [];
    blur: [];
}>();

const width = computed(() => `${Math.max(2, props.value.length)}ch`);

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
    <input
        class="equation-number"
        type="text"
        inputmode="decimal"
        :value="value"
        :style="{ width }"
        :aria-label="label"
        :aria-invalid="invalid || undefined"
        :class="{ invalid }"
        @input="onInput"
        @focus="onFocus"
        @blur="emit('blur')"
    >
</template>
