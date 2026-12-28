<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { usePaletteEditor } from '../../composables/usePaletteEditor';
import { t } from '../../i18n/index';
import type { CustomPalette, PaletteSelection } from '../../palettes/catalog';
import PaletteColorControl from '../palettes/ColorField.vue';

const props = defineProps<{
    selection: PaletteSelection;
    palettes: readonly CustomPalette[];
    particleCount: number;
    singleColor: string;
}>();

const emit = defineEmits<{
    preview: [palette: CustomPalette];
    cancel: [];
    save: [palette: CustomPalette];
    delete: [id: string];
}>();

const editButton = ref<HTMLButtonElement | null>(null);
const dialog = ref<HTMLDialogElement | null>(null);
const nameInput = ref<HTMLInputElement | null>(null);
const confirmingDelete = ref(false);
const {
    draft,
    editedId,
    nameError,
    previewColors,
    initialize,
    changeMode,
    changeColor,
    moveColor,
    removeColor,
    addColor,
    randomize,
    savedPalette,
} = usePaletteEditor(props, (palette) => emit('preview', palette));
let suppressCancel = false;
let pointerStartedOnBackdrop = false;

function isBackdrop(event: MouseEvent | PointerEvent): boolean {
    const element = dialog.value;
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    return event.clientX < rect.left
        || event.clientX > rect.right
        || event.clientY < rect.top
        || event.clientY > rect.bottom;
}

async function openDialog(): Promise<void> {
    initialize();
    confirmingDelete.value = false;
    suppressCancel = false;
    dialog.value?.showModal();
    await nextTick();
    nameInput.value?.focus();
    nameInput.value?.select();
}

function closeDialog(): void {
    dialog.value?.close();
}

function restoreFocus(): void {
    editButton.value?.focus();
    if (!suppressCancel) emit('cancel');
}

function onPointerDown(event: PointerEvent): void {
    pointerStartedOnBackdrop = isBackdrop(event);
}

function onClick(event: MouseEvent): void {
    if (pointerStartedOnBackdrop && isBackdrop(event)) closeDialog();
    pointerStartedOnBackdrop = false;
}

function save(): void {
    const palette = savedPalette();
    if (!palette) {
        nameInput.value?.focus();
        return;
    }
    suppressCancel = true;
    emit('save', palette);
    closeDialog();
}

function deletePalette(): void {
    if (!editedId.value) return;
    suppressCancel = true;
    emit('delete', editedId.value);
    closeDialog();
}
</script>

<template>
    <button
        ref="editButton"
        class="palette-editor-button"
        type="button"
        aria-haspopup="dialog"
        @click="openDialog"
    >
        {{ t('Edit palette') }}
    </button>
    <dialog
        ref="dialog"
        class="palette-editor-dialog"
        aria-labelledby="palette-editor-title"
        @pointerdown="onPointerDown"
        @click="onClick"
        @close="restoreFocus"
    >
        <div class="palette-editor-dialog__header">
            <h2 id="palette-editor-title">{{ t('Palette editor') }}</h2>
            <button
                class="settings-dialog__close"
                type="button"
                :aria-label="t('Close palette editor')"
                @click="closeDialog"
            >
                ×
            </button>
        </div>
        <div class="palette-editor-dialog__body">
            <label class="palette-editor-name" for="palette-name">
                <span>{{ t('Name') }}</span>
                <input
                    id="palette-name"
                    ref="nameInput"
                    v-model="draft.name"
                    type="text"
                    :aria-invalid="nameError"
                    @input="nameError = false"
                >
            </label>
            <p v-if="nameError" class="palette-editor-error" role="alert">
                {{ t('Enter a palette name.') }}
            </p>

            <div class="palette-editor-section-title">
                {{ t('Colours') }}
            </div>
            <div class="palette-editor-colors">
                <PaletteColorControl
                    v-for="(color, index) in draft.colors"
                    :key="`${index}-${color}`"
                    :color="color"
                    :index="index"
                    :first="index === 0"
                    :last="index === draft.colors.length - 1"
                    :removable="draft.colors.length > 1"
                    @change="changeColor(index, $event)"
                    @move="moveColor(index, $event)"
                    @remove="removeColor(index)"
                />
            </div>
            <div class="palette-editor-colour-actions">
                <button type="button" @click="addColor">{{ t('Add colour') }}</button>
                <button type="button" @click="randomize">
                    {{ t('Random colours') }}
                </button>
            </div>

            <fieldset class="palette-editor-mode">
                <legend>{{ t('How colours are given to particles') }}</legend>
                <label>
                    <input
                        type="radio"
                        value="cycle"
                        :checked="draft.mode === 'cycle'"
                        @change="changeMode('cycle')"
                    >
                    {{ t('In turn') }}
                </label>
                <label>
                    <input
                        type="radio"
                        value="gradient"
                        :checked="draft.mode === 'gradient'"
                        @change="changeMode('gradient')"
                    >
                    {{ t('Gradient') }}
                </label>
            </fieldset>

            <div class="palette-editor-section-title">
                {{ t('Particle preview') }}
            </div>
            <div
                class="palette-editor-preview"
                role="img"
                :aria-label="t('Particle colour preview')"
            >
                <span
                    v-for="(color, index) in previewColors"
                    :key="index"
                    :style="{ backgroundColor: color }"
                ></span>
            </div>
            <div v-if="editedId" class="palette-editor-delete">
                <template v-if="confirmingDelete">
                    <p>{{ t('Delete this palette permanently?') }}</p>
                    <div>
                        <button type="button" @click="confirmingDelete = false">
                            {{ t('Keep palette') }}
                        </button>
                        <button class="danger" type="button" @click="deletePalette">
                            {{ t('Delete') }}
                        </button>
                    </div>
                </template>
                <button
                    v-else
                    class="danger-link"
                    type="button"
                    @click="confirmingDelete = true"
                >
                    {{ t('Delete') }}
                </button>
            </div>
        </div>
        <div class="palette-editor-dialog__footer">
            <button type="button" @click="closeDialog">{{ t('Cancel') }}</button>
            <button type="button" @click="save">{{ t('Save') }}</button>
        </div>
    </dialog>
</template>
