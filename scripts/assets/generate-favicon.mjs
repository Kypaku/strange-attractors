import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const target = fileURLToPath(new URL('../../public/favicon.svg', import.meta.url));
const dt = 0.004;
const parameters = { sigma: 10, rho: 28, beta: 8 / 3 };
let state = [0.1, 0, 0];

function derivative(x, y, z) {
    return [
        parameters.sigma * (y - x),
        x * (parameters.rho - z) - y,
        x * y - parameters.beta * z,
    ];
}

function rk4() {
    const k1 = derivative(...state);
    const k2 = derivative(
        state[0] + dt * k1[0] / 2,
        state[1] + dt * k1[1] / 2,
        state[2] + dt * k1[2] / 2,
    );
    const k3 = derivative(
        state[0] + dt * k2[0] / 2,
        state[1] + dt * k2[1] / 2,
        state[2] + dt * k2[2] / 2,
    );
    const k4 = derivative(
        state[0] + dt * k3[0],
        state[1] + dt * k3[1],
        state[2] + dt * k3[2],
    );
    state = state.map((value, index) =>
        value + dt * (k1[index] + 2 * k2[index] + 2 * k3[index] + k4[index]) / 6,
    );
}

const points = [];
for (let index = 0; index < 5000; index++) {
    rk4();
    if (index >= 1200 && index % 10 === 0) {
        points.push([state[0], state[2]]);
    }
}

const xs = points.map(([x]) => x);
const zs = points.map(([, z]) => z);
const minX = Math.min(...xs);
const maxX = Math.max(...xs);
const minZ = Math.min(...zs);
const maxZ = Math.max(...zs);
const projected = points.map(([x, z]) => [
    3 + 26 * (x - minX) / (maxX - minX),
    29 - 24 * (z - minZ) / (maxZ - minZ),
]);
const path = projected.map(([x, y], index) =>
    `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`,
).join(' ');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <defs>
        <linearGradient id="wing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#22d3ee"/>
            <stop offset=".5" stop-color="#8b5cf6"/>
            <stop offset="1" stop-color="#fb7185"/>
        </linearGradient>
    </defs>
    <rect x="1" y="1" width="30" height="30" rx="8" fill="#080b12" stroke="#f8fafc" stroke-width="1"/>
    <path d="${path}" fill="none" stroke="url(#wing)" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;

writeFileSync(target, svg);
console.log(`generated ${target} (${Buffer.byteLength(svg)} bytes)`);
