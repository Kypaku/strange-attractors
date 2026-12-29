import type { AttractorDefinition } from '../definitions';
import { defineSystem, parameter } from './shared';

export const CROSSED_SYSTEMS = {
    'newton-leipnik': defineSystem({
        name: 'Newton–Leipnik',
        description: 'Crossed quadratic terms create a small, interwoven multi-lobed orbit.',
        equation: 'ẋ = −ax + y + 10yz<br>ẏ = −x − 0.4y + 5xz<br>ż = bz − 5xy',
        spec: [
            parameter('a', 'a', 0, 1, 0.01, 0.4),
            parameter('b', 'b', 0, 0.5, 0.001, 0.175),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = -parameters.a * x + y + 10 * y * z;
            output[1] = -x - 0.4 * y + 5 * x * z;
            output[2] = parameters.b * z - 5 * x * y;
        },
        dimensions: 3,
        start: [0.349, 0, -0.16],
    }),
    arneodo: defineSystem({
        name: 'Arneodo',
        description: 'A cubic term drives a broad orbit through several alternating folds.',
        equation: 'ẋ = y<br>ẏ = z<br>ż = ax − by − z − x³',
        spec: [
            parameter('a', 'a', 0, 10, 0.1, 5.5),
            parameter('b', 'b', 0, 8, 0.1, 3.5),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = y;
            output[1] = z;
            output[2] = parameters.a * x - parameters.b * y - z - x * x * x;
        },
        dimensions: 3,
        start: [0.1, 0, 0],
    }),
    chua: defineSystem({
        name: 'Chua',
        description: 'A piecewise-linear nonlinearity bends the flow into two linked scrolls.',
        equation:
            'ẋ = α(y − x − h(x))<br>ẏ = x − y + z<br>ż = −βy'
            + '<br>h(x) = m₁x + ½(m₀ − m₁)(|x + 1| − |x − 1|)',
        spec: [
            parameter('alpha', 'α', 0, 30, 0.1, 15.6),
            parameter('beta', 'β', 0, 50, 0.1, 28),
            parameter('m0', 'm₀', -2, 0, 1 / 7, -8 / 7),
            parameter('m1', 'm₁', -2, 0, 1 / 7, -5 / 7),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            const nonlinear = parameters.m1 * x
                + 0.5 * (parameters.m0 - parameters.m1)
                * (Math.abs(x + 1) - Math.abs(x - 1));
            output[0] = parameters.alpha * (y - x - nonlinear);
            output[1] = x - y + z;
            output[2] = -parameters.beta * y;
        },
        dimensions: 3,
        start: [0.7, 0, 0],
        cameraDirection: [0.64, 0, -0.77],
    }),
    sakarya: defineSystem({
        name: 'Sakarya',
        description: 'Sign-changing quadratic feedback forms a wide, vertically folded orbit.',
        equation: 'ẋ = −x + y + yz<br>ẏ = −x − y + axz<br>ż = z − bxy',
        spec: [
            parameter('a', 'a', 0, 1, 0.01, 0.4),
            parameter('b', 'b', 0, 1, 0.01, 0.3),
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = -x + y + y * z;
            output[1] = -x - y + parameters.a * x * z;
            output[2] = z - parameters.b * x * y;
        },
        dimensions: 3,
        start: [1, -1, 1],
    }),
} satisfies Partial<Record<string, AttractorDefinition>>;
