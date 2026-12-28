import * as THREE from 'three';
import { t } from '../i18n/index';
import type { VisibleProjections } from '../parameters/schema';
import { drawPlotGrid } from '../render/plotGrid';
import type { ParticleBuffers } from '../simulation/particles';
import { coordinateLabel } from '../simulation/helpers/axes';
import { niceStep } from './scale';

const FPS_RESERVE_HEIGHT = 28;
const TILE_GAP = 8;
const MINIMUM_SIZE = 1;

interface Tile {
    left: number;
    top: number;
    width: number;
    height: number;
}

interface Scale {
    minimumX: number;
    maximumX: number;
    minimumY: number;
    maximumY: number;
    stepX: number;
    stepY: number;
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

function createScale(): Scale {
    return {
        minimumX: -1,
        maximumX: 1,
        minimumY: -1,
        maximumY: 1,
        stepX: 0.5,
        stepY: 0.5,
        initialized: false,
    };
}

function pairKey(pair: [number, number]): string {
    return `${pair[0]}:${pair[1]}`;
}

export class ProjectionGraphRenderer {
    private readonly canvas = document.createElement('canvas');
    private readonly context: CanvasRenderingContext2D;
    private projections: VisibleProjections = [[0, 1], [0, 2], [1, 2]];
    private readonly scales = new Map<string, Scale>();
    private readonly views = new Map<string, ProjectionView>();
    private active = false;
    private width = 1;
    private height = 1;
    private pixelRatio = 1;
    private origin: readonly number[] = [0, 0, 0];

    constructor(
        private readonly host: HTMLElement,
        _renderer: THREE.WebGLRenderer,
        _scene: THREE.Scene,
        private readonly particles: ParticleBuffers,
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
        this.projections = value.map((pair) => [pair[0], pair[1]]);
        this.scales.clear();
        this.views.clear();
        for (const pair of this.projections) {
            const key = pairKey(pair);
            this.scales.set(key, createScale());
            this.views.set(key, this.createView());
        }
        this.rebuildLayout();
    }

    setActive(value: boolean): void {
        this.active = value;
        if (value && !this.canvas.isConnected) {
            this.host.appendChild(this.canvas);
        } else if (!value) {
            this.canvas.remove();
        }
    }

    reset(origin: readonly number[]): void {
        this.origin = [...origin];
        for (const scale of this.scales.values()) {
            scale.initialized = false;
        }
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

    render(): void {
        if (!this.active || this.projections.length === 0) {
            return;
        }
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
        for (const pair of this.projections) {
            this.updateScale(pair);
            this.drawProjection(pair);
        }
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
        const count = this.projections.length;
        if (count === 0) {
            return;
        }
        const height = Math.max(MINIMUM_SIZE, this.height - FPS_RESERVE_HEIGHT);
        const columns = Math.ceil(Math.sqrt(count * this.width / height));
        const rows = Math.ceil(count / columns);
        const tileWidth = (this.width - (columns - 1) * TILE_GAP) / columns;
        const tileHeight = (height - (rows - 1) * TILE_GAP) / rows;
        for (let index = 0; index < count; index++) {
            const row = Math.floor(index / columns);
            const column = index % columns;
            const view = this.views.get(pairKey(this.projections[index]));
            if (!view) {
                continue;
            }
            view.tile.left = column * (tileWidth + TILE_GAP);
            view.tile.top = row * (tileHeight + TILE_GAP);
            view.tile.width = tileWidth;
            view.tile.height = tileHeight;
            const compact = tileWidth < 240;
            const left = compact ? 38 : 62;
            const right = compact ? 6 : 12;
            const top = compact ? 20 : 24;
            const bottom = compact ? 34 : 40;
            view.plot.left = view.tile.left + left;
            view.plot.top = view.tile.top + top;
            view.plot.width = Math.max(1, tileWidth - left - right);
            view.plot.height = Math.max(1, tileHeight - top - bottom);
        }
    }

    private updateScale(pair: [number, number]): void {
        const scale = this.scales.get(pairKey(pair));
        if (!scale) {
            return;
        }
        let minimumX = Infinity;
        let maximumX = -Infinity;
        let minimumY = Infinity;
        let maximumY = -Infinity;
        const dimensions = this.particles.getDimensions();
        for (let particle = 0; particle < this.particles.getActiveCount(); particle++) {
            const values = this.particles.getPosition(particle);
            const count = this.particles.getTailCount(particle);
            for (let point = 0; point < count; point++) {
                const offset = point * dimensions;
                const x = values[offset + pair[0]] - (this.origin[pair[0]] ?? 0);
                const y = values[offset + pair[1]] - (this.origin[pair[1]] ?? 0);
                minimumX = Math.min(minimumX, x);
                maximumX = Math.max(maximumX, x);
                minimumY = Math.min(minimumY, y);
                maximumY = Math.max(maximumY, y);
            }
        }
        if (!Number.isFinite(minimumX)) {
            return;
        }
        const paddingX = Math.max(
            1e-6,
            (maximumX - minimumX) * 0.12,
            Math.max(Math.abs(minimumX), Math.abs(maximumX)) * 1e-6,
        );
        const paddingY = Math.max(
            1e-6,
            (maximumY - minimumY) * 0.12,
            Math.max(Math.abs(minimumY), Math.abs(maximumY)) * 1e-6,
        );
        scale.stepX = niceStep(maximumX - minimumX + paddingX * 2, 5);
        scale.stepY = niceStep(maximumY - minimumY + paddingY * 2, 5);
        scale.minimumX = Math.min(
            scale.initialized ? scale.minimumX : Infinity,
            Math.floor((minimumX - paddingX) / scale.stepX) * scale.stepX,
        );
        scale.maximumX = Math.max(
            scale.initialized ? scale.maximumX : -Infinity,
            Math.ceil((maximumX + paddingX) / scale.stepX) * scale.stepX,
        );
        scale.minimumY = Math.min(
            scale.initialized ? scale.minimumY : Infinity,
            Math.floor((minimumY - paddingY) / scale.stepY) * scale.stepY,
        );
        scale.maximumY = Math.max(
            scale.initialized ? scale.maximumY : -Infinity,
            Math.ceil((maximumY + paddingY) / scale.stepY) * scale.stepY,
        );
        scale.initialized = true;
    }

    private drawProjection(pair: [number, number]): void {
        const key = pairKey(pair);
        const scale = this.scales.get(key);
        const view = this.views.get(key);
        if (!scale?.initialized || !view) {
            return;
        }
        const horizontalLabel = coordinateLabel(pair[0]);
        const verticalLabel = coordinateLabel(pair[1]);
        const halfX = (scale.maximumX - scale.minimumX) / 2;
        const halfY = (scale.maximumY - scale.minimumY) / 2;
        const aspect = view.plot.width / view.plot.height;
        const finalHalfY = Math.max(halfY, halfX / aspect, 1e-6);
        const finalHalfX = finalHalfY * aspect;
        const centerX = (scale.minimumX + scale.maximumX) / 2;
        const centerY = (scale.minimumY + scale.maximumY) / 2;
        view.left = centerX - finalHalfX;
        view.right = centerX + finalHalfX;
        view.bottom = centerY - finalHalfY;
        view.top = centerY + finalHalfY;
        const plot = view.plot;
        drawPlotGrid(this.context, {
            left: plot.left,
            top: plot.top,
            width: plot.width,
            height: plot.height,
            horizontal: {
                minimum: view.left,
                maximum: view.right,
                step: scale.stepX,
                origin: this.origin[pair[0]] ?? 0,
                label: horizontalLabel,
            },
            vertical: {
                minimum: view.bottom,
                maximum: view.top,
                step: scale.stepY,
                origin: this.origin[pair[1]] ?? 0,
                label: verticalLabel,
            },
            compact: view.tile.width < 240,
            horizontalTitle: horizontalLabel,
            verticalTitle: verticalLabel,
            verticalTitleLeft: view.tile.left + (view.tile.width < 240 ? 5 : 12),
        });
        const dimensions = this.particles.getDimensions();
        this.context.save();
        this.context.beginPath();
        this.context.rect(plot.left, plot.top, plot.width, plot.height);
        this.context.clip();
        for (let particle = 0; particle < this.particles.getActiveCount(); particle++) {
            const values = this.particles.getPosition(particle);
            const count = this.particles.getTailCount(particle);
            this.context.strokeStyle = this.particles.getGraphColor(particle);
            this.context.lineWidth = 1;
            this.context.beginPath();
            for (let point = 0; point < count; point++) {
                const offset = point * dimensions;
                const x = plot.left
                    + (values[offset + pair[0]]
                        - (this.origin[pair[0]] ?? 0)
                        - view.left)
                        / (view.right - view.left)
                        * plot.width;
                const y = plot.top + plot.height
                    - (values[offset + pair[1]]
                        - (this.origin[pair[1]] ?? 0)
                        - view.bottom)
                        / (view.top - view.bottom)
                        * plot.height;
                if (point === 0) {
                    this.context.moveTo(x, y);
                } else {
                    this.context.lineTo(x, y);
                }
            }
            this.context.stroke();
        }
        this.context.restore();
    }
}
