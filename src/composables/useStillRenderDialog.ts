import { nextTick, reactive, ref, watch } from 'vue';
import { t } from '../i18n/index';
import type { TrajectoryMode } from '../parameters/schema';
import {
    resolveStillSize,
    loadStillSettings,
    saveStillSettings,
} from '../render/stillSettings';
import { StillRenderer } from '../render/stillRenderer';
import {
    StillRenderCancelled,
    type StillRenderProgress,
    type StillRenderSource,
} from '../render/stillTypes';

interface DialogOptions {
    particleCount: number;
    trajectory: TrajectoryMode;
    getSource: () => StillRenderSource | null;
}

export function useStillRenderDialog(
    options: DialogOptions,
    suspend: (value: boolean) => void,
) {
    const button = ref<HTMLButtonElement | null>(null);
    const dialog = ref<HTMLDialogElement | null>(null);
    const sizeSelect = ref<HTMLSelectElement | null>(null);
    const preview = ref<HTMLElement | null>(null);
    const settings = reactive(
        loadStillSettings(options.particleCount, options.trajectory),
    );
    const status = ref<'idle' | 'running' | 'done' | 'error'>('idle');
    const progress = ref(0);
    const elapsed = ref('');
    const error = ref('');
    const outputName = ref('');
    let renderer: StillRenderer | null = null;
    let pointerStartedOnBackdrop = false;

    watch(settings, () => {
        saveStillSettings({ ...settings });
    }, { deep: true });

    async function openDialog(): Promise<void> {
        resetResult();
        dialog.value?.showModal();
        await nextTick();
        sizeSelect.value?.focus();
    }

    function closeDialog(): void {
        dialog.value?.close();
    }

    function isBackdrop(event: MouseEvent | PointerEvent): boolean {
        const element = dialog.value;
        if (!element) return false;
        const rect = element.getBoundingClientRect();
        return event.clientX < rect.left
            || event.clientX > rect.right
            || event.clientY < rect.top
            || event.clientY > rect.bottom;
    }

    function onPointerDown(event: PointerEvent): void {
        pointerStartedOnBackdrop = isBackdrop(event);
    }

    function onClick(event: MouseEvent): void {
        if (pointerStartedOnBackdrop && isBackdrop(event)) closeDialog();
        pointerStartedOnBackdrop = false;
    }

    function onClose(): void {
        cancelRender();
        resetResult();
        button.value?.focus();
    }

    function updateProgress(value: StillRenderProgress): void {
        progress.value = Math.round(value.percent);
        elapsed.value = `${(value.elapsedMs / 1000).toFixed(1)} s`;
    }

    async function startRender(): Promise<void> {
        if (status.value === 'running') return;
        resetResult();
        const source = options.getSource();
        if (!source) {
            error.value = t('The simulation is not ready yet.');
            status.value = 'error';
            return;
        }
        const [width, height] = resolveStillSize(
            settings,
            source.windowWidth,
            source.windowHeight,
        );
        status.value = 'running';
        suspend(true);
        try {
            renderer = new StillRenderer(source, width, height, { ...settings });
            await nextTick();
            preview.value?.replaceChildren(renderer.canvas);
            await renderer.render(updateProgress);
            outputName.value = `${source.attractor}-${width}x${height}.png`;
            status.value = 'done';
        } catch (reason) {
            renderer?.dispose();
            renderer = null;
            if (!(reason instanceof StillRenderCancelled)) {
                error.value = renderError(reason);
                status.value = 'error';
            } else {
                status.value = 'idle';
            }
        } finally {
            suspend(false);
        }
    }

    function cancelRender(): void {
        if (status.value !== 'running') return;
        renderer?.cancel();
        progress.value = 0;
    }

    function resetResult(): void {
        renderer?.dispose();
        renderer = null;
        preview.value?.replaceChildren();
        status.value = 'idle';
        progress.value = 0;
        elapsed.value = '';
        error.value = '';
        outputName.value = '';
    }

    function renderError(reason: unknown): string {
        const text = reason instanceof Error ? reason.message : '';
        if (text.startsWith('MAXIMUM_SIDE:')) {
            const side = text.slice('MAXIMUM_SIDE:'.length);
            return `${t('The graphics card cannot create this image. Largest possible side:')} ${side} px`;
        }
        if (text === 'FLOAT_TARGETS_UNSUPPORTED') {
            return t('This graphics card does not support floating-point render targets.');
        }
        return t('The picture could not be rendered. Please reduce its size or particle count.');
    }

    async function savePng(): Promise<void> {
        if (!renderer) return;
        const blob = await renderer.toBlob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = outputName.value;
        link.click();
        URL.revokeObjectURL(url);
    }

    function updateDimension(event: Event, key: 'width' | 'height'): void {
        const input = event.target as HTMLInputElement;
        const value = Number(input.value);
        if (!Number.isInteger(value) || value < 1) {
            input.value = String(settings[key]);
            return;
        }
        settings[key] = value;
    }

    function updateBrightness(value: number): void {
        settings.brightness = value;
        renderer?.setBrightness(value);
    }

    const positiveInteger = (value: number): boolean =>
        Number.isFinite(value) && Number.isInteger(value) && value >= 1;
    const positiveNumber = (value: number): boolean =>
        Number.isFinite(value) && value > 0;

    return {
        button, dialog, sizeSelect, preview, settings, status, progress,
        elapsed, error, positiveInteger, positiveNumber, openDialog,
        closeDialog, onPointerDown, onClick, onClose, startRender,
        cancelRender, savePng, updateDimension, updateBrightness,
    };
}
