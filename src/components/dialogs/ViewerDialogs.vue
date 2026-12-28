<script setup lang="ts">
import type { LanguagePreference } from '../../i18n';
import type {
    TrajectoryMode,
    ViewerParameters,
    ViewerView,
} from '../../parameters/schema';
import type { StillRenderSource } from '../../render/stillTypes';
import RenderDialog from './RenderDialog.vue';
import SettingsDialog from './SettingsDialog.vue';

defineProps<{
    autostart: boolean;
    language: LanguagePreference;
    frameRateLimit: number;
    particleCount: number;
    trajectory: TrajectoryMode;
    view: ViewerView;
    getRenderSource: () => StillRenderSource | null;
}>();

const emit = defineEmits<{
    'update:autostart': [value: boolean];
    'update:language': [value: LanguagePreference];
    saveParameters: [];
    loadParameters: [value: ViewerParameters, onResult: (success: boolean) => void];
    restoreParameters: [];
    'update:frameRateLimit': [value: number];
    suspendRender: [value: boolean];
}>();
</script>

<template>
    <SettingsDialog
        :autostart="autostart"
        :language="language"
        :frame-rate-limit="frameRateLimit"
        @update:autostart="emit('update:autostart', $event)"
        @update:language="emit('update:language', $event)"
        @save-parameters="emit('saveParameters')"
        @load-parameters="(value, onResult) => emit('loadParameters', value, onResult)"
        @restore-parameters="emit('restoreParameters')"
        @update:frame-rate-limit="emit('update:frameRateLimit', $event)"
    />
    <RenderDialog
        :particle-count="particleCount"
        :trajectory="trajectory"
        :view="view"
        :get-source="getRenderSource"
        @suspend="emit('suspendRender', $event)"
    />
</template>
