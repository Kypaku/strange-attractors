import { computed, nextTick, reactive, ref, watch } from 'vue';
import { t } from '../i18n';
import type { TrajectoryMode } from '../parameters/schema';
import type { StillRenderSource } from '../render/stillTypes';
import { AnimationEncoder } from './encoder';
import {
    AnimationFrameRenderer,
    isAnimationCancellation,
    totalAnimationFrames,
} from './frameRenderer';
import {
    loadAnimationSettings,
    hasStoredAnimationSettings,
    resolveAnimationSize,
    saveAnimationSettings,
} from './settings';
import type { AnimationVideo } from './types';
import { yieldToBrowser } from './types';

interface DialogOptions {
    particleCount: number;
    tail: number;
    trajectory: TrajectoryMode;
    speed: number;
    maximumSpeed: boolean;
    getSource: () => StillRenderSource | null;
}

type AnimationStatus = 'idle' | 'preparing' | 'previewing'
    | 'encoding' | 'cancelling' | 'done' | 'error';

const PREVIEW_MAX_WIDTH = 480;
const PREVIEW_MAX_HEIGHT = 300;

export function useAnimationDialog(
    options: DialogOptions,
    suspend: (value: boolean) => void,
) {
    const button = ref<HTMLButtonElement | null>(null);
    const dialog = ref<HTMLDialogElement | null>(null);
    const contentSelect = ref<HTMLSelectElement | null>(null);
    const previewHost = ref<HTMLElement | null>(null);
    const video = ref<HTMLVideoElement | null>(null);
    const settings = reactive(loadAnimationSettings({
        particles: options.particleCount,
        tail: options.tail,
        trajectory: options.trajectory,
        speed: options.speed,
        maximumSpeed: options.maximumSpeed,
    }));
    let remembered = hasStoredAnimationSettings();
    const status = ref<AnimationStatus>('idle');
    const busy = computed(() =>
        ['preparing', 'previewing', 'encoding', 'cancelling'].includes(
            status.value,
        ),
    );
    const progress = ref(0);
    const frame = ref(0);
    const totalFrames = computed(() =>
        totalAnimationFrames(settings),
    );
    const estimated = ref('');
    const error = ref('');
    const result = ref<AnimationVideo | null>(null);
    const videoUrl = ref('');
    const operationCancelled = ref(false);
    let renderer: AnimationFrameRenderer | null = null;
    let encoder: AnimationEncoder | null = null;
    let activeOperation = 0;
    let pointerStartedOnBackdrop = false;

    watch(settings, () => {
        saveAnimationSettings({ ...settings });
        if (status.value === 'done') resetResult();
    }, { deep: true });

    const actualSize = computed(() => resolveAnimationSize(settings));
    const usedSize = computed(() =>
        `${actualSize.value[0]}×${actualSize.value[1]}`,
    );
    const fileSize = computed(() =>
        formatFileSize(result.value?.blob.size ?? 0),
    );

    async function openDialog(): Promise<void> {
        if (!remembered) {
            settings.speed = options.maximumSpeed ? 1 : options.speed;
            settings.particles = options.particleCount;
            settings.tail = options.tail;
            settings.trajectory = options.trajectory;
            remembered = true;
        }
        resetResult();
        dialog.value?.showModal();
        await nextTick();
        contentSelect.value?.focus();
    }

    function closeDialog(): void {
        cancel();
        dialog.value?.close();
    }

    async function createPreview(): Promise<void> {
        if (busy.value) return;
        await run('previewing');
    }

    async function createVideo(): Promise<void> {
        if (busy.value) return;
        await run('encoding');
    }

    async function run(kind: 'previewing' | 'encoding'): Promise<void> {
        resetResult();
        const source = options.getSource();
        if (!source) {
            error.value = t('The simulation is not ready yet.');
            status.value = 'error';
            return;
        }
        const [width, height] = kind === 'previewing'
            ? previewSize(resolveAnimationSize(settings))
            : resolveAnimationSize(settings);
        const operation = ++activeOperation;
        operationCancelled.value = false;
        status.value = kind;
        suspend(true);
        const started = performance.now();
        try {
            renderer = new AnimationFrameRenderer(
                source,
                width,
                height,
                { ...settings },
            );
            previewHost.value?.replaceChildren(renderer.canvas);
            if (kind === 'encoding') {
                encoder = await AnimationEncoder.create({
                    canvas: renderer.canvas,
                    width,
                    height,
                    fps: settings.fps,
                    cancelled: () => operationCancelled.value,
                });
            }
            status.value = 'preparing';
            await renderer.prepare((value) => {
                progress.value = value;
            });
            status.value = kind;
            for (let index = 0; index < totalAnimationFrames(settings); index++) {
                if (operationCancelled.value) break;
                await renderer.renderFrame(index);
                if (kind === 'encoding') await encoder!.addFrame(index);
                if (kind === 'previewing') {
                    await waitForPreviewTime(index, started, settings.fps);
                }
                updateProgress(index + 1, started);
                if (index % 2 === 0) await yieldToBrowser();
            }
            if (operationCancelled.value) {
                status.value = 'idle';
                return;
            }
            if (kind === 'encoding') {
                const blob = await encoder!.finish();
                const extension = encoder!.extension;
                result.value = {
                    blob,
                    extension,
                    fileName: `${source.attractor}-${width}x${height}-${settings.duration}s.${extension}`,
                };
                videoUrl.value = URL.createObjectURL(blob);
                status.value = 'done';
                progress.value = 100;
                await nextTick();
                await video.value?.play();
            } else {
                status.value = 'idle';
            }
        } catch (reason) {
            if (isAnimationCancellation(reason) || operationCancelled.value) {
                status.value = 'cancelling';
            } else {
                error.value = animationError(reason);
                status.value = 'error';
            }
        } finally {
            if (operation === activeOperation) {
                await encoder?.cancel();
                encoder = null;
                renderer?.dispose();
                renderer = null;
                suspend(false);
                if (status.value === 'cancelling') status.value = 'idle';
            }
        }
    }

    function cancel(): void {
        if (!['preparing', 'previewing', 'encoding'].includes(status.value)) {
            return;
        }
        operationCancelled.value = true;
        status.value = 'cancelling';
        renderer?.cancel();
        void encoder?.cancel();
        estimated.value = '';
        suspend(false);
    }

    function saveVideo(): void {
        const output = result.value;
        if (!output || !videoUrl.value) return;
        const link = document.createElement('a');
        link.href = videoUrl.value;
        link.download = output.fileName;
        link.click();
    }

    function resetResult(): void {
        video.value?.pause();
        if (videoUrl.value) URL.revokeObjectURL(videoUrl.value);
        videoUrl.value = '';
        result.value = null;
        previewHost.value?.replaceChildren();
        status.value = 'idle';
        progress.value = 0;
        frame.value = 0;
        estimated.value = '';
        error.value = '';
    }

    function onClose(): void {
        activeOperation++;
        cancel();
        renderer?.dispose();
        renderer = null;
        suspend(false);
        resetResult();
        button.value?.focus();
    }

    function onPointerDown(event: PointerEvent): void {
        pointerStartedOnBackdrop = isBackdrop(event);
    }

    function onClick(event: MouseEvent): void {
        if (pointerStartedOnBackdrop && isBackdrop(event)) closeDialog();
        pointerStartedOnBackdrop = false;
    }

    function updateDimension(event: Event, key: 'width' | 'height'): void {
        const input = event.target as HTMLInputElement;
        const value = Number(input.value);
        if (!positiveInteger(value)) {
            input.value = String(settings[key]);
            return;
        }
        settings[key] = value;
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

    function updateProgress(completed: number, started: number): void {
        frame.value = completed;
        progress.value = Math.round(completed / totalAnimationFrames(settings) * 100);
        const elapsed = performance.now() - started;
        const average = elapsed / Math.max(1, completed);
        estimated.value = `${Math.max(
            0,
            Math.ceil(average * (totalAnimationFrames(settings) - completed) / 1000),
        )}`;
    }

    return {
        button, dialog, contentSelect, previewHost, video, settings, status, busy,
        progress, frame, totalFrames, estimated, error, result, videoUrl,
        usedSize, fileSize, openDialog, closeDialog, onClose, onPointerDown,
        onClick, createPreview, createVideo, cancel, saveVideo, updateDimension,
        positiveInteger, positiveNumber, finiteNumber,
    };
}

function animationError(reason: unknown): string {
    const text = reason instanceof Error ? reason.message : '';
    if (text === 'WEBCODECS_UNSUPPORTED') {
        return t('This browser does not support WebCodecs video encoding.');
    }
    if (text === 'ENCODER_UNSUPPORTED') {
        return t('This browser cannot encode a video of this size.');
    }
    if (text.startsWith('MAXIMUM_SIDE:')) {
        return `${t('The graphics card cannot create this video. Largest possible side:')} ${
            text.slice('MAXIMUM_SIDE:'.length)
        } px`;
    }
    return t('The video could not be created. Try a smaller size or fewer points.');
}

function previewSize(size: [number, number]): [number, number] {
    const scale = Math.min(
        1,
        PREVIEW_MAX_WIDTH / size[0],
        PREVIEW_MAX_HEIGHT / size[1],
    );
    return [
        Math.max(2, Math.round(size[0] * scale / 2) * 2),
        Math.max(2, Math.round(size[1] * scale / 2) * 2),
    ];
}

async function waitForPreviewTime(
    frame: number,
    started: number,
    fps: number,
): Promise<void> {
    const target = started + (frame + 1) * 1000 / fps;
    while (performance.now() < target) {
        await new Promise<void>((resolve) =>
            window.requestAnimationFrame(() => resolve()),
        );
    }
}

function formatFileSize(bytes: number): string {
    const units = ['B', 'KB', 'MB', 'GB'];
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit++;
    }
    return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

const positiveInteger = (value: number): boolean =>
    Number.isFinite(value) && Number.isInteger(value) && value >= 1;
const positiveNumber = (value: number): boolean =>
    Number.isFinite(value) && value > 0;
const finiteNumber = (value: number): boolean => Number.isFinite(value);
