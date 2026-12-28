import * as THREE from 'three';
import { ATTRACTORS } from '../attractors/definitions';
import { paletteColor } from '../palettes/catalog';
import {
    POINT_FRAGMENT,
    POINT_VERTEX,
    OUTPUT_FRAGMENT,
    OUTPUT_VERTEX,
    STATS_FRAGMENT,
    STATS_VERTEX,
} from './stillShaders';
import { StillIntegrator } from './stillIntegration';
import { WideLines } from './helpers/wideLines';
import {
    StillRenderCancelled,
    type StillRenderProgress,
    type StillRenderSource,
    type StillRenderSettings,
} from './stillTypes';

const BACKGROUND = new THREE.Color(0x05070a);
const CHUNK_DELAY = 0;

export class StillRenderer {
    private renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private camera: THREE.PerspectiveCamera;
    private accumulation: THREE.WebGLRenderTarget;
    private readonly pointGeometry = new THREE.BufferGeometry();
    private pointMaterial: THREE.ShaderMaterial;
    private readonly points: THREE.Points;
    private readonly wideLines: WideLines;
    private outputMaterial?: THREE.ShaderMaterial;
    private outputScene?: THREE.Scene;
    private outputCamera?: THREE.OrthographicCamera;
    private reference = 0.01;
    private disposed = false;
    private cancelled = false;
    private readonly started = performance.now();

    constructor(
        private readonly source: StillRenderSource,
        private readonly width: number,
        private readonly height: number,
        private readonly settings: StillRenderSettings,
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
        this.camera = this.createCamera();
        this.accumulation = this.createAccumulationTarget();
        this.pointMaterial = this.createPointMaterial();
        this.points = new THREE.Points(this.pointGeometry, this.pointMaterial);
        this.points.frustumCulled = false;
        this.points.visible = settings.trajectory === 'points';
        this.scene.add(this.points);
        this.wideLines = new WideLines(width, height);
        this.wideLines.object.visible = settings.trajectory === 'lines';
        this.scene.add(this.wideLines.object);
    }

    get canvas(): HTMLCanvasElement {
        return this.renderer.domElement;
    }

    cancel(): void {
        this.cancelled = true;
    }

    async render(
        onProgress: (progress: StillRenderProgress) => void,
    ): Promise<void> {
        const definition = ATTRACTORS[this.source.attractor];
        const integrator = new StillIntegrator(
            this.source,
            this.settings.particles,
            this.settings.pointsPerParticle,
            definition.derivative,
        );
        const colors = Array.from({ length: this.settings.particles }, (_, index) => {
            const color = new THREE.Color().setRGB(
                ...this.paletteRgb(index),
                THREE.SRGBColorSpace,
            );
            return [color.r, color.g, color.b];
        });
        const colorAt = (index: number): [number, number, number] =>
            colors[index] as [number, number, number];
        const pointSize = 2 * this.height / 1080
            * (this.settings.trajectory === 'lines' ? 1 : 1.4);
        this.pointMaterial.uniforms.pointSize.value = Math.max(1.5, pointSize);
        this.renderer.setRenderTarget(this.accumulation);
        this.renderer.clear();
        while (!integrator.done) {
            this.throwIfCancelled();
            const chunk = integrator.next(this.source, colorAt);
            if (chunk === null || chunk.length === 0) {
                await this.yieldFrame();
                continue;
            }
            this.updateGeometry(chunk.points, chunk.colors, chunk.length);
            if (this.settings.trajectory === 'lines') {
                this.wideLines.update(chunk.points, chunk.colors, chunk.length);
            }
            this.renderer.render(this.scene, this.camera);
            onProgress({
                percent: integrator.progress * 95,
                elapsedMs: performance.now() - this.started,
            });
            await this.yieldFrame();
        }
        if (this.settings.heads) {
            this.renderHeads(integrator.heads);
        }
        this.throwIfCancelled();
        await this.measureDensity();
        this.drawOutput();
        onProgress({ percent: 100, elapsedMs: performance.now() - this.started });
    }

    setBrightness(value: number): void {
        if (!this.outputMaterial || this.disposed) {
            return;
        }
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
        this.renderer.dispose();
        this.renderer.forceContextLoss();
        this.renderer.domElement.remove();
    }

    private createCamera(): THREE.PerspectiveCamera {
        const snapshot = this.source.camera;
        const camera = new THREE.PerspectiveCamera(
            snapshot.fov,
            this.width / this.height,
            snapshot.near,
            snapshot.far,
        );
        camera.up.fromArray(snapshot.up);
        camera.position.fromArray(snapshot.position);
        const targetAspect = this.width / this.height;
        const sourceAspect = this.source.windowWidth / this.source.windowHeight;
        if (targetAspect < sourceAspect) {
            const target = new THREE.Vector3().fromArray(snapshot.target);
            camera.position.sub(target).multiplyScalar(
                sourceAspect / targetAspect,
            ).add(target);
        }
        camera.lookAt(...snapshot.target);
        camera.updateProjectionMatrix();
        return camera;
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
        this.renderer.setRenderTarget(target);
        this.renderer.clear();
        const status = context.checkFramebufferStatus(context.FRAMEBUFFER);
        this.renderer.setRenderTarget(null);
        if (status !== context.FRAMEBUFFER_COMPLETE) {
            target.dispose();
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
        return new THREE.ShaderMaterial({
            uniforms: {
                pointSize: { value: 1 },
                pointWeight: { value: 0.075 },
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

    private renderHeads(heads: Float32Array): void {
        this.wideLines.object.visible = false;
        this.points.visible = true;
        const colors = new Float32Array(heads.length);
        for (let index = 0; index < this.settings.particles; index++) {
            const rgb = this.paletteRgb(index);
            colors.set(rgb, index * 3);
        }
        this.pointMaterial.uniforms.pointSize.value =
            Math.max(3, 4.5 * this.height / 1080);
        this.pointMaterial.uniforms.pointWeight.value = 1.2;
        this.updateGeometry(heads, colors, this.settings.particles);
        this.renderer.render(this.scene, this.camera);
        this.pointMaterial.uniforms.pointWeight.value = 0.075;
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
        scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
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
        (scene.children[0] as THREE.Mesh).geometry.dispose();
        await this.yieldFrame();
    }

    private drawOutput(): void {
        if (!this.outputMaterial) {
            this.outputMaterial = new THREE.ShaderMaterial({
                uniforms: {
                    densityTexture: { value: this.accumulation.texture },
                    reference: { value: this.reference },
                    brightness: { value: this.settings.brightness },
                    background: { value: BACKGROUND },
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
        this.renderer.render(this.outputScene!, this.outputCamera!);
    }

    private paletteRgb(index: number): [number, number, number] {
        const value = paletteColor(
            this.source.palette,
            index,
            this.settings.particles,
            this.source.singleColor,
            this.source.customPalette,
        );
        return [value.r, value.g, value.b];
    }

    private async yieldFrame(): Promise<void> {
        await new Promise<void>((resolve) => window.setTimeout(resolve, CHUNK_DELAY));
    }

    private throwIfCancelled(): void {
        if (this.cancelled || this.disposed) {
            throw new StillRenderCancelled();
        }
    }
}
