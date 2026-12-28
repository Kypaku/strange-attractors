import { throwIfCancelled } from './types';

interface EncoderOptions {
    canvas: HTMLCanvasElement;
    width: number;
    height: number;
    fps: 30 | 60;
    cancelled: () => boolean;
}

interface EncoderCandidate {
    codec: 'avc' | 'vp9' | 'av1';
    fullCodecString: string;
    extension: 'mp4' | 'webm';
}

const CANDIDATES: readonly EncoderCandidate[] = [
    { codec: 'avc', fullCodecString: 'avc1.640034', extension: 'mp4' },
    { codec: 'vp9', fullCodecString: 'vp09.00.41.08', extension: 'webm' },
    { codec: 'av1', fullCodecString: 'av01.0.08M.08', extension: 'webm' },
];

export class AnimationEncoder {
    private output: Awaited<ReturnType<typeof createOutput>>['output'] | null = null;
    private target: Awaited<ReturnType<typeof createOutput>>['target'] | null = null;
    private source: Awaited<ReturnType<typeof createOutput>>['source'] | null = null;
    private constructor(
        readonly extension: 'mp4' | 'webm',
        private readonly fps: number,
        private readonly cancelled: () => boolean,
    ) {}

    static async create(options: EncoderOptions): Promise<AnimationEncoder> {
        if (
            typeof VideoEncoder === 'undefined'
            || typeof VideoEncoder.isConfigSupported !== 'function'
        ) {
            throw new Error('WEBCODECS_UNSUPPORTED');
        }
        const bitrate = Math.round(options.width * options.height * options.fps * 0.22);
        const candidate = await chooseCandidate(options, bitrate);
        if (!candidate) throw new Error('ENCODER_UNSUPPORTED');
        const created = await createOutput(options, candidate, bitrate);
        const encoder = new AnimationEncoder(
            candidate.extension,
            options.fps,
            options.cancelled,
        );
        encoder.output = created.output;
        encoder.target = created.target;
        encoder.source = created.source;
        return encoder;
    }

    async addFrame(frame: number): Promise<void> {
        throwIfCancelled(this.cancelled());
        if (!this.source) throw new Error('ENCODER_CLOSED');
        await this.source.add(frame / this.fps, 1 / this.fps, { keyFrame: frame === 0 });
    }

    async finish(): Promise<Blob> {
        throwIfCancelled(this.cancelled());
        const output = this.output;
        const target = this.target;
        if (!output || !target) throw new Error('ENCODER_CLOSED');
        this.source?.close();
        await output.finalize();
        const buffer = target.buffer;
        if (!buffer) throw new Error('VIDEO_EMPTY');
        this.output = null;
        this.target = null;
        this.source = null;
        return new Blob([buffer], {
            type: this.extension === 'mp4' ? 'video/mp4' : 'video/webm',
        });
    }

    async cancel(): Promise<void> {
        const output = this.output;
        if (!output) return;
        const source = this.source;
        this.output = null;
        this.source = null;
        this.target = null;
        source?.close();
        await output.cancel();
    }
}

async function chooseCandidate(
    options: EncoderOptions,
    bitrate: number,
): Promise<EncoderCandidate | null> {
    for (const candidate of CANDIDATES) {
        throwIfCancelled(options.cancelled());
        try {
            const support = await VideoEncoder.isConfigSupported({
                codec: candidate.fullCodecString,
                width: options.width,
                height: options.height,
                framerate: options.fps,
                bitrate,
                bitrateMode: 'variable',
                hardwareAcceleration: 'no-preference',
                latencyMode: 'quality',
            });
            if (support.supported) return candidate;
        } catch {
            // Следующий кодек проверяется отдельно.
        }
    }
    return null;
}

async function createOutput(
    options: EncoderOptions,
    candidate: EncoderCandidate,
    bitrate: number,
) {
    const {
        Output,
        Mp4OutputFormat,
        WebMOutputFormat,
        BufferTarget,
        CanvasSource,
        Quality,
    } = await import('mediabunny');
    const target = new BufferTarget();
    const output = new Output({
        format: candidate.extension === 'mp4'
            ? new Mp4OutputFormat()
            : new WebMOutputFormat(),
        target,
    });
    const source = new CanvasSource(options.canvas, {
        codec: candidate.codec,
        fullCodecString: candidate.fullCodecString,
        quality: new Quality({
            bitrate,
            bitrateMode: 'variable',
        }),
        keyFrameInterval: 1,
        latencyMode: 'quality',
    });
    output.addVideoTrack(source);
    await output.start();
    return { output, target, source };
}
