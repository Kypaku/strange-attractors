export interface CameraFrame {
    position: readonly [number, number, number];
    target: readonly [number, number, number];
}

export interface FittedCameraFrame {
    target: readonly [number, number, number];
    distance: number;
}

export function relativeCameraResize(
    current: CameraFrame,
    previousFit: FittedCameraFrame,
    nextFit: FittedCameraFrame,
): CameraFrame {
    const positionOffset = current.position.map((value, index) =>
        value - current.target[index],
    );
    const distance = Math.hypot(...positionOffset);
    const direction = distance > 0
        ? positionOffset.map(value => value / distance)
        : [0, 0, 0];
    const panScale = previousFit.distance > 0
        ? nextFit.distance / previousFit.distance
        : 1;
    const zoomScale = previousFit.distance > 0
        ? distance / previousFit.distance
        : 1;
    const target = nextFit.target.map((value, index) =>
        value + (current.target[index] - previousFit.target[index]) * panScale,
    ) as [number, number, number];
    const resizedDistance = nextFit.distance * zoomScale;
    return {
        target,
        position: target.map((value, index) =>
            value + direction[index] * resizedDistance,
        ) as [number, number, number],
    };
}
