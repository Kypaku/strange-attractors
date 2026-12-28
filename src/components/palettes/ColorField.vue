<script setup lang="ts">
import { t } from '../../i18n/index';
import { normalizeHexColor } from '../../palettes/catalog';

const props = defineProps<{
    color: string;
    index: number;
    first: boolean;
    last: boolean;
    removable: boolean;
}>();

const emit = defineEmits<{
    change: [color: string];
    move: [direction: -1 | 1];
    remove: [];
}>();

function updateHex(event: Event): void {
    const input = event.target as HTMLInputElement;
    const color = normalizeHexColor(input.value);
    if (!color) {
        input.value = props.color;
        return;
    }
    input.value = color;
    emit('change', color);
}

function updatePicker(event: Event): void {
    emit('change', (event.target as HTMLInputElement).value);
}
</script>

<template>
    <div class="palette-color-control">
        <input
            class="palette-color-control__picker"
            type="color"
            :value="color"
            :aria-label="t('Choose colour')"
            @input="updatePicker"
        >
        <input
            class="palette-color-control__hex"
            type="text"
            :value="color"
            :aria-label="t('Hex colour')"
            spellcheck="false"
            @change="updateHex"
        >
        <div class="palette-color-control__actions">
            <button
                type="button"
                :disabled="first"
                :aria-label="t('Move colour up')"
                @click="emit('move', -1)"
            >
                ↑
            </button>
            <button
                type="button"
                :disabled="last"
                :aria-label="t('Move colour down')"
                @click="emit('move', 1)"
            >
                ↓
            </button>
            <button
                type="button"
                :disabled="!removable"
                :aria-label="t('Remove colour')"
                @click="emit('remove')"
            >
                ×
            </button>
        </div>
    </div>
</template>
