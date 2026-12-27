import * as THREE from 'three';
import type { SimulationCamera } from './simulationCamera';

export class SimulationLayout {
    private readonly panel = document.getElementById('panel');
    private readonly resizeObserver: ResizeObserver;
    private pending = true;
    private viewportLeft = -1;
    private viewportWidth = -1;
    private viewportHeight = -1;

    constructor(
        private readonly host: HTMLElement,
        private readonly renderer: THREE.WebGLRenderer,
        private readonly camera: SimulationCamera,
    ) {
        this.resizeObserver = new ResizeObserver(this.requestResize);
        if (this.panel) {
            this.resizeObserver.observe(this.panel);
        }
        window.addEventListener('resize', this.requestResize);
    }

    initialize(): void {
        this.renderer.domElement.style.position = 'fixed';
        this.renderer.domElement.style.top = '0';
        this.host.appendChild(this.renderer.domElement);
        this.resize();
    }

    get resizePending(): boolean {
        return this.pending;
    }

    get left(): number {
        return this.viewportLeft;
    }

    get width(): number {
        return this.viewportWidth;
    }

    get height(): number {
        return this.viewportHeight;
    }

    resize(): boolean {
        const panelEdge = this.panel?.getBoundingClientRect().right ?? 0;
        const width = Math.max(1, window.innerWidth - panelEdge);
        const height = Math.max(1, window.innerHeight);
        if (
            panelEdge === this.viewportLeft &&
            width === this.viewportWidth &&
            height === this.viewportHeight
        ) {
            this.pending = false;
            return false;
        }
        this.viewportLeft = panelEdge;
        this.viewportWidth = width;
        this.viewportHeight = height;
        this.renderer.domElement.style.left = `${panelEdge}px`;
        this.renderer.setSize(width, height);
        document.documentElement.style.setProperty(
            '--panel-edge',
            `${panelEdge}px`,
        );
        this.camera.resize(width, height);
        this.pending = false;
        return true;
    }

    dispose(): void {
        window.removeEventListener('resize', this.requestResize);
        this.resizeObserver.disconnect();
        document.documentElement.style.removeProperty('--panel-edge');
    }

    private readonly requestResize = (): void => {
        this.pending = true;
    };
}
