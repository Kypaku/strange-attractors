import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rolldown } from 'rolldown';

const bundle = await rolldown({ input: 'src/components/layout/panelWidth.ts' });
const result = await bundle.generate({ format: 'es' });
await bundle.close();
const source = Buffer.from(result.output[0].code).toString('base64');
const panelWidth = await import(`data:text/javascript;base64,${source}`);

describe('panel width calculations', () => {
    it('uses the existing responsive standard width', () => {
        assert.equal(panelWidth.standardPanelWidth(1280), 300);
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
});
