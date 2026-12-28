import { STEPS_PER_SECOND } from '../simulation/timing';

export interface AnimationTimeline {
    duration: number;
    fps: 30 | 60;
    speed: number;
    turns: number;
}

export function animationFrameCount(duration: number, fps: number): number {
    return Math.max(1, Math.round(duration * fps));
}

export function frameTime(frame: number, fps: number): number {
    return frame / fps;
}

export function motionStepsAt(time: number, speed: number): number {
    return Math.floor(time * STEPS_PER_SECOND * speed + 1e-9);
}

export function cameraTurnsAt(
    time: number,
    timeline: Pick<AnimationTimeline, 'duration' | 'turns'>,
): number {
    return timeline.turns * Math.min(1, time / timeline.duration);
}
