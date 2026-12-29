import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rolldown } from 'rolldown';

async function load(path) {
    const bundle = await rolldown({ input: path });
    const result = await bundle.generate({ format: 'es' });
    await bundle.close();
    const source = Buffer.from(result.output[0].code).toString('base64');
    return import(`data:text/javascript;base64,${source}`);
}

const definitions = await load('src/attractors/definitions.ts');
const integration = await load('src/attractors/integration.ts');
const { ATTRACTORS, ATTRACTOR_KEYS } = definitions;
const { rk4 } = integration;
const DT = 0.005;
const TRANSIENT_STEPS = Math.round(100 / DT);
const ORBIT_STEPS = Math.round(200 / DT);
const NEW_KEYS = ATTRACTOR_KEYS.slice(5, -1);
const RANGES = {
    chen: [[-26, 26], [-30, 30], [6, 49]],
    lu: [[-23, 23], [-26, 26], [3, 41]],
    dadras: [[-17, 21], [-12, 8], [-15, 11]],
    'chen-lee': [[-15, 15], [-12, 12], [4, 14]],
    'four-wing': [[-3, 4], [-4, 3], [-3, 3]],
    'sprott-b': [[-6, 6], [-3, 3], [-5, 5]],
    rucklidge: [[-10, 10], [-6, 6], [0, 15]],
    'burke-shaw': [[-2, 2], [-2, 2], [-2, 2]],
    'newton-leipnik': [[-0.9, 0.9], [-0.4, 0.4], [-0.2, 0.6]],
    arneodo: [[-3.5, 3.5], [-6, 6], [-11, 11]],
    chua: [[-2.3, 2.3], [-0.4, 0.4], [-3.6, 3.6]],
    sakarya: [[-37, 38], [-21, 21], [-16, 19]],
};

function assertExpandedRange(key, state) {
    for (let axis = 0; axis < 3; axis++) {
        const [minimum, maximum] = RANGES[key][axis];
        const expandedMinimum = minimum < 0 ? 1.3 * minimum : 0;
        const expandedMaximum = maximum > 0 ? 1.3 * maximum : 0;
        assert.ok(
            state[axis] >= expandedMinimum && state[axis] <= expandedMaximum,
            `${key} axis ${axis}: ${state[axis]} outside `
                + `[${expandedMinimum}, ${expandedMaximum}]`,
        );
    }
}

describe('built-in systems', () => {
    it('keeps the required list order', () => {
        assert.deepEqual([...NEW_KEYS], Object.keys(RANGES));
        assert.equal(ATTRACTOR_KEYS.at(-1), 'custom');
    });

    it('rejects values outside the literal scaled ranges', () => {
        assert.throws(
            () => assertExpandedRange('dadras', [0, 0, 30]),
            /outside \[-19\.5, 14\.3\]/,
        );
    });

    it('only overrides the Chua camera direction', () => {
        assert.deepEqual([...ATTRACTORS.chua.cameraDirection], [0.64, 0, -0.77]);
        for (const key of ATTRACTOR_KEYS.filter(key => key !== 'chua')) {
            assert.equal(ATTRACTORS[key].cameraDirection, undefined, key);
        }
    });

    for (const key of ATTRACTOR_KEYS.filter(key => key !== 'custom')) {
        it(`${key} has a finite default orbit`, () => {
            const system = ATTRACTORS[key];
            const state = [...system.start];
            for (let step = 0; step < TRANSIENT_STEPS + ORBIT_STEPS; step++) {
                rk4(state, system.derivative, system.parameters, DT);
                assert.ok(state.every(Number.isFinite), `${key} is non-finite`);
                if (step >= TRANSIENT_STEPS && RANGES[key]) {
                    assertExpandedRange(key, state);
                }
            }
        });
    }

    for (const key of NEW_KEYS) {
        it(`${key} separates nearby default orbits`, () => {
            const system = ATTRACTORS[key];
            const first = [...system.start];
            const second = [...system.start];
            second[0] += 1e-8;
            const renormalizationSteps = 10;
            const initialSeparation = Math.hypot(
                second[0] - first[0],
                second[1] - first[1],
                second[2] - first[2],
            );
            let totalLogGrowth = 0;
            let measuredSteps = 0;
            for (let step = 0; step < TRANSIENT_STEPS + ORBIT_STEPS; step++) {
                rk4(first, system.derivative, system.parameters, DT);
                rk4(second, system.derivative, system.parameters, DT);
                if ((step + 1) % renormalizationSteps === 0) {
                    const delta = second.map((value, axis) => value - first[axis]);
                    const separation = Math.hypot(...delta);
                    assert.ok(Number.isFinite(separation) && separation > 0);
                    if (step >= TRANSIENT_STEPS) {
                        totalLogGrowth += Math.log(separation / initialSeparation);
                        measuredSteps += renormalizationSteps;
                    }
                    for (let axis = 0; axis < 3; axis++) {
                        second[axis] = first[axis]
                            + delta[axis] * initialSeparation / separation;
                    }
                }
            }
            const exponent = totalLogGrowth / (measuredSteps * DT);
            assert.ok(exponent > 0.03, `${key} exponent is ${exponent}`);
        });
    }

    it('makes every default reachable by its slider step', () => {
        for (const key of NEW_KEYS) {
            for (const spec of ATTRACTORS[key].spec) {
                const offset = (spec.defaultValue - spec.min) / spec.step;
                assert.ok(
                    Math.abs(offset - Math.round(offset)) < 1e-8,
                    `${key}.${spec.key} is not reachable`,
                );
            }
        }
    });
});
