# Release

The published version is `https://kypaku.github.io/pages/sa2027/`.

## Prepare

1. Update `package.json`, `package-lock.json`, `CITATION.cff`, and
   `docs/CHANGELOG.md` together.
2. Run `npm ci`, `npm run lint`, `npm test`, and `npm run build`.
3. Inspect the build with `npm run preview`.

The release build uses a relative Vite base, so it can be copied into any
folder. Canonical and social URLs remain absolute.

## Publish the website

The checked-in Node script builds and synchronizes only the target folder. It
never commits or pushes:

```text
npm run release
```

The default target is `../kypaku.github.io/pages/sa2027`. Google verification,
`CNAME`, and `.nojekyll` are preserved. If
`pages/sa2027.body.html` exists beside the target folder, its site-only markup
is inserted after the opening `<body>` tag. A missing counter file is harmless.

Use `npm run release -- --dry-run` to compare an existing `dist/` without
building or writing. A custom target is available with `--target <dir>`.

## Windows release helper

`scripts/release/release.ps1` checks the source and, after an explicit
confirmation, creates the annotated tag and performs the pushes. It always
prompts again before those write operations. `-DryRun` performs checks without
writes, and `-SkipSite` lets the tag-triggered CI job publish the site.

```text
powershell -ExecutionPolicy Bypass -File .\scripts\release\release.ps1 -DryRun
```

## Automatic site deploy

On a `v*` tag, `.github/workflows/ci.yml` can publish `dist/` into
`Kypaku/kypaku.github.io/pages/sa2027` and push `main`. It requires the
`SITE_DEPLOY_TOKEN` repository secret. The token is used only by the site
checkout and the final push step. Without the secret, deployment is skipped
with a notice; the release artifact is still produced.

## DOI draft (Zenodo)

Zenodo publication is deliberately separate from the website release:

```text
npm run zenodo -- --dry-run
npm run zenodo
```

The first command only prints metadata and never uploads. The second creates
or updates a draft. Add `--publish` only after reviewing that draft in Zenodo.
The token is read from `ZENODO_TOKEN`, then `~/.sa2027/zenodo-token`, then
`~/.ca2026/zenodo-token`.
The `doi` in `CITATION.cff` is the concept DOI and does not change between
versions.
