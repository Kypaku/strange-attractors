<script setup lang="ts">
import { t } from '../../i18n/index';

defineProps<{
    autoRotate: boolean;
    coordinateGrid: boolean;
    disabled: boolean;
}>();

const emit = defineEmits<{
    'update:autoRotate': [value: boolean];
    'update:coordinateGrid': [value: boolean];
}>();
</script>

<template>
    <div class="display-options">
        <label class="chk">
            <input
                id="autorot"
                type="checkbox"
                :checked="autoRotate"
                :disabled="disabled"
                @change="emit('update:autoRotate', ($event.target as HTMLInputElement).checked)"
            >
            {{ t('Auto-rotate') }}
        </label>
        <label class="chk">
            <input
                id="coordinate-grid"
                type="checkbox"
                :checked="coordinateGrid"
                :disabled="disabled"
                @change="emit('update:coordinateGrid', ($event.target as HTMLInputElement).checked)"
            >
            {{ t('Coordinate grid') }}
        </label>
    </div>
</template>
