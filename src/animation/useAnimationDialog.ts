import { computed, nextTick, reactive, ref, watch } from 'vue';
import type {
    AttractorKey,
    AttractorParameters,
} from '../attractors/definitions';
import { t } from '../i18n';
import type { TrajectoryMode } from '../parameters/schema';
import type { StillRenderSource } from '../render/stillTypes';
import { AnimationEncoder } from './encoder';
import {
    animationError,
    finiteNumber,
    formatFileSize,
    positiveInteger,
    positiveNumber,
    previewSize,
    waitForPreviewTime,
} from './dialogHelpers';
import {
    animationParametersAt,
    availableParameterSpecs,
    isAvailableParameterKey,
    parameterFrameProgress,
    suggestedTarget,
    type ParameterAnimation,
} from './parameters/changes';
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
    const parameterAttractor = ref<AttractorKey>('lorenz');
    const parameterValues = ref<AttractorParameters>({});
    const previewFrame = ref(0);
    const invalidMoment = ref<number | null>(null);
    const operationCancelled = ref(false);
    let renderer: AnimationFrameRenderer | null = null;
    let encoder: AnimationEncoder | null = null;
    let activeOperation = 0;
    let pointerStartedOnBackdrop = false;
    let scrubRenderer: AnimationFrameRenderer | null = null;
    let lastScrubFrame = -1;

    watch(settings, () => {
        saveAnimationSettings({ ...settings });
        if (status.value === 'done') resetResult();
        discardScrub();
    }, { deep: true });

    const actualSize = computed(() => resolveAnimationSize(settings));
    const usedSize = computed(() =>
        `${actualSize.value[0]}×${actualSize.value[1]}`,
    );
    const fileSize = computed(() =>
        formatFileSize(result.value?.blob.size ?? 0),
    );
    const parameterAnimation = computed(
        (): ParameterAnimation =>
            settings.parameterAnimations[parameterAttractor.value],
    );
    const parameterSpecs = computed(() => availableParameterSpecs(
        parameterAttractor.value,
        parameterValues.value,
    ));
    const previewValues = computed(() => animationParametersAt(
        parameterValues.value,
        parameterAnimation.value,
        parameterFrameProgress(previewFrame.value, totalAnimationFrames(settings)),
    ));

    async function openDialog(): Promise<void> {
        if (!remembered) {
            settings.speed = options.maximumSpeed ? 1 : options.speed;
            settings.particles = options.particleCount;
            settings.tail = options.tail;
            settings.trajectory = options.trajectory;
            remembered = true;
        }
        syncParameterSource();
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
        discardScrub();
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
                invalidMoment.value = renderer.takeInvalidMoment();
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
        scrubRenderer?.cancel();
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
        invalidMoment.value = null;
    }

    function onClose(): void {
        activeOperation++;
        cancel();
        renderer?.dispose();
        renderer = null;
        discardScrub();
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

    function syncParameterSource(): void {
        const source = options.getSource();
        if (!source) return;
        parameterAttractor.value = source.attractor;
        parameterValues.value = { ...source.parameters };
        const validChanges = parameterAnimation.value.changes.filter(
            change => isAvailableParameterKey(
                source.attractor,
                source.parameters,
                change.key,
            ),
        );
        if (validChanges.length !== parameterAnimation.value.changes.length) {
            parameterAnimation.value.changes = validChanges;
        }
        previewFrame.value = 0;
    }

    function addParameter(key: string): void {
        if (parameterAnimation.value.changes.some(change => change.key === key)) {
            return;
        }
        const from = parameterValues.value[key] ?? 0;
        const spec = parameterSpecs.value.find(item => item.key === key);
        const to = spec
            ? suggestedTarget(spec, from)
            : from === 0
                ? 0.1
                : from * 1.25;
        parameterAnimation.value.changes.push({ key, from, to });
    }

    function removeParameter(index: number): void {
        parameterAnimation.value.changes.splice(index, 1);
    }

    function setParameterValue(
        index: number,
        key: 'from' | 'to',
        value: number,
    ): void {
        const change = parameterAnimation.value.changes[index];
        if (change && Number.isFinite(value)) change[key] = value;
    }

    function setParameterCourse(value: 'one-way' | 'round-trip'): void {
        parameterAnimation.value.course = value;
    }

    function setParameterSmooth(value: boolean): void {
        parameterAnimation.value.smooth = value;
    }

    function setPreviewFrame(value: number): void {
        if (!Number.isFinite(value)) return;
        previewFrame.value = Math.round(Math.min(
            totalAnimationFrames(settings) - 1,
            Math.max(0, value),
        ));
    }

    async function seekPreview(frame: number): Promise<void> {
        if (busy.value) return;
        const source = options.getSource();
        if (!source) return;
        syncParameterSource();
        setPreviewFrame(frame);
        resetResult();
        discardScrubIfRewinding(previewFrame.value);
        status.value = 'previewing';
        suspend(true);
        try {
            if (!scrubRenderer) {
                scrubRenderer = new AnimationFrameRenderer(
                    source,
                    ...previewSize(resolveAnimationSize(settings)),
                    { ...settings },
                );
                previewHost.value?.replaceChildren(scrubRenderer.canvas);
                await scrubRenderer.prepare(value => {
                    progress.value = value;
                });
            }
            previewHost.value?.replaceChildren(scrubRenderer.canvas);
            await scrubRenderer.renderFrame(previewFrame.value);
            lastScrubFrame = previewFrame.value;
            invalidMoment.value = scrubRenderer.takeInvalidMoment();
            status.value = 'idle';
        } catch (reason) {
            if (isAnimationCancellation(reason)) {
                status.value = 'idle';
            } else {
                error.value = animationError(reason);
                status.value = 'error';
            }
            discardScrub();
        } finally {
            suspend(false);
        }
    }

    function discardScrub(): void {
        scrubRenderer?.dispose();
        scrubRenderer = null;
        lastScrubFrame = -1;
    }

    function discardScrubIfRewinding(frame: number): void {
        if (
            scrubRenderer
            && settings.content === 'particles'
            && frame < lastScrubFrame
        ) discardScrub();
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
        positiveInteger, positiveNumber, finiteNumber, parameterAttractor,
        parameterValues, parameterAnimation, parameterSpecs, previewValues,
        previewFrame, invalidMoment, addParameter, removeParameter,
        setParameterValue, setParameterCourse, setParameterSmooth,
        setPreviewFrame, seekPreview,
    };
}
