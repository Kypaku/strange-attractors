<script setup lang="ts">
import SliderControl from '../../components/controls/RangeSlider.vue';
import { t } from '../../i18n/index';

defineProps<{
    dimensions: number;
    custom: boolean;
    error: string;
}>();

const emit = defineEmits<{
    choose: [event: Event];
    resize: [value: number];
}>();
</script>

<template>
    <div class="equation-dimensions">
        <label for="equation-dimensions">{{ t('Dimensions') }}</label>
        <select
            id="equation-dimensions"
            :value="custom ? 'other' : String(dimensions)"
            @change="emit('choose', $event)"
        >
            <option v-for="value in [2, 3, 4, 5, 6]" :key="value" :value="value">
                {{ value }}D
            </option>
            <option value="other">{{ t('Other…') }}</option>
        </select>
        <SliderControl
            v-if="custom"
            id="equation-dimension-count"
            :label="t('Dimension count')"
            :model-value="dimensions"
            :min="2"
            :max="Math.max(7, dimensions)"
            :step="1"
            :default-value="3"
            integer
            :is-valid="value => Number.isInteger(value) && value >= 2"
            @update:model-value="emit('resize', $event)"
        />
        <p v-if="dimensions > 6" class="equation-warning" role="status">
            {{ t('Large systems may be slow. Continue at your own risk.') }}
        </p>
        <p v-if="error" class="equation-error" role="alert">{{ error }}</p>
    </div>
</template>
