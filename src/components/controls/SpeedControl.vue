<script setup lang="ts">
import { computed } from 'vue';
import { t } from '../../i18n';
import {
    DEFAULT_SPEED,
    isPositiveSpeed,
} from '../../parameters/schema';
import { STEPS_PER_SECOND } from '../../simulation/timing';
import { formatInteger } from '../../views/scale';
import SliderControl from './RangeSlider.vue';

const props = defineProps<{
    speed: number;
    maximum: boolean;
    stepsPerSecond: number;
}>();

const emit = defineEmits<{
    'update:speed': [value: number];
    'update:maximum': [value: boolean];
}>();

const reachedSpeed = computed(() => props.maximum
    ? props.stepsPerSecond
    : Math.round(props.speed * STEPS_PER_SECOND));
</script>

<template>
    <div class="speed-control">
        <SliderControl
            id="speed"
            :label="t('Speed')"
            :model-value="speed"
            :min="0.1"
            :max="100"
            :step="0.1"
            :default-value="DEFAULT_SPEED"
            logarithmic
            :disabled="maximum"
            :is-valid="isPositiveSpeed"
            @update:model-value="emit('update:speed', $event)"
        />
        <div class="speed-maximum">
            <span id="speed-rate" class="speed-rate">
                {{ formatInteger(reachedSpeed) }} {{ t('steps/s') }}
            </span>
            <label for="maximum-speed">
                {{ t('Maximum') }}
                <input
                    id="maximum-speed"
                    type="checkbox"
                    :checked="maximum"
                    @change="emit(
                        'update:maximum',
                        ($event.target as HTMLInputElement).checked,
                    )"
                >
            </label>
        </div>
    </div>
</template>
