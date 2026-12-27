<script setup lang="ts">
import { t } from '../i18n';

defineProps<{
    autoRotate: boolean;
    coordinateGrid: boolean;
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
                @change="emit('update:autoRotate', ($event.target as HTMLInputElement).checked)"
            >
            {{ t('Auto-rotate') }}
        </label>
        <label class="chk">
            <input
                id="coordinate-grid"
                type="checkbox"
                :checked="coordinateGrid"
                @change="emit('update:coordinateGrid', ($event.target as HTMLInputElement).checked)"
            >
            {{ t('Coordinate grid') }}
        </label>
    </div>
</template>
