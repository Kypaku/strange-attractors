<script setup lang="ts">
import { t } from '../../../i18n';

defineProps<{
    paused: boolean;
    hasStarted: boolean;
}>();

const emit = defineEmits<{
    togglePause: [];
    reset: [];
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
    </div>
</template>
