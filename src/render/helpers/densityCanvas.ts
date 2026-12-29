import * as THREE from 'three';
import { paletteColor } from '../../palettes/catalog';
import type { TrajectoryMode } from '../../parameters/schema';
import {
    POINT_FRAGMENT,
    POINT_VERTEX,
    OUTPUT_FRAGMENT,
    OUTPUT_VERTEX,
    STATS_FRAGMENT,
    STATS_VERTEX,
} from '../stillShaders';
import type { StillRenderSource } from '../stillTypes';
import {
    createFrameCamera,
    fitFrameCameraToChunks,
    fitFrameCameraToTemporalSamples,
    fitStillCameraToChunks,
    sampleTemporalFitChunks,
} from './frameCamera';
import type { TemporalFitSample } from './frameCamera';
import { WideLines } from './wideLines';

const BACKGROUND = new THREE.Color(0x05070a);

export interface DensityFrameSettings {
    particles: number;
    trajectory: TrajectoryMode;
    brightness: number;
    directOutput?: boolean;
    fitForTurns?: boolean;
}

export interface DensityChunk {
    points: Float32Array;
    colors: Float32Array;
    length: number;
}

export class DensityCanvas {
    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly camera: THREE.PerspectiveCamera;
    private readonly accumulation: THREE.WebGLRenderTarget;
    private readonly pointGeometry = new THREE.BufferGeometry();
    private readonly pointMaterial: THREE.ShaderMaterial;
    private readonly points: THREE.Points;
    private readonly wideLines: WideLines;
    private outputMaterial?: THREE.ShaderMaterial;
    private outputScene?: THREE.Scene;
    private outputCamera?: THREE.OrthographicCamera;
    private readonly initialPosition = new THREE.Vector3();
    private readonly initialTarget = new THREE.Vector3();
    private reference = 0.01;
    private disposed = false;

    constructor(
        private readonly source: StillRenderSource,
        private readonly width: number,
        private readonly height: number,
        private readonly settings: DensityFrameSettings,
    ) {
        const canvas = document.createElement('canvas');
        this.renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: false,
            antialias: false,
            preserveDrawingBuffer: true,
            powerPreference: 'high-performance',
        });
        const context = this.renderer.getContext();
        const viewport = context.getParameter(context.MAX_VIEWPORT_DIMS) as Int32Array;
        const maximum = Math.min(
            this.renderer.capabilities.maxTextureSize,
            context.getParameter(context.MAX_RENDERBUFFER_SIZE) as number,
            viewport[0],
            viewport[1],
        );
        if (width > maximum || height > maximum) {
            this.renderer.dispose();
            throw new Error(`MAXIMUM_SIDE:${maximum}`);
        }
        this.renderer.setPixelRatio(1);
        this.renderer.setSize(width, height, false);
        this.renderer.autoClear = false;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.setClearColor(0x000000, 0);
        const frameCamera = createFrameCamera(
            source,
            width,
            height,
            Boolean(settings.fitForTurns),
        );
        this.camera = frameCamera.camera;
        this.initialTarget.copy(frameCamera.target);
        this.accumulation = this.createAccumulationTarget();
        this.pointMaterial = this.createPointMaterial();
        this.points = new THREE.Points(this.pointGeometry, this.pointMaterial);
        this.points.frustumCulled = false;
        this.points.visible = settings.trajectory === 'points';
        this.scene.add(this.points);
        this.wideLines = new WideLines(
            width,
            height,
            Boolean(settings.directOutput),
        );
        this.wideLines.object.visible = settings.trajectory === 'lines';
        this.scene.add(this.wideLines.object);
        this.initialPosition.copy(this.camera.position);
    }

    get canvas(): HTMLCanvasElement {
        return this.renderer.domElement;
    }

    fitCameraToChunks(chunks: DensityChunk[]): void {
        if (!this.settings.fitForTurns) return;
        const target = fitFrameCameraToChunks(
            this.camera,
            this.initialTarget,
            this.source.camera,
            chunks,
        );
        if (!target) return;
        this.initialPosition.copy(this.camera.position);
        this.initialTarget.copy(target);
    }

    fitCameraForStill(chunks: DensityChunk[]): void {
        if (!fitStillCameraToChunks(
            this.camera,
            this.initialTarget,
            this.source.camera,
            chunks,
        )) return;
        this.initialPosition.copy(this.camera.position);
    }

    fitCameraToTemporalSamples(samples: TemporalFitSample[]): void {
        if (!this.settings.fitForTurns) return;
        const target = fitFrameCameraToTemporalSamples(
            this.camera,
            this.initialTarget,
            this.source.camera,
            samples,
        );
        if (!target) return;
        this.initialPosition.copy(this.camera.position);
        this.initialTarget.copy(target);
    }

    sampleCameraFitChunks(
        chunks: DensityChunk[],
        turns: number[],
        share?: number,
    ): DensityChunk {
        return sampleTemporalFitChunks(
            this.camera,
            this.initialTarget,
            chunks,
            turns,
            share,
        );
    }

    beginFrame(): void {
        this.renderer.setRenderTarget(this.accumulation);
        this.renderer.clear();
    }

    draw(chunk: DensityChunk): void {
        if (chunk.length === 0) return;
        this.updateGeometry(chunk.points, chunk.colors, chunk.length);
        if (this.settings.trajectory === 'lines') {
            this.wideLines.update(chunk.points, chunk.colors, chunk.length);
        }
        this.renderer.render(this.scene, this.camera);
    }

    drawHeads(heads: Float32Array): void {
        this.wideLines.object.visible = false;
        this.points.visible = true;
        const colors = new Float32Array(heads.length);
        for (let index = 0; index < this.settings.particles; index++) {
            colors.set(this.particleRgb(index), index * 3);
        }
        this.pointMaterial.uniforms.pointSize.value =
            Math.max(3, 6 * this.height / 720);
        this.pointMaterial.uniforms.pointWeight.value =
            this.settings.directOutput ? 0.95 : 1.2;
        this.updateGeometry(heads, colors, this.settings.particles);
        this.renderer.render(this.scene, this.camera);
        this.restoreTrajectoryAppearance();
    }

    async endFrame(fixedReference?: number): Promise<number> {
        if (this.settings.directOutput) {
            this.reference = 1;
        } else if (fixedReference === undefined) {
            await this.measureDensity();
        } else {
            this.reference = fixedReference;
        }
        this.drawOutput();
        return this.reference;
    }

    setCameraTurns(turns: number): void {
        const target = this.initialTarget;
        const offset = this.initialPosition.clone().sub(target);
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), turns * Math.PI * 2);
        this.camera.position.copy(target).add(offset);
        this.camera.lookAt(target);
        this.camera.updateMatrixWorld();
    }

    setBrightness(value: number): void {
        if (!this.outputMaterial || this.disposed) return;
        this.outputMaterial.uniforms.brightness.value = value;
        this.drawOutput();
    }

    toBlob(): Promise<Blob> {
        this.drawOutput();
        return new Promise((resolve, reject) => {
            this.renderer.domElement.toBlob((blob) => {
                if (blob) resolve(blob);
                else reject(new Error('PNG_ENCODE_FAILED'));
            }, 'image/png');
        });
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.accumulation.dispose();
        this.pointGeometry.dispose();
        this.pointMaterial.dispose();
        this.wideLines.dispose();
        this.outputMaterial?.dispose();
        this.outputScene?.children.forEach((child) => {
            if (child instanceof THREE.Mesh) child.geometry.dispose();
        });
        this.renderer.dispose();
        this.renderer.forceContextLoss();
        this.renderer.domElement.remove();
    }

    particleRgb(index: number): [number, number, number] {
        const value = paletteColor(
            this.source.palette,
            index,
            this.settings.particles,
            this.source.singleColor,
            this.source.customPalette,
        );
        const linear = new THREE.Color().setRGB(
            value.r,
            value.g,
            value.b,
            THREE.SRGBColorSpace,
        );
        return [linear.r, linear.g, linear.b];
    }

    private createAccumulationTarget(): THREE.WebGLRenderTarget {
        const context = this.renderer.getContext();
        const floatSupported = context.getExtension('EXT_color_buffer_float') !== null
            || context.getExtension('EXT_color_buffer_half_float') !== null;
        if (!floatSupported) {
            this.renderer.dispose();
            throw new Error('FLOAT_TARGETS_UNSUPPORTED');
        }
        const type = context.getExtension('EXT_color_buffer_float')
            ? THREE.FloatType
            : THREE.HalfFloatType;
        const target = new THREE.WebGLRenderTarget(this.width, this.height, {
            type,
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            depthBuffer: false,
            stencilBuffer: false,
        });
        target.texture.colorSpace = THREE.NoColorSpace;
        const samples = this.sampleCounts();
        let complete = false;
        for (const count of samples) {
            target.samples = count;
            this.renderer.setRenderTarget(target);
            this.renderer.clear();
            complete = context.checkFramebufferStatus(context.FRAMEBUFFER)
                === context.FRAMEBUFFER_COMPLETE;
            this.renderer.setRenderTarget(null);
            if (complete) break;
            target.dispose();
        }
        if (!complete) {
            const largest = this.probeLargestSide(type);
            this.renderer.dispose();
            throw new Error(`MAXIMUM_SIDE:${largest}`);
        }
        return target;
    }

    private probeLargestSide(type: THREE.TextureDataType): number {
        let low = 0;
        let high = Math.max(this.width, this.height);
        for (let iteration = 0; iteration < 8; iteration++) {
            const side = Math.max(1, Math.floor((low + high) / 2));
            const scale = side / Math.max(this.width, this.height);
            const width = Math.max(1, Math.floor(this.width * scale));
            const height = Math.max(1, Math.floor(this.height * scale));
            const target = new THREE.WebGLRenderTarget(width, height, {
                type,
                depthBuffer: false,
                stencilBuffer: false,
            });
            this.renderer.setRenderTarget(target);
            const complete = this.renderer.getContext().checkFramebufferStatus(
                this.renderer.getContext().FRAMEBUFFER,
            ) === this.renderer.getContext().FRAMEBUFFER_COMPLETE;
            this.renderer.setRenderTarget(null);
            target.dispose();
            if (complete) low = side;
            else high = side;
        }
        return low;
    }

    private createPointMaterial(): THREE.ShaderMaterial {
        const pointSize = this.height / 720
            * (this.settings.trajectory === 'lines' ? 1 : 2);
        return new THREE.ShaderMaterial({
            uniforms: {
                pointSize: { value: Math.max(1.5, pointSize) },
                pointWeight: {
                    value: this.settings.directOutput ? 0.95 : 0.075,
                },
            },
            vertexShader: POINT_VERTEX,
            fragmentShader: POINT_FRAGMENT,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
            blendEquation: THREE.AddEquation,
        });
    }

    private updateGeometry(
        points: Float32Array,
        colors: Float32Array,
        length: number,
    ): void {
        const position = this.pointGeometry.getAttribute('position');
        const color = this.pointGeometry.getAttribute('particleColor');
        if (!position || position.array !== points) {
            this.pointGeometry.setAttribute(
                'position',
                new THREE.BufferAttribute(points, 3).setUsage(
                    THREE.DynamicDrawUsage,
                ),
            );
        } else {
            position.needsUpdate = true;
        }
        if (!color || color.array !== colors) {
            this.pointGeometry.setAttribute(
                'particleColor',
                new THREE.BufferAttribute(colors, 3).setUsage(
                    THREE.DynamicDrawUsage,
                ),
            );
        } else {
            color.needsUpdate = true;
        }
        this.pointGeometry.setDrawRange(0, length);
    }

    private async measureDensity(): Promise<void> {
        const width = 192;
        const height = Math.max(1, Math.round(width * this.height / this.width));
        const target = new THREE.WebGLRenderTarget(width, height, {
            type: THREE.FloatType,
            depthBuffer: false,
            stencilBuffer: false,
        });
        const material = new THREE.ShaderMaterial({
            uniforms: { densityTexture: { value: this.accumulation.texture } },
            vertexShader: STATS_VERTEX,
            fragmentShader: STATS_FRAGMENT,
            depthTest: false,
            depthWrite: false,
        });
        const scene = new THREE.Scene();
        const geometry = new THREE.PlaneGeometry(2, 2);
        scene.add(new THREE.Mesh(geometry, material));
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.renderer.setRenderTarget(target);
        this.renderer.clear();
        this.renderer.render(scene, camera);
        const pixels = new Float32Array(width * height * 4);
        this.renderer.readRenderTargetPixels(
            target,
            0,
            0,
            width,
            height,
            pixels,
        );
        const values = Array.from(
            { length: width * height },
            (_, index) => pixels[index * 4],
        ).filter((value) => value > 1e-7).sort((a, b) => a - b);
        this.reference = values.length > 0
            ? values[Math.floor(values.length * 0.97)]
            : 0.01;
        target.dispose();
        material.dispose();
        geometry.dispose();
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }

    private drawOutput(): void {
        if (!this.outputMaterial) {
            this.outputMaterial = new THREE.ShaderMaterial({
                uniforms: {
                    densityTexture: { value: this.accumulation.texture },
                    reference: { value: this.reference },
                    brightness: { value: this.settings.brightness },
                    background: { value: BACKGROUND },
                    directOutput: {
                        value: this.settings.directOutput ? 1 : 0,
                    },
                },
                vertexShader: OUTPUT_VERTEX,
                fragmentShader: OUTPUT_FRAGMENT,
                depthTest: false,
                depthWrite: false,
            });
            this.outputScene = new THREE.Scene();
            this.outputScene.add(
                new THREE.Mesh(
                    new THREE.PlaneGeometry(2, 2),
                    this.outputMaterial,
                ),
            );
            this.outputCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        }
        this.outputMaterial.uniforms.reference.value = this.reference;
        this.renderer.setRenderTarget(null);
        this.renderer.clear();
        this.renderer.render(this.outputScene!, this.outputCamera!);
    }

    private restoreTrajectoryAppearance(): void {
        this.pointMaterial.uniforms.pointSize.value = Math.max(
            1.5,
            this.height / 720
                * (this.settings.trajectory === 'lines' ? 1 : 2),
        );
        this.pointMaterial.uniforms.pointWeight.value =
            this.settings.directOutput ? 0.95 : 0.075;
        this.points.visible = this.settings.trajectory === 'points';
        this.wideLines.object.visible = this.settings.trajectory === 'lines';
    }

    private sampleCounts(): number[] {
        if (this.settings.trajectory !== 'lines') return [0];
        const maximum = Math.min(2, this.renderer.capabilities.maxSamples);
        const result: number[] = [];
        for (let count = maximum; count > 0; count = Math.floor(count / 2)) {
            result.push(count);
        }
        return [...new Set([...result, 0])];
    }
}
