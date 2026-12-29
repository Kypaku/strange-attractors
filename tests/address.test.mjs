import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rolldown } from 'rolldown';

async function load(path) {
    const bundle = await rolldown({ input: path });
    const result = await bundle.generate({
        format: 'es',
    });
    await bundle.close();
    const source = Buffer.from(result.output[0].code).toString('base64');
    return import(`data:text/javascript;base64,${source}`);
}

const address = await load('src/parameters/address.ts');
const definitions = await load('src/attractors/definitions.ts');
const schema = await load('src/parameters/schema.ts');

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function decode(value) {
    const encoded = address.parametersToAddress(value);
    const result = address.parametersFromAddress(`#${encoded}`);
    assert.equal(result.kind, 'parameters', encoded);
    return { encoded, parameters: result.parameters };
}

function assertRoundTrip(value) {
    const { encoded, parameters } = decode(value);
    assert.deepEqual(
        JSON.parse(JSON.stringify(parameters)),
        JSON.parse(JSON.stringify(value)),
        encoded,
    );
    return encoded;
}

describe('address parameter conversion', () => {
    for (const key of definitions.ATTRACTOR_KEYS.filter(key => key !== 'custom')) {
        it(`round-trips ${key}`, () => {
            const value = schema.createDefaultParameters();
            value.attractor = key;
            const spec = definitions.ATTRACTORS[key].spec[0];
            value.attractorParameters[key][spec.key] =
                spec.defaultValue + spec.step * 0.123456789;
            value.dt = 0.007123456789012345;
            value.speed = 2.345678901234567;
            assertRoundTrip(value);
        });
    }

    for (const dimensions of [2, 4, 8]) {
        it(`round-trips a ${dimensions}D custom equation`, () => {
            const value = schema.createDefaultParameters();
            value.attractor = 'custom';
            value.customDimensions = dimensions;
            value.attractorParameters.custom = {
                __dimensions: dimensions,
                dx_one: 0.12345678901234568,
                [`d${dimensions === 8 ? 'x8' : dimensions === 4 ? 'w' : 'y'}_x`]:
                    -2.75,
            };
            value.customStart = Array.from(
                { length: dimensions },
                (_, index) => index / 7 - 0.1,
            );
            value.graphs = dimensions === 2 ? [0, 1] : [dimensions - 2, dimensions - 1];
            value.projections = [[dimensions - 2, dimensions - 1]];
            value.renderAxes = dimensions === 2
                ? [0, 1, 0]
                : [dimensions - 3, dimensions - 2, dimensions - 1];
            assertRoundTrip(value);
        });
    }

    it('round-trips a custom palette and view choices', () => {
        const value = schema.createDefaultParameters();
        value.view = '2d';
        value.graphs = [0, 2];
        value.projections = [[0, 1], [1, 2]];
        value.palette = 'custom:source';
        value.customPalette = {
            id: 'source',
            name: 'My warm/cold palette',
            mode: 'gradient',
            colors: ['#102030', '#abcdef', '#ffffff'],
        };
        const { parameters } = decode(value);
        assert.equal(parameters.customPalette?.name, value.customPalette.name);
        assert.equal(parameters.customPalette?.mode, value.customPalette.mode);
        assert.deepEqual(parameters.customPalette?.colors, value.customPalette.colors);
        assert.equal(
            parameters.palette,
            `custom:${parameters.customPalette?.id}`,
        );
    });

    it('preserves exact numbers and ignores unsupported versions', () => {
        const value = clone(schema.createDefaultParameters());
        value.dt = 0.12345678901234568;
        value.particleCount = 13;
        value.tail = 4321;
        value.autoRotate = true;
        value.coordinateGrid = true;
        value.trajectory = 'points';
        value.singleColor = '#123456';
        value.palette = 'single';
        assertRoundTrip(value);
        assert.equal(
            address.parametersFromAddress('#v=999&a=rossler').kind,
            'unsupported',
        );
        const maximum = clone(schema.createDefaultParameters());
        maximum.maximumSpeed = true;
        const encoded = address.parametersToAddress(maximum);
        assert.doesNotMatch(encoded, /maximum|frame/i);
        assert.equal(
            address.parametersFromAddress(encoded).parameters.maximumSpeed,
            false,
        );
    });

    it('safely ignores broken and memory-hostile input', () => {
        for (const source of [
            '#v=1&a=lorenz&sigma=%E0%A4%A',
            '#v=1&a=custom&dims=999999999999&start=1,2',
            '#v=1&particles=999999999999&tail=999999999999',
        ]) {
            const result = address.parametersFromAddress(source);
            assert.doesNotThrow(() => JSON.stringify(result));
            assert.ok(['parameters', 'invalid', 'unsupported'].includes(result.kind));
        }
    });

    it('keeps large valid capacities for allocation by the simulation', () => {
        const result = address.parametersFromAddress(
            '#v=1&a=lorenz&particles=10001&tail=100',
        );
        assert.equal(result.kind, 'parameters');
        assert.equal(result.parameters.particleCount, 10001);
        assert.equal(result.parameters.tail, 100);
        assert.match(
            address.parametersToAddress(result.parameters),
            /particles=10001&tail=100/,
        );
    });
});
