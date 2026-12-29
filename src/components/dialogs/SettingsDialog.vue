<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { t } from '../../i18n/index';
import type { LanguagePreference } from '../../i18n/index';
import { readParametersFile } from '../../parameters/files';
import type { ViewerParameters } from '../../parameters/schema';
import SliderControl from '../controls/RangeSlider.vue';
import LinkCopyControl from './LinkCopyControl.vue';

defineProps<{
    autostart: boolean;
    language: LanguagePreference;
    frameRateLimit: number;
    getLink: () => string;
}>();

const emit = defineEmits<{
    'update:autostart': [value: boolean];
    'update:language': [value: LanguagePreference];
    saveParameters: [];
    loadParameters: [
        value: ViewerParameters,
        onResult: (success: boolean) => void,
    ];
    restoreParameters: [];
    'update:frameRateLimit': [value: number];
}>();

const settingsButton = ref<HTMLButtonElement | null>(null);
const dialog = ref<HTMLDialogElement | null>(null);
const autostartInput = ref<HTMLInputElement | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const parameterError = ref(false);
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
    parameterError.value = false;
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

function saveParameters(): void {
    parameterError.value = false;
    emit('saveParameters');
}

function chooseParameterFile(): void {
    fileInput.value?.click();
}

async function loadParameters(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
        return;
    }

    const parameters = await readParametersFile(file);
    if (!parameters) {
        parameterError.value = true;
        return;
    }
    parameterError.value = false;
    emit('loadParameters', parameters, (success) => {
        parameterError.value = !success;
    });
}

function restoreParameters(): void {
    parameterError.value = false;
    emit('restoreParameters');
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
    <a
        class="settings-button library-button"
        href="./library/index.html"
        target="_blank"
        rel="noopener noreferrer"
    >
        {{ t('Library') }}
    </a>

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

        <section class="settings-parameters" aria-labelledby="parameters-title">
            <h3 id="parameters-title">{{ t('Parameters') }}</h3>
            <div class="settings-parameters__actions">
                <button type="button" @click="saveParameters">
                    {{ t('Save to file') }}
                </button>
                <button type="button" @click="chooseParameterFile">
                    {{ t('Load from file') }}
                </button>
                <button type="button" @click="restoreParameters">
                    {{ t('Restore defaults') }}
                </button>
                <LinkCopyControl :get-link="getLink" />
            </div>
            <input
                ref="fileInput"
                class="settings-parameters__file"
                type="file"
                accept=".json,application/json"
                @change="loadParameters"
            >
            <p
                v-if="parameterError"
                class="settings-parameters__message"
                role="alert"
                aria-live="assertive"
            >
                {{ t('The parameter file is invalid and was not loaded.') }}
            </p>
        </section>
    </dialog>
</template>
