<script setup lang="ts">
import type { LanguagePreference } from '../../i18n';
import type {
    TrajectoryMode,
    ViewerParameters,
    ViewerView,
} from '../../parameters/schema';
import type { StillRenderSource } from '../../render/stillTypes';
import AnimationDialog from './AnimationDialog.vue';
import RenderDialog from './RenderDialog.vue';
import SettingsDialog from './SettingsDialog.vue';

defineProps<{
    autostart: boolean;
    language: LanguagePreference;
    frameRateLimit: number;
    particleCount: number;
    tail: number;
    speed: number;
    maximumSpeed: boolean;
    trajectory: TrajectoryMode;
    view: ViewerView;
    getRenderSource: () => StillRenderSource | null;
    getLink: () => string;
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
        :get-link="getLink"
        @update:autostart="emit('update:autostart', $event)"
        @update:language="emit('update:language', $event)"
        @save-parameters="emit('saveParameters')"
        @load-parameters="(value, onResult) => emit('loadParameters', value, onResult)"
        @restore-parameters="emit('restoreParameters')"
        @update:frame-rate-limit="emit('update:frameRateLimit', $event)"
    />
    <div class="viewer-dialog-actions">
        <RenderDialog
            :particle-count="particleCount"
            :trajectory="trajectory"
            :view="view"
            :get-source="getRenderSource"
            @suspend="emit('suspendRender', $event)"
        />
        <AnimationDialog
            :particle-count="particleCount"
            :tail="tail"
            :trajectory="trajectory"
            :speed="speed"
            :maximum-speed="maximumSpeed"
            :view="view"
            :get-source="getRenderSource"
            @suspend="emit('suspendRender', $event)"
        />
    </div>
</template>
