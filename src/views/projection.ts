import * as THREE from 'three';
import { t } from '../i18n/index';
import type { VisibleProjections } from '../parameters/schema';
import { drawPlotGrid } from '../render/plotGrid';
import type { ParticleBuffers } from '../simulation/particles';
import { coordinateLabel } from '../simulation/helpers/axes';
import { niceStep } from './scale';
import {
    createProjectionScale,
    updateProjectionScale,
    updateProjectionScaleFromParticles,
    type ProjectionScale,
} from './projectionScale';

const FPS_RESERVE_HEIGHT = 28;
const TILE_GAP = 8;
const MINIMUM_SIZE = 1;

interface Tile {
    left: number;
    top: number;
    width: number;
    height: number;
}

interface ProjectionView {
    tile: Tile;
    plot: Tile;
    left: number;
    right: number;
    bottom: number;
    top: number;
}

interface ProjectionEntry {
    pair: readonly [number, number];
    scale: ProjectionScale;
    view: ProjectionView;
    camera: THREE.OrthographicCamera;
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
    private entries: ProjectionEntry[] = [];
    private active = false;
    private width = 1;
    private height = 1;
    private pixelRatio = 1;
    private origin: readonly number[] = [0, 0, 0];

    constructor(
        private readonly host: HTMLElement,
        private readonly renderer: THREE.WebGLRenderer,
        private readonly scene: THREE.Scene,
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
        this.entries = value.map((pair) => ({
            pair: [pair[0], pair[1]],
            scale: createProjectionScale(),
            view: this.createView(),
            camera: new THREE.OrthographicCamera(
                -1,
                1,
                1,
                -1,
                0.01,
                10000,
            ),
        }));
        this.rebuildLayout();
    }

    setActive(value: boolean): void {
        this.active = value;
        if (value) {
            if (!this.canvas.isConnected) this.host.appendChild(this.canvas);
        } else {
            this.canvas.remove();
            this.renderer.setScissorTest(false);
            this.renderer.setViewport(0, 0, this.width, this.height);
        }
    }

    reset(origin: readonly number[], bounds?: THREE.Box3): void {
        this.origin = [...origin];
        for (const entry of this.entries) entry.scale.initialized = false;
        if (bounds && this.particles.getDimensions() === 3) {
            this.updateScalesFromBounds(bounds);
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

    render(bounds = this.particles.getBounds()): void {
        if (!this.active || this.entries.length === 0) return;
        this.canvas.setAttribute('aria-label', t('Coordinate projections'));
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
        if (this.particles.getDimensions() === 3) {
            this.renderThreeDimensional(bounds);
        } else {
            this.renderHigherDimensional();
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

    private renderThreeDimensional(bounds: THREE.Box3): void {
        this.updateScalesFromBounds(bounds);
        const autoClear = this.renderer.autoClear;
        this.renderer.autoClear = false;
        for (const entry of this.entries) {
            const view = entry.view;
            this.setupCamera(entry);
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
            this.renderer.render(this.scene, entry.camera);
            this.drawGrid(entry, false);
        }
        this.renderer.autoClear = autoClear;
    }

    private renderHigherDimensional(): void {
        for (const entry of this.entries) {
            this.updateScaleFromParticles(entry);
            this.setupView(entry);
            this.drawGrid(entry, true);
            this.drawParticles(entry);
        }
    }

    private rebuildLayout(): void {
        const count = this.entries.length;
        if (count === 0) return;
        const height = Math.max(MINIMUM_SIZE, this.height - FPS_RESERVE_HEIGHT);
        let chosenRows = 1;
        let chosenColumns = 1;
        let score = -1;
        const maximumRows = count === 3 ? 2 : Math.ceil(Math.sqrt(count));
        for (let rows = 1; rows <= maximumRows; rows++) {
            const columns = Math.ceil(count / rows);
            const tileWidth = (this.width - (columns - 1) * TILE_GAP) / columns;
            const tileHeight = (height - (rows - 1) * TILE_GAP) / rows;
            if (tileWidth <= 0 || tileHeight <= 0) continue;
            const compact = tileWidth < 240;
            const plotWidth = Math.max(1, tileWidth - (compact ? 44 : 72));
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
            const rowOffset = (
                this.width - rowCount * tileWidth - (rowCount - 1) * TILE_GAP
            ) / 2;
            for (let column = 0; column < rowCount; column++) {
                const view = this.entries[index].view;
                view.tile.left = rowOffset + column * (tileWidth + TILE_GAP);
                view.tile.top = row * (tileHeight + TILE_GAP);
                view.tile.width = tileWidth;
                view.tile.height = tileHeight;
                this.updatePlot(view);
                index++;
            }
        }
    }

    private updatePlot(view: ProjectionView): void {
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

    private updateScalesFromBounds(bounds: THREE.Box3): void {
        if (bounds.isEmpty()) return;
        const values = boundsValues(bounds);
        for (const entry of this.entries) {
            const pair = entry.pair;
            const horizontal = pair[0] * 2;
            const vertical = pair[1] * 2;
            updateProjectionScale(
                entry.scale,
                values[horizontal],
                values[horizontal + 1],
                values[vertical],
                values[vertical + 1],
            );
        }
    }

    private updateScaleFromParticles(entry: ProjectionEntry): void {
        updateProjectionScaleFromParticles(
            entry.scale,
            entry.pair,
            this.particles,
            this.origin,
        );
    }

    private setupCamera(entry: ProjectionEntry): void {
        const { pair, scale, view, camera } = entry;
        if (!scale.initialized) return;
        const centerX = (scale.horizontalMinimum + scale.horizontalMaximum) / 2;
        const centerY = (scale.verticalMinimum + scale.verticalMaximum) / 2;
        this.setupView(entry);
        camera.left = view.left - centerX;
        camera.right = view.right - centerX;
        camera.bottom = view.bottom - centerY;
        camera.top = view.top - centerY;
        camera.updateProjectionMatrix();
        const extent = Math.max(
            view.right - view.left,
            view.top - view.bottom,
        ) * 4 + 100;
        const center = [0, 0, 0];
        center[pair[0]] = centerX;
        center[pair[1]] = centerY;
        const omitted = 3 - pair[0] - pair[1];
        camera.up.set(0, 0, 0);
        camera.up.setComponent(pair[1], 1);
        if (omitted === 2) {
            camera.position.set(centerX, centerY, extent);
        } else if (omitted === 1) {
            camera.position.set(centerX, -extent, centerY);
        } else {
            camera.position.set(extent, centerX, centerY);
        }
        camera.lookAt(center[0], center[1], center[2]);
        camera.near = 0.01;
        camera.far = extent * 4;
        camera.updateProjectionMatrix();
    }

    private setupView(entry: ProjectionEntry): void {
        const { scale, view } = entry;
        if (!scale.initialized) return;
        const centerX = (scale.horizontalMinimum + scale.horizontalMaximum) / 2;
        const centerY = (scale.verticalMinimum + scale.verticalMaximum) / 2;
        const halfDataX = (scale.horizontalMaximum - scale.horizontalMinimum) / 2;
        const halfDataY = (scale.verticalMaximum - scale.verticalMinimum) / 2;
        const aspect = view.plot.width / view.plot.height;
        const halfY = Math.max(halfDataY, halfDataX / aspect, 1e-6);
        const halfX = halfY * aspect;
        view.left = centerX - halfX;
        view.right = centerX + halfX;
        view.bottom = centerY - halfY;
        view.top = centerY + halfY;
    }

    private drawGrid(
        entry: ProjectionEntry,
        shownRangeSteps: boolean,
    ): void {
        const { pair, scale, view } = entry;
        if (!scale.initialized) return;
        const horizontalStep = shownRangeSteps
            ? niceStep(view.right - view.left, 10)
            : scale.horizontalStep;
        const verticalStep = shownRangeSteps
            ? niceStep(view.top - view.bottom, 10)
            : scale.verticalStep;
        drawPlotGrid(this.context, {
            left: view.plot.left,
            top: view.plot.top,
            width: view.plot.width,
            height: view.plot.height,
            horizontal: {
                minimum: view.left,
                maximum: view.right,
                step: horizontalStep,
                origin: this.origin[pair[0]] ?? 0,
                label: coordinateLabel(pair[0]),
            },
            vertical: {
                minimum: view.bottom,
                maximum: view.top,
                step: verticalStep,
                origin: this.origin[pair[1]] ?? 0,
                label: coordinateLabel(pair[1]),
            },
            compact: view.tile.width < 240,
            horizontalTitle: coordinateLabel(pair[0]),
            verticalTitle: coordinateLabel(pair[1]),
            verticalTitleLeft: view.tile.left + (view.tile.width < 240 ? 5 : 12),
        });
    }

    private drawParticles(entry: ProjectionEntry): void {
        const { pair, view } = entry;
        const dimensions = this.particles.getDimensions();
        const originX = this.origin[pair[0]] ?? 0;
        const originY = this.origin[pair[1]] ?? 0;
        const plot = view.plot;
        const context = this.context;
        context.save();
        context.beginPath();
        context.rect(plot.left, plot.top, plot.width, plot.height);
        context.clip();
        context.globalCompositeOperation = 'lighter';
        for (let particle = 0; particle < this.particles.getActiveCount(); particle++) {
            const values = this.particles.getPosition(particle);
            const count = this.particles.getTailCount(particle);
            context.strokeStyle = this.particles.getGraphColor(particle);
            context.fillStyle = context.strokeStyle;
            context.lineWidth = 1;
            context.beginPath();
            for (let point = 0; point < count; point++) {
                const offset = point * dimensions;
                const x = plot.left
                    + (values[offset + pair[0]] - originX - view.left)
                        / (view.right - view.left)
                        * plot.width;
                const y = plot.top + plot.height
                    - (values[offset + pair[1]] - originY - view.bottom)
                        / (view.top - view.bottom)
                        * plot.height;
                if (point === 0) context.moveTo(x, y);
                else context.lineTo(x, y);
            }
            context.stroke();
            if (count > 0) {
                const offset = (count - 1) * dimensions;
                const x = plot.left
                    + (values[offset + pair[0]] - originX - view.left)
                        / (view.right - view.left)
                        * plot.width;
                const y = plot.top + plot.height
                    - (values[offset + pair[1]] - originY - view.bottom)
                        / (view.top - view.bottom)
                        * plot.height;
                context.fillRect(x - 3, y - 3, 6, 6);
            }
        }
        context.restore();
    }
}
