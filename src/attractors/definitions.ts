import {
    DEFAULT_CUSTOM_PARAMETERS,
    polynomialDerivative,
} from './equation/polynomial';
import { COUPLED_SYSTEMS } from './systems/coupled';
import { CROSSED_SYSTEMS } from './systems/crossed';
import { WING_SYSTEMS } from './systems/wings';

export const ATTRACTOR_KEYS = [
    'lorenz',
    'rossler',
    'aizawa',
    'thomas',
    'halvorsen',
    'chen',
    'lu',
    'dadras',
    'chen-lee',
    'four-wing',
    'sprott-b',
    'rucklidge',
    'burke-shaw',
    'newton-leipnik',
    'arneodo',
    'chua',
    'sakarya',
    'custom',
] as const;

export type AttractorKey = (typeof ATTRACTOR_KEYS)[number];
export type AttractorParameters = Record<string, number>;
export type Derivative = (
    state: readonly number[],
    parameters: AttractorParameters,
    output: number[],
) => void;

export interface ParameterSpec {
    key: string;
    label: string;
    min: number;
    max: number;
    step: number;
    defaultValue: number;
}

export interface AttractorDefinition {
    name: string;
    description: string;
    equation: string;
    spec: ParameterSpec[];
    derivative: Derivative;
    dimensions: number;
    start: readonly number[];
    cameraDirection?: readonly [number, number, number];
    parameters: AttractorParameters;
}

function defineAttractor(
    definition: Omit<AttractorDefinition, 'parameters'>,
): AttractorDefinition {
    return {
        ...definition,
        parameters: Object.fromEntries(
            definition.spec.map((parameter) => [parameter.key, parameter.defaultValue]),
        ),
    };
}

export const ATTRACTORS: Record<AttractorKey, AttractorDefinition> = {
    lorenz: defineAttractor({
        name: 'Lorenz',
        description: 'A Rayleigh convection model (1963): a two-winged “butterfly.”',
        equation: 'ẋ = σ(y − x)<br>ẏ = x(ρ − z) − y<br>ż = xy − βz',
        spec: [
            { key: 'sigma', label: 'σ', min: 0, max: 30, step: 0.1, defaultValue: 10 },
            { key: 'rho', label: 'ρ', min: 0, max: 60, step: 0.5, defaultValue: 28 },
            { key: 'beta', label: 'β (8/3)', min: 0, max: 8, step: 0.001, defaultValue: 8 / 3 },
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = parameters.sigma * (y - x);
            output[1] = x * (parameters.rho - z) - y;
            output[2] = x * y - parameters.beta * z;
        },
        dimensions: 3,
        start: [0.1, 0, 0],
    }),
    rossler: defineAttractor({
        name: 'Rössler',
        description: 'A ribbon winding into a spiral, with just one nonlinear term.',
        equation: 'ẋ = −y − z<br>ẏ = x + ay<br>ż = b + z(x − c)',
        spec: [
            { key: 'a', label: 'a', min: 0, max: 0.6, step: 0.005, defaultValue: 0.2 },
            { key: 'b', label: 'b', min: 0, max: 0.6, step: 0.005, defaultValue: 0.2 },
            { key: 'c', label: 'c', min: 0, max: 20, step: 0.1, defaultValue: 5.7 },
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = -y - z;
            output[1] = x + parameters.a * y;
            output[2] = parameters.b + z * (x - parameters.c);
        },
        dimensions: 3,
        start: [1, 1, 1],
    }),
    aizawa: defineAttractor({
        name: 'Aizawa',
        description: 'A torus-like attractor pierced by the z-axis.',
        equation: 'ẋ = (z − b)x − dy<br>ẏ = dx + (z − b)y<br>ż = c + az − z³/3 − (x² + y²)(1 + ez) + fzx³',
        spec: [
            { key: 'a', label: 'a', min: 0, max: 2, step: 0.01, defaultValue: 0.95 },
            { key: 'b', label: 'b', min: 0, max: 2, step: 0.01, defaultValue: 0.7 },
            { key: 'c', label: 'c', min: 0, max: 2, step: 0.01, defaultValue: 0.6 },
            { key: 'd', label: 'd', min: 0, max: 6, step: 0.05, defaultValue: 3.5 },
            { key: 'e', label: 'e', min: 0, max: 1, step: 0.01, defaultValue: 0.25 },
            { key: 'f', label: 'f', min: 0, max: 1, step: 0.01, defaultValue: 0.1 },
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = (z - parameters.b) * x - parameters.d * y;
            output[1] = parameters.d * x + (z - parameters.b) * y;
            output[2] =
                parameters.c +
                parameters.a * z -
                z * z * z / 3 -
                (x * x + y * y) * (1 + parameters.e * z) +
                parameters.f * z * x * x * x;
        },
        dimensions: 3,
        start: [0.1, 0, 0],
    }),
    thomas: defineAttractor({
        name: 'Thomas',
        description: 'Cyclically symmetric; a slow drift through a lattice of sine waves.',
        equation: 'ẋ = sin(y) − bx<br>ẏ = sin(z) − by<br>ż = sin(x) − bz',
        spec: [
            { key: 'b', label: 'b', min: 0.02, max: 0.35, step: 0.001, defaultValue: 0.208186 },
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = Math.sin(y) - parameters.b * x;
            output[1] = Math.sin(z) - parameters.b * y;
            output[2] = Math.sin(x) - parameters.b * z;
        },
        dimensions: 3,
        // Несимметричная точка не позволяет остаться на оси x = y = z в неподвижной точке.
        start: [1.1, 1.1, -0.01],
    }),
    halvorsen: defineAttractor({
        name: 'Halvorsen',
        description: 'Cyclically symmetric, with three curved “wings.”',
        equation: 'ẋ = −ax − 4y − 4z − y²<br>ẏ = −ay − 4z − 4x − z²<br>ż = −az − 4x − 4y − x²',
        spec: [
            { key: 'a', label: 'a', min: 0.1, max: 3, step: 0.01, defaultValue: 1.4 },
        ],
        derivative(state, parameters, output) {
            const [x, y, z] = state;
            output[0] = -parameters.a * x - 4 * y - 4 * z - y * y;
            output[1] = -parameters.a * y - 4 * z - 4 * x - z * z;
            output[2] = -parameters.a * z - 4 * x - 4 * y - x * x;
        },
        dimensions: 3,
        start: [-1, 0, 0],
    }),
    ...COUPLED_SYSTEMS,
    ...WING_SYSTEMS,
    ...CROSSED_SYSTEMS,
    custom: {
        name: 'Custom equation',
        description: 'A general polynomial system of degree three.',
        equation: '',
        spec: [],
        derivative: polynomialDerivative,
        dimensions: 3,
        start: [0.1, 0, 0],
        parameters: { ...DEFAULT_CUSTOM_PARAMETERS },
    },
};
