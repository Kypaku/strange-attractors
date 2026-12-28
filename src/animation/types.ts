export class AnimationCancelled extends Error {
    constructor() {
        super('Анимация отменена');
    }
}

export interface AnimationFrameProgress {
    frame: number;
    totalFrames: number;
    percent: number;
    elapsedMs: number;
}

export interface AnimationVideo {
    blob: Blob;
    extension: 'mp4' | 'webm';
    fileName: string;
}

export function throwIfCancelled(cancelled: boolean): void {
    if (cancelled) throw new AnimationCancelled();
}

export async function yieldToBrowser(): Promise<void> {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
}
