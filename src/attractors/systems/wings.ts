import type { AttractorDefinition } from '../definitions';
import { defineSystem, parameter } from './shared';

export const WING_SYSTEMS = {
    'four-wing': defineSystem({
        name: 'Four-wing',
        description: 'Quadratic terms bend the trajectory into four compact lobes.',
        equation: 'ẋ = ax + yz<br>ẏ = bx + cy − xz<br>ż = −z − xy',
        spec: [
            parameter('a', 'a', -0.5, 1, 0.001, 0.2),
            parameter('b', 'b', -0.5, 0.5, 0.001, 0.01),
            parameter('c', 'c', -1, 1, 0.01, -0.4),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = parameters.a * x + y * z;
            output[1] = parameters.b * x + parameters.c * y - x * z;
            output[2] = -z - x * y;
        },
        dimensions: 3,
        start: [1.3, -0.18, 0.01],
    }),
    'sprott-b': defineSystem({
        name: 'Sprott B',
        description: 'A sparse set of products and constants makes a compact curved orbit.',
        equation: 'ẋ = ayz<br>ẏ = x − by<br>ż = c − xy',
        spec: [
            parameter('a', 'a', 0, 2, 0.01, 1),
            parameter('b', 'b', 0, 2, 0.01, 1),
            parameter('c', 'c', 0, 2, 0.01, 1),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = parameters.a * y * z;
            output[1] = x - parameters.b * y;
            output[2] = parameters.c - x * y;
        },
        dimensions: 3,
        start: [0.1, 0.1, 0.1],
    }),
    rucklidge: defineSystem({
        name: 'Rucklidge',
        description: 'A symmetric double-scroll-like orbit rises and falls through z.',
        equation: 'ẋ = −kx + λy − yz<br>ẏ = x<br>ż = −z + y²',
        spec: [
            parameter('k', 'k', 0, 5, 0.1, 2),
            parameter('lambda', 'λ', 0, 10, 0.1, 6.7),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = -parameters.k * x + parameters.lambda * y - y * z;
            output[1] = x;
            output[2] = -z + y * y;
        },
        dimensions: 3,
        start: [1, 0, 4.5],
    }),
    'burke-shaw': defineSystem({
        name: 'Burke–Shaw',
        description: 'A rotationally paired x-y flow traces two small, dense lobes.',
        equation: 'ẋ = −s(x + y)<br>ẏ = −y − sxz<br>ż = sxy + v',
        spec: [
            parameter('s', 's', 0, 20, 0.1, 10),
            parameter('v', 'v', 0, 8, 0.001, 4.272),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = -parameters.s * (x + y);
            output[1] = -y - parameters.s * x * z;
            output[2] = parameters.s * x * y + parameters.v;
        },
        dimensions: 3,
        start: [0.6, 0, 0],
    }),
} satisfies Partial<Record<string, AttractorDefinition>>;
