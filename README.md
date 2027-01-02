# SA2027: Strange Attractors Explorer

[Open SA2027 in the browser](https://kypaku.github.io/pages/sa2027/)

[![Lorenz attractor changing from rho 28 to 60 and back](docs/images/lorenz-rho-animation.webp)](https://kypaku.github.io/pages/sa2027/#v=1&a=lorenz)

SA2027 is a browser viewer for strange attractors. It uses Vue 3, TypeScript,
and three.js to calculate and show live trajectories.

## Examples

| Example | What it shows |
| --- | --- |
| [![Lorenz attractor](docs/images/lorenz.jpg)](https://kypaku.github.io/pages/sa2027/#v=1&a=lorenz) | The classic Lorenz system with its default parameters. |
| [![Lorenz attractor with rho 50](docs/images/lorenz-rho50.jpg)](https://kypaku.github.io/pages/sa2027/#v=1&a=lorenz&rho=50) | Changing ρ from 28 to 50 makes the wings taller and the orbit denser. |
| [![Thomas attractor](docs/images/thomas.jpg)](https://kypaku.github.io/pages/sa2027/#v=1&a=thomas&palette=ocean) | The cyclic Thomas system in the Ocean palette. |
| [![Lorenz projections in 2D](docs/images/lorenz-2d.jpg)](https://kypaku.github.io/pages/sa2027/#v=1&a=lorenz&view=2d&palette=forest) | Lorenz shown as the xy, xz, and yz projections. |
| [![Four-dimensional hyperchaotic Rössler system](docs/images/rossler-4d.jpg)](https://kypaku.github.io/pages/sa2027/#v=1&a=custom&dims=4&start=-10%2C-6%2C0%2C10&eq=dw_w%3A0.05%3Bdw_z%3A-0.5%3Bdx_y%3A-1%3Bdx_z%3A-1%3Bdy_w%3A1%3Bdy_x%3A1%3Bdy_y%3A0.25%3Bdz_one%3A3%3Bdz_xz%3A1&tail=15000&axes=xyw&speed=10) | The 4D hyperchaotic Rössler preset, drawn on the x, y, and w axes. |
| [![Aizawa attractor in a custom palette](docs/images/custom-palette.jpg)](https://kypaku.github.io/pages/sa2027/#v=1&a=aizawa&palette=custom&pname=Release+palette&pmode=gradient&pcolors=%23ff4f77%2C%23ffb21a%2C%23dfff4f%2C%234fffaa%2C%2324e7ff%2C%234f9fff%2C%23a855ff%2C%23ff7ad9) | Aizawa with an eight-colour custom gradient named “Release palette.” |

## Features

- Seventeen built-in systems: Lorenz, Rössler, Aizawa, Thomas, Halvorsen,
  Chen, Lü, Dadras, Chen–Lee, Four-wing, Sprott B, Rucklidge, Burke–Shaw,
  Newton–Leipnik, Arneodo, Chua, and Sakarya.
- Custom cubic polynomial equations from 2D upward. The dimension selector
  offers 2D to 6D, then “Other” for a custom count.
- 3D views, 2D projections, and 1D coordinate-time graphs. Systems with more
  than three dimensions let you choose the three displayed axes.
- Adjustable parameters, integration step, particles, tail, and speed.
  “Maximum” runs as fast as the browser can.
- A resizable, remembered left control panel with pointer and keyboard access.
- Built-in and custom palettes, line or point trajectories, a camera grid, and
  camera rotation.
- Large PNG stills with line or point trajectories.
- Videos of moving particles or the whole attractor. A video can change
  parameters along a one-way or round-trip course. The browser encodes WebM
  or MP4, depending on codec support.
- Copyable links carry the displayed system and most viewer settings. Parameters
  can also be saved to and loaded from JSON files.
- English and Russian interfaces.
- A bilingual library of scientific papers and related applications.

Numerical inputs have no upper limit. Very large values can freeze the tab.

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
(RK4). The default step is `dt = 0.005`. Systems start at the point declared by
their definition.

Additional particles use deterministic offsets: `0.8 * index * 0.004`,
`index * 0.004`, and `0.6 * index * 0.004` for x, y, and z. For coordinate 4
and above, the coefficient is `0.5 + (coordinate % 3) * 0.1`. Still rendering
discards 2,000 transient integration steps for each particle, then collects
the requested points.

## Browser storage

The app stores viewer parameters, application and export settings, and custom
palettes in `localStorage`. Parameter files can also be saved and loaded as
JSON. Parameters and palettes stay in the browser; there is no server-side
storage.

A link carries its parameters in the part after `#`. That fragment is not sent
to the server. Opening a link does not overwrite your stored viewer settings
until you change a viewer parameter.

The published page counts visits with Yandex Metrika through a site-only
snippet added by the release script; a local copy has no visit counter.

## Citation

Citation metadata is available in [`CITATION.cff`](CITATION.cff) and is copied
into the production build. The concept DOI
[`10.5281/zenodo.25760925`](https://doi.org/10.5281/zenodo.25760925) always
leads to the newest version.

## Licence

SA2027 is MIT licensed; see [LICENSE](LICENSE). The build creates
`THIRD-PARTY-LICENSES.txt` with the full licences for three.js, Vue, Vue's
runtime packages, and Mediabunny. Mediabunny is licensed under MPL-2.0.
