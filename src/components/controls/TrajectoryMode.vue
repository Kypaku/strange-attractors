<script setup lang="ts">
import { t } from '../../i18n/index';
import type { TrajectoryMode } from '../../parameters/schema';

defineProps<{
    modelValue: TrajectoryMode;
    name: string;
}>();

const emit = defineEmits<{
    'update:modelValue': [value: TrajectoryMode];
}>();

function inputTrajectory(event: Event): TrajectoryMode {
    return (event.target as HTMLInputElement).value as TrajectoryMode;
}
</script>

<template>
    <fieldset class="trajectory-control">
        <legend>{{ t('Trajectories') }}</legend>
        <label>
            <input
                type="radio"
                :name="name"
                value="lines"
                :checked="modelValue === 'lines'"
                @change="emit('update:modelValue', inputTrajectory($event))"
            >
            <span>{{ t('Lines') }}</span>
        </label>
        <label>
            <input
                type="radio"
                :name="name"
                value="points"
                :checked="modelValue === 'points'"
                @change="emit('update:modelValue', inputTrajectory($event))"
            >
            <span>{{ t('Points') }}</span>
        </label>
    </fieldset>
</template>
