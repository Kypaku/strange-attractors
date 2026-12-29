import type { AttractorDefinition } from '../definitions';
import { defineSystem, parameter } from './shared';

export const COUPLED_SYSTEMS = {
    chen: defineSystem({
        name: 'Chen',
        description: 'Three coupled equations form a broad, two-lobed trajectory.',
        equation: 'ẋ = a(y − x)<br>ẏ = (c − a)x − xz + cy<br>ż = xy − bz',
        spec: [
            parameter('a', 'a', 0, 60, 0.1, 35),
            parameter('b', 'b', 0, 10, 0.1, 3),
            parameter('c', 'c', 0, 60, 0.1, 28),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = parameters.a * (y - x);
            output[1] = (parameters.c - parameters.a) * x - x * z + parameters.c * y;
            output[2] = x * y - parameters.b * z;
        },
        dimensions: 3,
        start: [-10, 0, 37],
    }),
    lu: defineSystem({
        name: 'Lü',
        description: 'A smooth, folded two-wing trajectory with nonlinear x-z coupling.',
        equation: 'ẋ = a(y − x)<br>ẏ = −xz + cy<br>ż = xy − bz',
        spec: [
            parameter('a', 'a', 0, 60, 0.1, 36),
            parameter('b', 'b', 0, 10, 0.1, 3),
            parameter('c', 'c', 0, 40, 0.1, 20),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = parameters.a * (y - x);
            output[1] = -x * z + parameters.c * y;
            output[2] = x * y - parameters.b * z;
        },
        dimensions: 3,
        start: [1, 1, 1],
    }),
    dadras: defineSystem({
        name: 'Dadras',
        description: 'A sharply folded orbit is driven by three quadratic coupling terms.',
        equation: 'ẋ = y − ax + byz<br>ẏ = cy − xz + z<br>ż = dxy − ez',
        spec: [
            parameter('a', 'a', 0, 6, 0.05, 3),
            parameter('b', 'b', 0, 5, 0.1, 2.7),
            parameter('c', 'c', 0, 4, 0.1, 1.7),
            parameter('d', 'd', 0, 4, 0.1, 2),
            parameter('e', 'e', 0, 20, 0.1, 9),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = y - parameters.a * x + parameters.b * y * z;
            output[1] = parameters.c * y - x * z + z;
            output[2] = parameters.d * x * y - parameters.e * z;
        },
        dimensions: 3,
        start: [1, 1, 0],
    }),
    'chen-lee': defineSystem({
        name: 'Chen–Lee',
        description: 'Quadratic coupling produces a narrow, looping orbit above the xy plane.',
        equation: 'ẋ = ax − yz<br>ẏ = by + xz<br>ż = cz + xy/3',
        spec: [
            parameter('a', 'a', -10, 10, 0.05, 5),
            parameter('b', 'b', -20, 0, 0.1, -10),
            parameter('c', 'c', -1, 0, 0.01, -0.38),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = parameters.a * x - y * z;
            output[1] = parameters.b * y + x * z;
            output[2] = parameters.c * z + x * y / 3;
        },
        dimensions: 3,
        start: [1, 0, 4.5],
    }),
} satisfies Partial<Record<string, AttractorDefinition>>;
