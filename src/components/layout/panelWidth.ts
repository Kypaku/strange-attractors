export const PANEL_WIDTH_STORAGE_KEY = 'strange-attractors:panel-width';
export const PANEL_OPEN_STORAGE_KEY = 'strange-attractors:panel-open';
export const MIN_PANEL_WIDTH = 200;
export const STANDARD_PANEL_WIDTH = 333;
export const MIN_PICTURE_WIDTH = 120;
export const NARROW_PANEL_BREAKPOINT = 700;

export interface PanelFreeArea {
    left: number;
    width: number;
    height: number;
}

export function standardPanelWidth(viewportWidth: number): number {
    return viewportWidth <= NARROW_PANEL_BREAKPOINT
        ? Math.min(240, Math.round(viewportWidth * 0.55))
        : STANDARD_PANEL_WIDTH;
}

export function maximumPanelWidth(viewportWidth: number): number {
    return Math.max(MIN_PANEL_WIDTH, viewportWidth - MIN_PICTURE_WIDTH);
}

export function clampPanelWidth(width: number, viewportWidth: number): number {
    return Math.min(
        maximumPanelWidth(viewportWidth),
        Math.max(MIN_PANEL_WIDTH, Math.round(width)),
    );
}

export function parseStoredPanelWidth(value: string | null): number | null {
    if (value === null || value.trim() === '') {
        return null;
    }
    const width = Number(value);
    return Number.isSafeInteger(width) && width >= MIN_PANEL_WIDTH
        ? width
        : null;
}

export function parseStoredPanelOpen(value: string | null): boolean {
    return value === 'true';
}

export function readStoredPanelOpen(read: () => string | null): boolean {
    try {
        return parseStoredPanelOpen(read());
    } catch {
        return false;
    }
}

export function panelFreeArea(
    viewportWidth: number,
    viewportHeight: number,
    panelRight: number,
    panelTop: number,
): PanelFreeArea {
    if (viewportWidth <= NARROW_PANEL_BREAKPOINT) {
        return {
            left: 0,
            width: Math.max(1, viewportWidth),
            height: Math.max(1, Math.min(viewportHeight, panelTop)),
        };
    }
    return {
        left: Math.max(0, panelRight),
        width: Math.max(1, viewportWidth - Math.max(0, panelRight)),
        height: Math.max(1, viewportHeight),
    };
}
