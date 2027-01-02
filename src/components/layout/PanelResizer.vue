<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { t } from '../../i18n';
import {
    clampPanelWidth,
    maximumPanelWidth,
    MIN_PANEL_WIDTH,
    NARROW_PANEL_BREAKPOINT,
    PANEL_WIDTH_STORAGE_KEY,
    parseStoredPanelWidth,
    standardPanelWidth,
} from './panelWidth';

const grip = ref<HTMLElement | null>(null);
const preferredWidth = ref<number | null>(readWidth());
const viewportWidth = ref(window.innerWidth);
const dragging = ref(false);
const shownWidth = computed(() => clampPanelWidth(
    preferredWidth.value ?? standardPanelWidth(viewportWidth.value),
    viewportWidth.value,
));
const maximumWidth = computed(() => maximumPanelWidth(viewportWidth.value));
const narrow = computed(() =>
    viewportWidth.value <= NARROW_PANEL_BREAKPOINT,
);
let pointerId: number | null = null;
let pointerStart = 0;
let widthStart = 0;

function readWidth(): number | null {
    try {
        return parseStoredPanelWidth(
            window.localStorage.getItem(PANEL_WIDTH_STORAGE_KEY),
        );
    } catch {
        return null;
    }
}

function displayWidth(): void {
    if (narrow.value) {
        document.documentElement.style.removeProperty('--panel-width');
        return;
    }
    document.documentElement.style.setProperty(
        '--panel-width',
        `${shownWidth.value}px`,
    );
}

function savePreferredWidth(): void {
    try {
        if (
            preferredWidth.value === null
            || preferredWidth.value === standardPanelWidth(viewportWidth.value)
        ) {
            window.localStorage.removeItem(PANEL_WIDTH_STORAGE_KEY);
        } else {
            window.localStorage.setItem(
                PANEL_WIDTH_STORAGE_KEY,
                String(preferredWidth.value),
            );
        }
    } catch {
        // The active width remains usable when browser storage is unavailable.
    }
}

function setWidth(width: number): void {
    preferredWidth.value = clampPanelWidth(width, viewportWidth.value);
    displayWidth();
}

function resetWidth(): void {
    preferredWidth.value = null;
    displayWidth();
    savePreferredWidth();
}

function endDrag(event: PointerEvent): void {
    if (pointerId !== event.pointerId) {
        return;
    }
    pointerId = null;
    dragging.value = false;
    document.body.classList.remove('panel-resizing');
    if (grip.value?.hasPointerCapture(event.pointerId)) {
        grip.value.releasePointerCapture(event.pointerId);
    }
    savePreferredWidth();
}

function pointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    pointerId = event.pointerId;
    pointerStart = event.clientX;
    widthStart = shownWidth.value;
    dragging.value = true;
    document.body.classList.add('panel-resizing');
    grip.value?.setPointerCapture(event.pointerId);
}

function pointerMove(event: PointerEvent): void {
    if (pointerId !== event.pointerId) {
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    setWidth(widthStart + event.clientX - pointerStart);
}

function keydown(event: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) {
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Home') {
        resetWidth();
        return;
    }
    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    setWidth(shownWidth.value + direction * 10);
    savePreferredWidth();
}

function windowResize(): void {
    viewportWidth.value = window.innerWidth;
    if (narrow.value && pointerId !== null) {
        dragging.value = false;
        pointerId = null;
        document.body.classList.remove('panel-resizing');
    }
    displayWidth();
}

displayWidth();
onMounted(() => window.addEventListener('resize', windowResize));
onBeforeUnmount(() => {
    window.removeEventListener('resize', windowResize);
    document.body.classList.remove('panel-resizing');
    document.documentElement.style.removeProperty('--panel-width');
});
</script>

<template>
    <div
        v-if="!narrow"
        ref="grip"
        class="panel-resizer"
        :class="{ 'panel-resizer--dragging': dragging }"
        role="separator"
        aria-orientation="vertical"
        :aria-label="t('Resize control panel')"
        :title="t('Resize control panel')"
        :aria-valuemin="MIN_PANEL_WIDTH"
        :aria-valuemax="maximumWidth"
        :aria-valuenow="shownWidth"
        tabindex="0"
        @pointerdown="pointerDown"
        @pointermove="pointerMove"
        @pointerup="endDrag"
        @pointercancel="endDrag"
        @lostpointercapture="endDrag"
        @keydown="keydown"
        @dblclick.stop.prevent="resetWidth"
    ></div>
</template>

<style scoped>
.panel-resizer {
    position: fixed;
    z-index: 6;
    top: 0;
    left: var(--panel-width);
    bottom: 0;
    width: 8px;
    cursor: col-resize;
    outline: 0;
    touch-action: none;
}

.panel-resizer::after {
    position: absolute;
    top: 0;
    left: -1px;
    bottom: 0;
    width: 1px;
    background: #222a3a;
    content: '';
}

.panel-resizer:hover::after,
.panel-resizer:focus-visible::after,
.panel-resizer--dragging::after {
    background: #637294;
}

:global(body.panel-resizing),
:global(body.panel-resizing *) {
    cursor: col-resize !important;
    user-select: none !important;
}
</style>
