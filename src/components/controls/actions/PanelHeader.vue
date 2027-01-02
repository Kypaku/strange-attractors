<script setup lang="ts">
import { t } from '../../../i18n';

defineProps<{
    paused: boolean;
    hasStarted: boolean;
    controlsOpen: boolean;
}>();

const emit = defineEmits<{
    togglePause: [];
    reset: [];
    toggleControls: [];
}>();
</script>

<template>
    <h1>{{ t('Strange Attractors') }}</h1>
    <div class="sub">
        {{ t('Interactive visualization · fourth-order Runge–Kutta method') }}
    </div>
    <div class="btns">
        <button
            id="pause"
            :class="{ 'is-primary': !hasStarted || paused }"
            @click="emit('togglePause')"
        >
            {{ t(!hasStarted ? 'Start' : paused ? 'Resume' : 'Pause') }}
        </button>
        <button id="reset" @click="emit('reset')">{{ t('Reset') }}</button>
        <button
            id="controls-toggle"
            class="controls-toggle"
            type="button"
            :aria-expanded="controlsOpen"
            aria-controls="panel-content"
            @click="emit('toggleControls')"
        >
            {{ t('Controls') }}
            <span class="controls-toggle__arrow" aria-hidden="true">
                {{ controlsOpen ? '↓' : '↑' }}
            </span>
        </button>
    </div>
</template>
