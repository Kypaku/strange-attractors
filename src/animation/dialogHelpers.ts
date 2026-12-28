import { t } from '../i18n';

const PREVIEW_MAX_WIDTH = 480;
const PREVIEW_MAX_HEIGHT = 300;

export function animationError(reason: unknown): string {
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

export function previewSize(size: [number, number]): [number, number] {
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

export async function waitForPreviewTime(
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

export function formatFileSize(bytes: number): string {
    const units = ['B', 'KB', 'MB', 'GB'];
    let value = bytes;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit++;
    }
    return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

export const positiveInteger = (value: number): boolean =>
    Number.isFinite(value) && Number.isInteger(value) && value >= 1;
export const positiveNumber = (value: number): boolean =>
    Number.isFinite(value) && value > 0;
export const finiteNumber = (value: number): boolean => Number.isFinite(value);
