import * as THREE from 'three';
import { t } from '../i18n/index';
import type {
    ProjectionKey,
    VisibleProjections,
} from '../parameters/schema';
import { drawPlotGrid } from '../render/plotGrid';
import { niceStep } from './scale';

const PROJECTIONS: readonly ProjectionKey[] = ['xy', 'xz', 'yz'];
const FPS_RESERVE_HEIGHT = 28;
const TILE_GAP = 8;
const MINIMUM_SIZE = 1;

interface Tile {
    left: number;
    top: number;
    width: number;
    height: number;
}

interface ProjectionScale {
    horizontalMinimum: number;
    horizontalMaximum: number;
    verticalMinimum: number;
    verticalMaximum: number;
    horizontalStep: number;
    verticalStep: number;
    initialized: boolean;
}

interface ProjectionView {
    tile: Tile;
    plot: Tile;
    left: number;
    right: number;
    bottom: number;
    top: number;
}

const HORIZONTAL_INDEX: Record<ProjectionKey, 0 | 1> = {
    xy: 0,
    xz: 0,
    yz: 1,
};
const VERTICAL_INDEX: Record<ProjectionKey, 1 | 2> = {
    xy: 1,
    xz: 2,
    yz: 2,
};
const HORIZONTAL_LABEL: Record<ProjectionKey, string> = {
    xy: 'x',
    xz: 'x',
    yz: 'y',
};
const VERTICAL_LABEL: Record<ProjectionKey, string> = {
    xy: 'y',
    xz: 'z',
    yz: 'z',
};

function createScale(): ProjectionScale {
    return {
        horizontalMinimum: -1,
        horizontalMaximum: 1,
        verticalMinimum: -1,
        verticalMaximum: 1,
        horizontalStep: 0.5,
        verticalStep: 0.5,
        initialized: false,
    };
}

function boundsValues(bounds: THREE.Box3): readonly number[] {
    return [
        bounds.min.x,
        bounds.max.x,
        bounds.min.y,
        bounds.max.y,
        bounds.min.z,
        bounds.max.z,
    ];
}

export class ProjectionGraphRenderer {
    private readonly canvas = document.createElement('canvas');
    private readonly context: CanvasRenderingContext2D;
    private readonly cameras: Record<ProjectionKey, THREE.OrthographicCamera> = {
        xy: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10000),
        xz: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10000),
        yz: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10000),
    };
    private readonly scales: Record<ProjectionKey, ProjectionScale> = {
        xy: createScale(),
        xz: createScale(),
        yz: createScale(),
    };
    private readonly views: Record<ProjectionKey, ProjectionView> = {
        xy: this.createView(),
        xz: this.createView(),
        yz: this.createView(),
    };
    private projections: VisibleProjections = { xy: true, xz: true, yz: true };
    private activeKeys: ProjectionKey[] = [...PROJECTIONS];
    private active = false;
    private width = 1;
    private height = 1;
    private pixelRatio = 1;
    private origin: readonly [number, number, number] = [0, 0, 0];

    constructor(
        private readonly host: HTMLElement,
        private readonly renderer: THREE.WebGLRenderer,
        private readonly scene: THREE.Scene,
    ) {
        this.canvas.id = 'projection-graphs';
        this.canvas.setAttribute('aria-label', t('Coordinate projections'));
        this.canvas.style.position = 'fixed';
        this.canvas.style.top = '0';
        this.canvas.style.pointerEvents = 'none';
        const context = this.canvas.getContext('2d');
        if (!context) {
            throw new Error('Не удалось создать поверхность 2D-проекций');
        }
        this.context = context;
    }

    setOptions(value: VisibleProjections): void {
        this.projections = { ...value };
        this.activeKeys = PROJECTIONS.filter((key) => value[key]);
        this.rebuildLayout();
        for (const key of PROJECTIONS) {
            if (this.projections[key]) {
                this.scales[key].initialized = false;
            }
        }
    }

    setActive(value: boolean): void {
        this.active = value;
        if (value) {
            if (!this.canvas.isConnected) {
                this.host.appendChild(this.canvas);
            }
        } else {
            this.canvas.remove();
            this.renderer.setScissorTest(false);
            this.renderer.setViewport(0, 0, this.width, this.height);
        }
    }

    reset(bounds: THREE.Box3, origin: readonly [number, number, number]): void {
        this.origin = [...origin];
        for (const key of PROJECTIONS) {
            this.scales[key].initialized = false;
        }
        this.updateScales(bounds);
    }

    resize(left: number, width: number, height: number): void {
        this.width = Math.max(MINIMUM_SIZE, width);
        this.height = Math.max(MINIMUM_SIZE, height);
        this.pixelRatio = Math.max(1, Math.min(window.devicePixelRatio, 2));
        this.canvas.style.left = `${left}px`;
        this.canvas.style.width = `${this.width}px`;
        this.canvas.style.height = `${this.height}px`;
        this.canvas.width = Math.round(this.width * this.pixelRatio);
        this.canvas.height = Math.round(this.height * this.pixelRatio);
        this.rebuildLayout();
    }

    render(bounds: THREE.Box3): void {
        if (!this.active || this.activeKeys.length === 0) {
            return;
        }
        this.canvas.setAttribute('aria-label', t('Coordinate projections'));
        this.updateScales(bounds);
        const context = this.context;
        context.setTransform(
            this.pixelRatio,
            0,
            0,
            this.pixelRatio,
            0,
            0,
        );
        context.clearRect(0, 0, this.width, this.height);
        this.renderer.setViewport(0, 0, this.width, this.height);
        this.renderer.setScissor(0, 0, this.width, this.height);
        this.renderer.setScissorTest(true);
        this.renderer.clear();

        const autoClear = this.renderer.autoClear;
        this.renderer.autoClear = false;
        for (const key of this.activeKeys) {
            this.setupCamera(key);
            const view = this.views[key];
            this.renderer.setViewport(
                view.plot.left,
                this.height - view.plot.top - view.plot.height,
                view.plot.width,
                view.plot.height,
            );
            this.renderer.setScissor(
                view.plot.left,
                this.height - view.plot.top - view.plot.height,
                view.plot.width,
                view.plot.height,
            );
            this.renderer.render(this.scene, this.cameras[key]);
            this.drawGrid(key);
        }
        this.renderer.autoClear = autoClear;
    }

    dispose(): void {
        this.canvas.remove();
    }

    private createView(): ProjectionView {
        return {
            tile: { left: 0, top: 0, width: 1, height: 1 },
            plot: { left: 0, top: 0, width: 1, height: 1 },
            left: -1,
            right: 1,
            bottom: -1,
            top: 1,
        };
    }

    private rebuildLayout(): void {
        const count = this.activeKeys.length;
        if (count === 0) {
            return;
        }
        const height = Math.max(
            MINIMUM_SIZE,
            this.height - FPS_RESERVE_HEIGHT,
        );
        const candidates = count === 1
            ? [[1, 1]]
            : count === 2
                ? [[1, 2], [2, 1]]
                : [[1, 3], [3, 1], [2, 2]];
        let chosenRows = 1;
        let chosenColumns = 1;
        let score = -1;
        for (const [rows, columns] of candidates) {
            const tileWidth = (
                this.width - (columns - 1) * TILE_GAP
            ) / columns;
            const tileHeight = (
                height - (rows - 1) * TILE_GAP
            ) / rows;
            const compact = tileWidth < 240;
            const plotWidth = Math.max(
                1,
                tileWidth - (compact ? 44 : 72),
            );
            const plotHeight = Math.max(1, tileHeight - (compact ? 46 : 58));
            const candidateScore = Math.min(plotWidth, plotHeight) ** 2;
            if (candidateScore > score) {
                score = candidateScore;
                chosenRows = rows;
                chosenColumns = columns;
            }
        }
        const tileWidth = (
            this.width - (chosenColumns - 1) * TILE_GAP
        ) / chosenColumns;
        const tileHeight = (
            height - (chosenRows - 1) * TILE_GAP
        ) / chosenRows;
        let index = 0;
        for (let row = 0; row < chosenRows && index < count; row++) {
            const rowCount = Math.min(chosenColumns, count - index);
            const rowOffset = (this.width - (
                rowCount * tileWidth + (rowCount - 1) * TILE_GAP
            )) / 2;
            for (let column = 0; column < rowCount; column++) {
                const tile = this.views[this.activeKeys[index]].tile;
                tile.left = rowOffset + column * (tileWidth + TILE_GAP);
                tile.top = row * (tileHeight + TILE_GAP);
                tile.width = tileWidth;
                tile.height = tileHeight;
                this.updatePlot(this.activeKeys[index]);
                index++;
            }
        }
    }

    private updatePlot(key: ProjectionKey): void {
        const view = this.views[key];
        const compact = view.tile.width < 240;
        const left = compact ? 38 : 62;
        const right = compact ? 6 : 12;
        const top = compact ? 20 : 24;
        const bottom = compact ? 34 : 40;
        view.plot.left = view.tile.left + left;
        view.plot.top = view.tile.top + top;
        view.plot.width = Math.max(1, view.tile.width - left - right);
        view.plot.height = Math.max(1, view.tile.height - top - bottom);
    }

    private updateScales(bounds: THREE.Box3): void {
        if (bounds.isEmpty()) {
            return;
        }
        const values = boundsValues(bounds);
        for (const key of this.activeKeys) {
            const horizontal = HORIZONTAL_INDEX[key] * 2;
            const vertical = VERTICAL_INDEX[key] * 2;
            const scale = this.scales[key];
            if (!scale.initialized) {
                this.initializeAxis(
                    scale,
                    values[horizontal],
                    values[horizontal + 1],
                    values[vertical],
                    values[vertical + 1],
                );
                continue;
            }
            if (
                values[horizontal] < scale.horizontalMinimum
                || values[horizontal + 1] > scale.horizontalMaximum
                || values[vertical] < scale.verticalMinimum
                || values[vertical + 1] > scale.verticalMaximum
            ) {
                this.expandAxis(
                    scale,
                    values[horizontal],
                    values[horizontal + 1],
                    values[vertical],
                    values[vertical + 1],
                );
            }
        }
    }

    private initializeAxis(
        scale: ProjectionScale,
        horizontalMinimum: number,
        horizontalMaximum: number,
        verticalMinimum: number,
        verticalMaximum: number,
    ): void {
        const horizontalSpan = horizontalMaximum - horizontalMinimum;
        const verticalSpan = verticalMaximum - verticalMinimum;
        const horizontalPadding = Math.max(
            1e-6,
            horizontalSpan * 0.12,
            Math.max(Math.abs(horizontalMinimum), Math.abs(horizontalMaximum)) * 1e-6,
        );
        const verticalPadding = Math.max(
            1e-6,
            verticalSpan * 0.12,
            Math.max(Math.abs(verticalMinimum), Math.abs(verticalMaximum)) * 1e-6,
        );
        scale.horizontalStep = niceStep(
            horizontalSpan + horizontalPadding * 2,
            5,
        );
        scale.verticalStep = niceStep(verticalSpan + verticalPadding * 2, 5);
        scale.horizontalMinimum = Math.floor(
            (horizontalMinimum - horizontalPadding) / scale.horizontalStep,
        ) * scale.horizontalStep;
        scale.horizontalMaximum = Math.ceil(
            (horizontalMaximum + horizontalPadding) / scale.horizontalStep,
        ) * scale.horizontalStep;
        scale.verticalMinimum = Math.floor(
            (verticalMinimum - verticalPadding) / scale.verticalStep,
        ) * scale.verticalStep;
        scale.verticalMaximum = Math.ceil(
            (verticalMaximum + verticalPadding) / scale.verticalStep,
        ) * scale.verticalStep;
        scale.initialized = true;
    }

    private expandAxis(
        scale: ProjectionScale,
        horizontalMinimum: number,
        horizontalMaximum: number,
        verticalMinimum: number,
        verticalMaximum: number,
    ): void {
        scale.horizontalMinimum = Math.floor(
            Math.min(scale.horizontalMinimum, horizontalMinimum)
                / scale.horizontalStep,
        ) * scale.horizontalStep - scale.horizontalStep;
        scale.horizontalMaximum = Math.ceil(
            Math.max(scale.horizontalMaximum, horizontalMaximum)
                / scale.horizontalStep,
        ) * scale.horizontalStep + scale.horizontalStep;
        scale.verticalMinimum = Math.floor(
            Math.min(scale.verticalMinimum, verticalMinimum)
                / scale.verticalStep,
        ) * scale.verticalStep - scale.verticalStep;
        scale.verticalMaximum = Math.ceil(
            Math.max(scale.verticalMaximum, verticalMaximum)
                / scale.verticalStep,
        ) * scale.verticalStep + scale.verticalStep;
    }

    private setupCamera(key: ProjectionKey): void {
        const scale = this.scales[key];
        const view = this.views[key];
        const centerX = (scale.horizontalMinimum + scale.horizontalMaximum) / 2;
        const centerY = (scale.verticalMinimum + scale.verticalMaximum) / 2;
        const halfDataX = (
            scale.horizontalMaximum - scale.horizontalMinimum
        ) / 2;
        const halfDataY = (
            scale.verticalMaximum - scale.verticalMinimum
        ) / 2;
        const aspect = view.plot.width / view.plot.height;
        const halfY = Math.max(halfDataY, halfDataX / aspect, 1e-6);
        const halfX = halfY * aspect;
        view.left = centerX - halfX;
        view.right = centerX + halfX;
        view.bottom = centerY - halfY;
        view.top = centerY + halfY;
        const camera = this.cameras[key];
        camera.left = -halfX;
        camera.right = halfX;
        camera.bottom = -halfY;
        camera.top = halfY;
        camera.updateProjectionMatrix();
        const extent = Math.max(halfX, halfY) * 4 + 100;
        const horizontalIndex = HORIZONTAL_INDEX[key];
        const verticalIndex = VERTICAL_INDEX[key];
        const center = [0, 0, 0];
        center[horizontalIndex] = centerX;
        center[verticalIndex] = centerY;
        if (key === 'xy') {
            camera.up.set(0, 1, 0);
            camera.position.set(centerX, centerY, extent);
        } else if (key === 'xz') {
            camera.up.set(0, 0, 1);
            camera.position.set(centerX, -extent, centerY);
        } else {
            camera.up.set(0, 0, 1);
            camera.position.set(extent, centerX, centerY);
        }
        camera.lookAt(center[0], center[1], center[2]);
        camera.near = 0.01;
        camera.far = extent * 4;
        camera.updateProjectionMatrix();
    }

    private drawGrid(key: ProjectionKey): void {
        const scale = this.scales[key];
        const view = this.views[key];
        const compact = view.tile.width < 240;
        const horizontalIndex = HORIZONTAL_INDEX[key];
        const verticalIndex = VERTICAL_INDEX[key];
        drawPlotGrid(this.context, {
            left: view.plot.left,
            top: view.plot.top,
            width: view.plot.width,
            height: view.plot.height,
            horizontal: {
                minimum: view.left,
                maximum: view.right,
                step: scale.horizontalStep,
                origin: this.origin[horizontalIndex],
                label: HORIZONTAL_LABEL[key],
            },
            vertical: {
                minimum: view.bottom,
                maximum: view.top,
                step: scale.verticalStep,
                origin: this.origin[verticalIndex],
                label: VERTICAL_LABEL[key],
            },
            compact,
            horizontalTitle: HORIZONTAL_LABEL[key],
            verticalTitle: VERTICAL_LABEL[key],
            verticalTitleLeft: view.tile.left + (compact ? 5 : 12),
        });
    }
}
