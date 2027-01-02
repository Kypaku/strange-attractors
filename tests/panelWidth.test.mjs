import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rolldown } from 'rolldown';

const bundle = await rolldown({ input: 'src/components/layout/panelWidth.ts' });
const result = await bundle.generate({ format: 'es' });
await bundle.close();
const source = Buffer.from(result.output[0].code).toString('base64');
const panelWidth = await import(`data:text/javascript;base64,${source}`);
const cameraBundle = await rolldown({
    input: 'src/simulation/helpers/cameraResize.ts',
});
const cameraResult = await cameraBundle.generate({ format: 'es' });
await cameraBundle.close();
const cameraSource = Buffer.from(
    cameraResult.output[0].code,
).toString('base64');
const camera = await import(`data:text/javascript;base64,${cameraSource}`);

describe('panel width calculations', () => {
    it('uses the existing responsive standard width', () => {
        assert.equal(panelWidth.standardPanelWidth(1280), 333);
        assert.equal(panelWidth.standardPanelWidth(700), 240);
        assert.equal(panelWidth.standardPanelWidth(400), 220);
    });

    it('keeps the picture and minimum panel usable', () => {
        assert.equal(panelWidth.maximumPanelWidth(600), 480);
        assert.equal(panelWidth.clampPanelWidth(100, 1280), 200);
        assert.equal(panelWidth.clampPanelWidth(500, 600), 480);
        assert.equal(panelWidth.clampPanelWidth(900, 1280), 900);
    });

    it('rejects missing, broken, and absurd stored values', () => {
        for (const value of [
            null,
            '',
            'word',
            '199',
            '200.5',
            'Infinity',
            '999999999999999999999',
        ]) {
            assert.equal(panelWidth.parseStoredPanelWidth(value), null);
        }
        assert.equal(panelWidth.parseStoredPanelWidth('600'), 600);
    });

    it('reads only a valid stored panel state', () => {
        assert.equal(panelWidth.parseStoredPanelOpen('true'), true);
        for (const value of [null, '', 'false', '1', 'broken']) {
            assert.equal(panelWidth.parseStoredPanelOpen(value), false);
        }
        assert.equal(
            panelWidth.readStoredPanelOpen(() => { throw new Error('blocked'); }),
            false,
        );
    });

    it('computes the free scene area for wide and narrow windows', () => {
        assert.deepEqual(panelWidth.panelFreeArea(1366, 768, 333, 0), {
            left: 333,
            width: 1033,
            height: 768,
        });
        assert.deepEqual(panelWidth.panelFreeArea(390, 844, 390, 380), {
            left: 0,
            width: 390,
            height: 380,
        });
        assert.deepEqual(panelWidth.panelFreeArea(700, 900, 700, 840), {
            left: 0,
            width: 700,
            height: 840,
        });
        assert.deepEqual(panelWidth.panelFreeArea(701, 900, 333, 405), {
            left: 333,
            width: 368,
            height: 900,
        });
    });

    it('preserves camera zoom, pan, and direction relative to a new fit', () => {
        const result = camera.relativeCameraResize(
            {
                target: [2, 3, 0],
                position: [2, 3, 20],
            },
            {
                target: [0, 1, 0],
                distance: 10,
            },
            {
                target: [4, 5, 0],
                distance: 20,
            },
        );
        assert.deepEqual(result.target, [8, 9, 0]);
        assert.deepEqual(result.position, [8, 9, 40]);

        const roundTrip = camera.relativeCameraResize(
            result,
            {
                target: [4, 5, 0],
                distance: 20,
            },
            {
                target: [0, 1, 0],
                distance: 10,
            },
        );
        assert.deepEqual(roundTrip.target, [2, 3, 0]);
        assert.deepEqual(roundTrip.position, [2, 3, 20]);
    });
});
