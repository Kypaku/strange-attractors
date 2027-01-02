<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import PanelHeader from '../controls/actions/PanelHeader.vue';
import {
    NARROW_PANEL_BREAKPOINT,
    PANEL_OPEN_STORAGE_KEY,
    readStoredPanelOpen,
} from './panelWidth';

defineProps<{
    paused: boolean;
    hasStarted: boolean;
}>();

const emit = defineEmits<{
    togglePause: [];
    reset: [];
}>();

const narrow = ref(window.innerWidth <= NARROW_PANEL_BREAKPOINT);
const controlsOpen = ref(readStoredPanelOpen(
    () => window.localStorage.getItem(PANEL_OPEN_STORAGE_KEY),
));

function onResize(): void {
    narrow.value = window.innerWidth <= NARROW_PANEL_BREAKPOINT;
}

function toggleControls(): void {
    controlsOpen.value = !controlsOpen.value;
    try {
        window.localStorage.setItem(
            PANEL_OPEN_STORAGE_KEY,
            String(controlsOpen.value),
        );
    } catch {
        // The sheet remains usable when browser storage is unavailable.
    }
}

window.addEventListener('resize', onResize);
onBeforeUnmount(() => window.removeEventListener('resize', onResize));
</script>

<template>
    <div id="panel" :class="{ 'panel--open': controlsOpen }">
        <PanelHeader
            :paused="paused"
            :has-started="hasStarted"
            :controls-open="controlsOpen"
            @toggle-pause="emit('togglePause')"
            @reset="emit('reset')"
            @toggle-controls="toggleControls"
        />
        <div
            id="panel-content"
            :aria-hidden="narrow && !controlsOpen"
            :inert="narrow && !controlsOpen"
        >
            <slot />
        </div>
    </div>
</template>
