<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { t } from '../i18n';
import type { LanguagePreference } from '../i18n';
import SliderControl from './SliderControl.vue';

defineProps<{
    autostart: boolean;
    language: LanguagePreference;
    frameRateLimit: number;
}>();

const emit = defineEmits<{
    'update:autostart': [value: boolean];
    'update:language': [value: LanguagePreference];
    'update:frameRateLimit': [value: number];
}>();

const settingsButton = ref<HTMLButtonElement | null>(null);
const dialog = ref<HTMLDialogElement | null>(null);
const autostartInput = ref<HTMLInputElement | null>(null);
let pointerStartedOnBackdrop = false;

function isBackdrop(event: MouseEvent | PointerEvent): boolean {
    const element = dialog.value;
    if (!element) {
        return false;
    }
    const rect = element.getBoundingClientRect();
    return (
        event.clientX < rect.left
        || event.clientX > rect.right
        || event.clientY < rect.top
        || event.clientY > rect.bottom
    );
}

async function openDialog(): Promise<void> {
    dialog.value?.showModal();
    await nextTick();
    autostartInput.value?.focus();
}

function closeDialog(): void {
    dialog.value?.close();
}

function restoreFocus(): void {
    settingsButton.value?.focus();
}

function onPointerDown(event: PointerEvent): void {
    pointerStartedOnBackdrop = isBackdrop(event);
}

function onClick(event: MouseEvent): void {
    if (pointerStartedOnBackdrop && isBackdrop(event)) {
        closeDialog();
    }
    pointerStartedOnBackdrop = false;
}

function updateAutostart(event: Event): void {
    emit('update:autostart', (event.target as HTMLInputElement).checked);
}

function updateLanguage(event: Event): void {
    emit(
        'update:language',
        (event.target as HTMLSelectElement).value as LanguagePreference,
    );
}

const frameRate = (value: number): boolean =>
    Number.isInteger(value) && value >= 1;
</script>

<template>
    <button
        ref="settingsButton"
        class="settings-button"
        type="button"
        aria-haspopup="dialog"
        @click="openDialog"
    >
        {{ t('Settings') }}
    </button>

    <dialog
        ref="dialog"
        class="settings-dialog"
        aria-labelledby="settings-title"
        @pointerdown="onPointerDown"
        @click="onClick"
        @close="restoreFocus"
    >
        <div class="settings-dialog__header">
            <h2 id="settings-title">{{ t('Settings') }}</h2>
            <button
                class="settings-dialog__close"
                type="button"
                :aria-label="t('Close settings')"
                @click="closeDialog"
            >
                ×
            </button>
        </div>

        <div class="settings-language">
            <label for="language">{{ t('Language') }}</label>
            <select id="language" :value="language" @change="updateLanguage">
                <option value="auto">{{ t('Auto (browser language)') }}</option>
                <option value="en">English</option>
                <option value="ru">Русский</option>
            </select>
        </div>

        <div class="settings-frame-rate">
            <SliderControl
                id="frame-rate-limit"
                :label="t('Frame rate limit (FPS)')"
                :model-value="frameRateLimit"
                :min="10"
                :max="240"
                :step="1"
                :default-value="60"
                integer
                :is-valid="frameRate"
                @update:model-value="emit('update:frameRateLimit', $event)"
            />
            <span class="settings-option__hint">
                {{ t('The browser cannot draw more frames than the display shows.') }}
            </span>
        </div>

        <label class="settings-option">
            <span class="settings-option__control">
                <input
                    ref="autostartInput"
                    type="checkbox"
                    :checked="autostart"
                    @change="updateAutostart"
                >
                <span>{{ t('Autostart') }}</span>
            </span>
            <span class="settings-option__hint">
                {{ t('Starts the simulation automatically the next time the page opens.') }}
            </span>
        </label>
    </dialog>
</template>
