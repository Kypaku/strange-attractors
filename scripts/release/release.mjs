// Синхронизирует production-сборку с папкой GitHub Pages.
// Скрипт не делает commit, tag или push; он только собирает и копирует файлы.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../..',
);
const distDir = path.join(repoRoot, 'dist');
const DEFAULT_TARGET = path.resolve(
    repoRoot,
    '../kypaku.github.io/pages/sa2027',
);
const KEEP_PATTERNS = [/^google[0-9a-f]+\.html$/i, /^CNAME$/, /^\.nojekyll$/];

export function parseArgs(argv) {
    const options = {
        target: DEFAULT_TARGET,
        dryRun: process.env.npm_config_dry_run === 'true',
        skipBuild: false,
        keep: [],
        help: false,
    };
    for (let index = 0; index < argv.length; index++) {
        const argument = argv[index];
        if (argument === '--dry-run' || argument === '-n') {
            options.dryRun = true;
        } else if (argument === '--skip-build') {
            options.skipBuild = true;
        } else if (argument === '--help' || argument === '-h') {
            options.help = true;
        } else if (argument === '--target' || argument === '--keep') {
            const value = argv[++index];
            if (!value) {
                fail(`${argument} needs a value`);
            }
            if (argument === '--target') {
                options.target = path.resolve(value);
            } else {
                options.keep.push(value.replaceAll('\\', '/'));
            }
        } else if (argument.startsWith('--target=')) {
            options.target = path.resolve(argument.slice(9));
        } else if (argument.startsWith('--keep=')) {
            options.keep.push(argument.slice(7).replaceAll('\\', '/'));
        } else if (
            process.env.npm_config_target
            && argument === process.env.npm_config_target
        ) {
            // npm 11 переносит значение --target в отдельный аргумент.
            options.target = path.resolve(argument);
        } else if (
            process.env.npm_lifecycle_event === 'release'
            && !argument.startsWith('-')
        ) {
            options.target = path.resolve(argument);
        } else {
            fail(`unknown argument: ${argument} (see --help)`);
        }
    }
    return options;
}

function fail(message) {
    console.error(`release: ${message}`);
    process.exit(1);
}

function listFiles(directory) {
    const output = [];
    const walk = (subdirectory) => {
        const current = path.join(directory, subdirectory);
        for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
            const relative = subdirectory
                ? `${subdirectory}/${entry.name}`
                : entry.name;
            if (entry.isDirectory()) {
                walk(relative);
            } else if (entry.isFile()) {
                output.push(relative);
            }
        }
    };
    if (fs.existsSync(directory)) {
        walk('');
    }
    return output.sort();
}

function hash(buffer) {
    return createHash('sha256').update(buffer).digest('hex');
}

export function bodySnippetFile(targetDirectory) {
    return targetDirectory.replace(/[\\/]+$/, '') + '.body.html';
}

export function insertAfterBody(html, snippet) {
    const match = /<body\b[^>]*>/i.exec(html);
    if (!match) {
        return html;
    }
    const position = match.index + match[0].length;
    return `${html.slice(0, position)}\n${snippet.trim()}\n${html.slice(position)}`;
}

export function htmlTransform(snippet) {
    if (!snippet || !snippet.trim()) {
        return null;
    }
    return (relative, buffer) => relative.toLowerCase().endsWith('.html')
        ? Buffer.from(insertAfterBody(buffer.toString('utf8'), snippet))
        : buffer;
}

function sourceContent(sourceDirectory, relative, transform) {
    const buffer = fs.readFileSync(path.join(sourceDirectory, relative));
    return transform ? transform(relative, buffer) : buffer;
}

function isKept(relative, extraKeep) {
    return extraKeep.includes(relative)
        || (
            !relative.includes('/')
            && KEEP_PATTERNS.some((pattern) => pattern.test(relative))
        );
}

export function planRelease(
    sourceDirectory,
    targetDirectory,
    extraKeep = [],
    transform = null,
) {
    const source = listFiles(sourceDirectory);
    const destination = new Set(listFiles(targetDirectory));
    const plan = { add: [], update: [], same: [], remove: [], keep: [] };
    for (const relative of source) {
        if (!destination.has(relative)) {
            plan.add.push(relative);
        } else if (
            hash(sourceContent(sourceDirectory, relative, transform))
            !== hash(fs.readFileSync(path.join(targetDirectory, relative)))
        ) {
            plan.update.push(relative);
        } else {
            plan.same.push(relative);
        }
        destination.delete(relative);
    }
    for (const relative of destination) {
        (isKept(relative, extraKeep) ? plan.keep : plan.remove).push(relative);
    }
    return plan;
}

function printPlan(plan) {
    const rows = [
        ['+', plan.add],
        ['~', plan.update],
        ['-', plan.remove],
        ['=', plan.keep],
    ];
    for (const [mark, files] of rows) {
        for (const file of files) {
            console.log(`  ${mark} ${file}`);
        }
    }
    console.log(
        `  ${plan.add.length} add, ${plan.update.length} update, `
        + `${plan.remove.length} delete, ${plan.same.length} unchanged, `
        + `${plan.keep.length} kept`,
    );
}

function builtBase(indexHtml) {
    const match = /(?:src|href)="([^"]*?)assets\/index-[^"]+\.(?:js|css)"/
        .exec(indexHtml);
    return match ? match[1] || './' : null;
}

export function baseMatchesTarget(base) {
    return base === './' || base === '';
}

function checkBase() {
    const indexFile = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexFile)) {
        fail('no dist/index.html — run build first');
    }
    const base = builtBase(fs.readFileSync(indexFile, 'utf8'));
    if (!base) {
        console.warn('release: warning: could not find asset URLs in index.html');
        return;
    }
    if (!baseMatchesTarget(base)) {
        fail(`build base is "${base}", expected a relative "./" base`);
    }
    console.log('base ./ is folder-independent');
}

export function buildEnv(environment = process.env) {
    return { ...environment, NODE_ENV: 'production' };
}

const DEV_BUILD_MARKERS = [
    'Component is missing template or render function',
];

export function looksLikeDevBuild(javascript) {
    return DEV_BUILD_MARKERS.some((marker) => javascript.includes(marker));
}

function checkProductionBuild(dryRun) {
    const assetsDirectory = path.join(distDir, 'assets');
    const development = listFiles(assetsDirectory).filter(
        (relative) =>
            relative.endsWith('.js')
            && looksLikeDevBuild(
                fs.readFileSync(path.join(assetsDirectory, relative), 'utf8'),
            ),
    );
    if (development.length === 0) {
        return;
    }
    const message =
        `${development.join(', ')} contains Vue's development build`;
    if (dryRun) {
        console.warn(`release: warning: ${message}; a real run rebuilds it`);
    } else {
        fail(`${message}; rebuild without --skip-build`);
    }
}

function runBuild() {
    console.log('> npm run build');
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const result = spawnSync(npm, ['run', 'build'], {
        cwd: repoRoot,
        env: buildEnv(),
        stdio: 'inherit',
        shell: process.platform === 'win32',
    });
    if (result.status !== 0) {
        fail(`build failed (exit ${result.status})`);
    }
}

export function applyPlan(plan, sourceDirectory, targetDirectory, transform = null) {
    fs.mkdirSync(targetDirectory, { recursive: true });
    for (const relative of plan.remove) {
        fs.rmSync(path.join(targetDirectory, relative), { force: true });
    }
    for (const relative of [...plan.add, ...plan.update]) {
        const target = path.join(targetDirectory, relative);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(
            target,
            sourceContent(sourceDirectory, relative, transform),
        );
    }
    const prune = (directory) => {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            if (!entry.isDirectory()) {
                continue;
            }
            const child = path.join(directory, entry.name);
            prune(child);
            if (fs.readdirSync(child).length === 0) {
                fs.rmdirSync(child);
            }
        }
    };
    prune(targetDirectory);
}

function help() {
    console.log([
        'Usage: node scripts/release/release.mjs [options]',
        '  --target <dir>  target folder (default: ../kypaku.github.io/pages/sa2027)',
        '  --dry-run       compare existing dist without building or writing',
        '  --skip-build    publish existing dist',
        '  --keep <name>   preserve an additional relative file',
    ].join('\n'));
}

function main() {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
        help();
        return;
    }
    if (!fs.existsSync(path.dirname(options.target))) {
        fail(`parent of target does not exist: ${path.dirname(options.target)}`);
    }
    console.log(`target: ${options.target}${options.dryRun ? '  [dry run]' : ''}`);
    if (options.dryRun) {
        if (!fs.existsSync(distDir)) {
            fail('no dist/ to compare — run npm run build first');
        }
        console.log('dry run: build skipped, comparing the existing dist/');
    } else if (!options.skipBuild) {
        runBuild();
    }
    checkBase();
    checkProductionBuild(options.dryRun);

    const snippetFile = bodySnippetFile(options.target);
    const snippet = fs.existsSync(snippetFile)
        ? fs.readFileSync(snippetFile, 'utf8')
        : '';
    if (snippet.trim()) {
        console.log(`site markup: inserting ${snippetFile} after <body>`);
    } else {
        console.log(`notice: no non-empty site counter file at ${snippetFile}`);
    }
    const plan = planRelease(
        distDir,
        options.target,
        options.keep,
        htmlTransform(snippet),
    );
    printPlan(plan);
    if (options.dryRun) {
        return;
    }
    applyPlan(
        plan,
        distDir,
        options.target,
        htmlTransform(snippet),
    );
    console.log('published. Commit and push the site repository separately.');
}

if (
    process.argv[1]
    && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
    main();
}
