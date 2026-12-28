# SA2027: Strange Attractors Explorer

[Open SA2027 in the browser](https://kypaku.github.io/pages/sa2027/)

![A colourful three-dimensional Lorenz attractor rendered by SA2027](https://kypaku.github.io/pages/sa2027/screen1.jpg)

SA2027 is a Vue 3, TypeScript, and three.js viewer for deterministic chaotic
systems. It runs entirely in the browser: no account, backend, or downloaded
dataset is required.

## Features

- Lorenz, Rössler, Aizawa, Thomas, and Halvorsen attractors.
- An editable cubic polynomial differential system with a configurable start
  point.
- Adjustable equation parameters, integration step, particle count, tail
  length, frame rate, colours, and camera view.
- Animated 3D line or point trajectories, a coordinate grid, 2D projections,
  and 1D coordinate-versus-time graphs.
- Built-in and editable custom palettes, with English and Russian interfaces.
- JSON parameter export/import and local browser persistence.
- Off-screen high-resolution PNG rendering with presets and custom dimensions.

## Run locally

```text
npm ci
npm run dev
```

On Windows, `dev.ps1` performs the same setup and starts the Vite development
server.

Use `npm run build` for a production build and `npm run preview` to inspect it.
The Vite base is relative, so the build also runs from a nested folder.

## How it is calculated

Every trajectory advances with the classical fourth-order Runge-Kutta method
(RK4). The default step is `dt = 0.005`; the controls allow a different positive
step. Built-in systems start at the point declared by their attractor
definition. Additional particles start at small, deterministic offsets
(`0.004 * index` on the three axes, scaled by `0.8`, `1`, and `0.6`).

The live 3D tail is a `Float32Array`, which limits those coordinates to
single-precision values. Coordinate graph data and simulation time are kept in
`Float64Array` buffers. Still renders discard 2,000 transient integration steps
before collecting the requested points, and use the app's selected RK4 state,
parameters, step, camera, and palette.

## Browser storage

The app stores current viewer parameters, application settings, custom
palettes, and the last still-render settings in `localStorage`. Parameter files
can also be saved and loaded explicitly as JSON. No telemetry or server-side
storage is used.

## Citation

Citation metadata is available in [`CITATION.cff`](CITATION.cff) and is copied
into the production build.

## Licence

SA2027 is MIT licensed; see [LICENSE](LICENSE). The published bundle includes
the full licences for three.js, Vue, and Vue's runtime packages in
[`THIRD-PARTY-LICENSES.txt`](https://kypaku.github.io/pages/sa2027/THIRD-PARTY-LICENSES.txt).
