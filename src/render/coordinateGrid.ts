import * as THREE from 'three';

const TARGET_CELL_COUNT = 6;
const LABEL_HEIGHT = 24;
const AXIS_LABEL_HEIGHT = 30;
const GRID_COLOR = 0x607087;
const LABEL_COLOR = '#8493a9';
const LABEL_OFFSETS: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [0, 30],
    [0, -30],
    [-36, 0],
    [36, 0],
    [0, 60],
    [0, -60],
    [-72, 30],
    [72, 30],
    [-72, -30],
    [72, -30],
    [0, 90],
    [0, -90],
];

interface AxisRange {
    min: number;
    max: number;
    step: number;
    ticks: number[];
}

interface Label {
    sprite: THREE.Sprite;
    aspect: number;
    axis: 'x' | 'y' | 'z';
    value: number | null;
    basePosition: THREE.Vector3;
    projected: THREE.Vector3;
    screenX: number;
    screenY: number;
    screenWidth: number;
    screenHeight: number;
    placed: boolean;
}

interface GridWalls {
    xy: THREE.LineSegments;
    xz: THREE.LineSegments;
    yz: THREE.LineSegments;
}

function niceStep(span: number): number {
    const rough = Math.max(span / TARGET_CELL_COUNT, 1e-6);
    const power = 10 ** Math.floor(Math.log10(rough));
    const fraction = rough / power;
    const multiplier = fraction < 1.5
        ? 1
        : fraction < 3.5
            ? 2
            : fraction < 7.5
                ? 5
                : 10;
    return multiplier * power;
}

function axisRange(min: number, max: number, origin = 0): AxisRange {
    const center = 0.5 * (min + max);
    const originalSpan = Math.max(0, max - min);
    const minimumSpan = Math.max(
        1,
        Math.abs(center) * 1e-5,
        Math.abs(origin) * 1e-5,
    );
    const span = Math.max(originalSpan, minimumSpan);
    const step = niceStep(span);
    // Деления кратны шагу в настоящих координатах, а не относительно начала отсчёта.
    const low = Math.floor((center + origin - 0.5 * span) / step) * step - origin;
    let high = Math.ceil((center + origin + 0.5 * span) / step) * step - origin;
    if (high <= low) {
        high = low + step;
    }
    const count = Math.max(1, Math.round((high - low) / step));
    const ticks = Array.from(
        { length: count + 1 },
        (_, index) => low + index * step,
    );
    return { min: low, max: high, step, ticks };
}

function tickText(value: number, step: number): string {
    const magnitude = Math.abs(value);
    if ((magnitude !== 0 && magnitude >= 1e5) || step < 1e-4) {
        const decimals = Math.min(
            15,
            Math.max(1, Math.ceil(Math.log10(magnitude / Math.abs(step)))),
        );
        const [mantissa, exponent] = value.toExponential(decimals).split('e');
        return `${Number(mantissa)}e${exponent}`.replace('+', '');
    }
    const decimals = Math.min(6, Math.max(0, -Math.floor(Math.log10(step))));
    const rounded = Number(value.toFixed(decimals));
    return Object.is(rounded, -0) ? '0' : rounded.toFixed(decimals);
}

function createTextSprite(
    text: string,
    height: number,
    depthTest = true,
): { sprite: THREE.Sprite; aspect: number } {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) {
        throw new Error('Не удалось создать подпись координатной сетки');
    }
    context.font = `600 ${height}px "Segoe UI", sans-serif`;
    const padding = Math.ceil(height * 0.3);
    canvas.width = Math.ceil(context.measureText(text).width + padding * 2);
    canvas.height = Math.ceil(height + padding * 2);
    context.font = `600 ${height}px "Segoe UI", sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = 'rgba(5, 7, 10, 0.72)';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = LABEL_COLOR;
    context.strokeStyle = '#101722';
    context.lineWidth = Math.max(2, height * 0.08);
    context.strokeText(text, canvas.width / 2, canvas.height / 2);
    context.fillText(text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest,
        depthWrite: false,
        toneMapped: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 2;
    return { sprite, aspect: canvas.width / canvas.height };
}

function planeGeometry(
    horizontal: AxisRange,
    vertical: AxisRange,
    plane: 'xy' | 'xz' | 'yz',
): THREE.BufferGeometry {
    const positions: number[] = [];
    for (const tick of horizontal.ticks) {
        if (plane === 'xy') {
            positions.push(tick, vertical.min, 0, tick, vertical.max, 0);
        } else if (plane === 'xz') {
            positions.push(tick, 0, vertical.min, tick, 0, vertical.max);
        } else {
            positions.push(0, tick, vertical.min, 0, tick, vertical.max);
        }
    }
    for (const tick of vertical.ticks) {
        if (plane === 'xy') {
            positions.push(horizontal.min, tick, 0, horizontal.max, tick, 0);
        } else if (plane === 'xz') {
            positions.push(horizontal.min, 0, tick, horizontal.max, 0, tick);
        } else {
            positions.push(0, horizontal.min, tick, 0, horizontal.max, tick);
        }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(positions, 3),
    );
    return geometry;
}

export class CoordinateGrid {
    readonly group = new THREE.Group();
    private readonly lineMaterial = new THREE.LineBasicMaterial({
        color: GRID_COLOR,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
    });
    private readonly fitBounds = new THREE.Box3();
    private readonly bounds = new THREE.Box3();
    private walls: GridWalls | null = null;
    private labels: Label[] = [];
    private placementOrder: number[] = [];
    private readonly labelRight = new THREE.Vector3();
    private readonly labelUp = new THREE.Vector3();
    private x = axisRange(0, 1);
    private y = axisRange(0, 1);
    private z = axisRange(0, 1);
    private visible = false;
    private origin: readonly [number, number, number] = [0, 0, 0];

    constructor() {
        this.group.name = 'coordinate-grid';
        this.group.visible = false;
    }

    get expandedBounds(): THREE.Box3 {
        return this.fitBounds;
    }

    setVisible(value: boolean): void {
        this.visible = value;
        this.group.visible = value;
    }

    setOrigin(origin: readonly [number, number, number]): void {
        this.origin = [...origin];
    }

    update(trajectoryBounds: THREE.Box3): void {
        if (trajectoryBounds.isEmpty()) {
            return;
        }
        this.clear();
        this.x = axisRange(
            trajectoryBounds.min.x,
            trajectoryBounds.max.x,
            this.origin[0],
        );
        this.y = axisRange(
            trajectoryBounds.min.y,
            trajectoryBounds.max.y,
            this.origin[1],
        );
        this.z = axisRange(
            trajectoryBounds.min.z,
            trajectoryBounds.max.z,
            this.origin[2],
        );
        this.bounds.min.set(this.x.min, this.y.min, this.z.min);
        this.bounds.max.set(this.x.max, this.y.max, this.z.max);
        this.fitBounds.copy(this.bounds).expandByScalar(
            Math.max(
                this.x.max - this.x.min,
                this.y.max - this.y.min,
                this.z.max - this.z.min,
            ) * 0.075,
        );

        this.walls = {
            xy: this.createWall(planeGeometry(this.x, this.y, 'xy')),
            xz: this.createWall(planeGeometry(this.x, this.z, 'xz')),
            yz: this.createWall(planeGeometry(this.y, this.z, 'yz')),
        };
        this.addTickLabels();
        this.addAxisLabels();
        this.placementOrder.length = 0;
        for (let index = 0; index < this.labels.length; index++) {
            if (this.labels[index].value === null) {
                this.placementOrder.push(index);
            }
        }
        for (let index = 0; index < this.labels.length; index++) {
            if (this.labels[index].value !== null) {
                this.placementOrder.push(index);
            }
        }
        this.group.visible = this.visible;
    }

    updateOrientation(
        camera: THREE.PerspectiveCamera,
        width: number,
        height: number,
    ): void {
        if (!this.walls || !this.visible) {
            return;
        }
        const centerX = 0.5 * (this.x.min + this.x.max);
        const xFar = camera.position.x >= centerX ? this.x.min : this.x.max;
        const centerY = 0.5 * (this.y.min + this.y.max);
        const centerZ = 0.5 * (this.z.min + this.z.max);
        const yFar = camera.position.y >= centerY ? this.y.min : this.y.max;
        const zFar = camera.position.z >= centerZ ? this.z.min : this.z.max;
        const xInset = xFar === this.x.min
            ? this.x.min + (this.x.max - this.x.min) * 0.07
            : this.x.max - (this.x.max - this.x.min) * 0.07;
        const yInset = yFar === this.y.min
            ? this.y.min + (this.y.max - this.y.min) * 0.07
            : this.y.max - (this.y.max - this.y.min) * 0.07;
        const zInset = zFar === this.z.min
            ? this.z.min + (this.z.max - this.z.min) * 0.07
            : this.z.max - (this.z.max - this.z.min) * 0.07;
        this.walls.xy.position.z = zFar;
        this.walls.xz.position.y = yFar;
        this.walls.yz.position.x = xFar;

        for (const label of this.labels) {
            const { sprite, axis, value } = label;
            if (axis === 'x') {
                sprite.position.set(
                    value ?? this.x.max + (this.x.max - this.x.min) * 0.09,
                    yInset,
                    zFar,
                );
            } else if (axis === 'y') {
                sprite.position.set(
                    xFar,
                    value ?? this.y.max + (this.y.max - this.y.min) * 0.09,
                    zInset,
                );
            } else {
                sprite.position.set(
                    xInset,
                    yFar,
                    value ?? this.z.max + (this.z.max - this.z.min) * 0.09,
                );
            }
            const dx = sprite.position.x - camera.position.x;
            const dy = sprite.position.y - camera.position.y;
            const dz = sprite.position.z - camera.position.z;
            const distance = Math.max(0.001, Math.sqrt(
                dx * dx + dy * dy + dz * dz,
            ));
            const worldHeight = 2 * distance * Math.tan(
                THREE.MathUtils.degToRad(camera.fov / 2),
            );
            const pixelHeight = value === null
                ? AXIS_LABEL_HEIGHT
                : LABEL_HEIGHT;
            const scale = pixelHeight * worldHeight / Math.max(height, 1);
            sprite.scale.set(scale * label.aspect, scale, 1);
            label.basePosition.copy(sprite.position);
            label.screenWidth = pixelHeight * label.aspect;
            label.screenHeight = pixelHeight;
            label.placed = false;
            sprite.visible = true;
        }
        const matrix = camera.matrixWorld.elements;
        this.labelRight.set(matrix[0], matrix[1], matrix[2]);
        this.labelUp.set(matrix[4], matrix[5], matrix[6]);
        for (let order = 0; order < this.placementOrder.length; order++) {
            this.placeLabel(
                this.labels[this.placementOrder[order]],
                camera,
                width,
                height,
                order,
            );
        }
    }

    private placeLabel(
        label: Label,
        camera: THREE.PerspectiveCamera,
        width: number,
        height: number,
        order: number,
    ): void {
        label.projected.copy(label.basePosition).project(camera);
        const projectedX = (label.projected.x * 0.5 + 0.5) * width;
        const projectedY = (-label.projected.y * 0.5 + 0.5) * height;
        const margin = 3;
        const halfWidth = 0.5 * label.screenWidth;
        const halfHeight = 0.5 * label.screenHeight;
        const clampX = Math.min(
            width - margin - halfWidth,
            Math.max(margin + halfWidth, projectedX),
        ) - projectedX;
        const clampY = Math.min(
            height - margin - halfHeight,
            Math.max(margin + halfHeight, projectedY),
        ) - projectedY;
        const worldPerPixel = label.sprite.scale.y / label.screenHeight;

        for (let index = 0; index < LABEL_OFFSETS.length; index++) {
            const pixelX = clampX + LABEL_OFFSETS[index][0];
            const pixelY = clampY + LABEL_OFFSETS[index][1];
            label.sprite.position.copy(label.basePosition).addScaledVector(
                this.labelRight,
                pixelX * worldPerPixel,
            ).addScaledVector(
                this.labelUp,
                -pixelY * worldPerPixel,
            );
            label.projected.copy(label.sprite.position).project(camera);
            label.screenX = (label.projected.x * 0.5 + 0.5) * width;
            label.screenY = (-label.projected.y * 0.5 + 0.5) * height;
            if (
                label.screenX < halfWidth + margin
                || label.screenX > width - halfWidth - margin
                || label.screenY < halfHeight + margin
                || label.screenY > height - halfHeight - margin
                || this.overlapsPlacedLabel(label, order)
            ) {
                continue;
            }
            label.placed = true;
            return;
        }
        label.sprite.visible = false;
    }

    private overlapsPlacedLabel(label: Label, order: number): boolean {
        for (let index = 0; index < order; index++) {
            const previous = this.labels[this.placementOrder[index]];
            if (!previous.placed) {
                continue;
            }
            const xOverlap = Math.abs(label.screenX - previous.screenX)
                < (label.screenWidth + previous.screenWidth) * 0.5 + 3;
            const yOverlap = Math.abs(label.screenY - previous.screenY)
                < (label.screenHeight + previous.screenHeight) * 0.5 + 3;
            if (xOverlap && yOverlap) {
                return true;
            }
        }
        return false;
    }

    dispose(): void {
        this.clear();
        this.group.removeFromParent();
        this.lineMaterial.dispose();
    }

    private createWall(geometry: THREE.BufferGeometry): THREE.LineSegments {
        const wall = new THREE.LineSegments(geometry, this.lineMaterial);
        wall.frustumCulled = false;
        wall.renderOrder = -1;
        this.group.add(wall);
        return wall;
    }

    private addTickLabels(): void {
        for (const tick of this.x.ticks.slice(1, -1)) {
            this.addLabel(
                tickText(tick + this.origin[0], this.x.step),
                'x',
                tick,
            );
        }
        for (const tick of this.y.ticks.slice(1, -1)) {
            this.addLabel(
                tickText(tick + this.origin[1], this.y.step),
                'y',
                tick,
            );
        }
        for (const tick of this.z.ticks.slice(1, -1)) {
            this.addLabel(
                tickText(tick + this.origin[2], this.z.step),
                'z',
                tick,
            );
        }
    }

    private addAxisLabels(): void {
        this.addLabel('x', 'x', null);
        this.addLabel('y', 'y', null);
        this.addLabel('z', 'z', null);
    }

    private addLabel(
        text: string,
        axis: 'x' | 'y' | 'z',
        value: number | null,
    ): void {
        const created = createTextSprite(text, value === null ? 32 : 22);
        this.group.add(created.sprite);
        this.labels.push({
            sprite: created.sprite,
            aspect: created.aspect,
            axis,
            value,
            basePosition: new THREE.Vector3(),
            projected: new THREE.Vector3(),
            screenX: 0,
            screenY: 0,
            screenWidth: 0,
            screenHeight: 0,
            placed: false,
        });
    }

    private clear(): void {
        if (this.walls) {
            this.walls.xy.geometry.dispose();
            this.walls.xz.geometry.dispose();
            this.walls.yz.geometry.dispose();
            this.walls = null;
        }
        for (const label of this.labels) {
            const material = label.sprite.material;
            material.map?.dispose();
            material.dispose();
            label.sprite.removeFromParent();
        }
        this.labels.length = 0;
        if (this.group.children.length > 0) {
            this.group.clear();
        }
    }
}
