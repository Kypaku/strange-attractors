<script setup lang="ts">
import { computed } from 'vue';
import { findCustomPalette } from '../../palettes/custom';
import { t } from '../../i18n/index';
import {
    PALETTES,
    PALETTE_KEYS,
    paletteColor,
    rgbToHex,
} from '../../palettes/catalog';
import type {
    CustomPalette,
    PaletteSelection,
} from '../../palettes/catalog';
import PaletteEditorDialog from '../dialogs/PaletteEditor.vue';

const props = defineProps<{
    palette: PaletteSelection;
    customPalettes: readonly CustomPalette[];
    particleCount: number;
    singleColor: string;
}>();

const emit = defineEmits<{
    'update:palette': [value: PaletteSelection];
    'update:singleColor': [value: string];
    preview: [value: CustomPalette];
    restore: [];
    save: [value: CustomPalette];
    delete: [id: string];
}>();

function inputPalette(event: Event): PaletteSelection {
    return (event.target as HTMLSelectElement).value as PaletteSelection;
}

function inputSingleColor(event: Event): string {
    return (event.target as HTMLInputElement).value;
}

const previewColors = computed(() => {
    const count = Math.min(props.particleCount, 64);
    return Array.from({ length: count }, (_, index) => {
        const particleIndex = count === props.particleCount
            ? index
            : Math.floor(index * props.particleCount / count);
        return rgbToHex(paletteColor(
            props.palette,
            particleIndex,
            props.particleCount,
            props.singleColor,
            findCustomPalette(props.customPalettes, props.palette),
        ));
    });
});
</script>

<template>
    <label class="palette-label" for="palette">{{ t('Palette') }}</label>
    <div class="palette-select-row">
        <select
            id="palette"
            :value="palette"
            @change="emit('update:palette', inputPalette($event))"
        >
            <optgroup :label="t('Built-in palettes')">
                <option v-for="key in PALETTE_KEYS" :key="key" :value="key">
                    {{ t(PALETTES[key].name) }}
                </option>
            </optgroup>
            <optgroup v-if="customPalettes.length" :label="t('My palettes')">
                <option
                    v-for="custom in customPalettes"
                    :key="custom.id"
                    :value="`custom:${custom.id}`"
                >
                    {{ custom.name }}
                </option>
            </optgroup>
        </select>
        <PaletteEditorDialog
            :selection="palette"
            :palettes="customPalettes"
            :particle-count="particleCount"
            :single-color="singleColor"
            @preview="emit('preview', $event)"
            @cancel="emit('restore')"
            @save="emit('save', $event)"
            @delete="emit('delete', $event)"
        />
    </div>
    <div
        class="palette-preview"
        role="img"
        :aria-label="t('Particle colour preview')"
    >
        <span
            v-for="(color, index) in previewColors"
            :key="index"
            :style="{ backgroundColor: color }"
        ></span>
    </div>
    <div v-if="palette === 'single'" class="single-color-control">
        <label for="single-color">{{ t('Single colour') }}</label>
        <input
            id="single-color"
            type="color"
            :value="singleColor"
            @input="emit('update:singleColor', inputSingleColor($event))"
        >
    </div>
</template>
