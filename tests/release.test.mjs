// Проверки безопасной синхронизации production-сборки с временной папкой сайта.

import assert from 'node:assert/strict';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
    applyPlan,
    baseMatchesTarget,
    bodySnippetFile,
    buildEnv,
    htmlTransform,
    insertAfterBody,
    looksLikeDevBuild,
    parseArgs,
    planRelease,
} from '../scripts/release/release.mjs';

const root = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
);
const qa = path.join(root, '.vscode', 'qa');
mkdirSync(qa, { recursive: true });
const temporary = [];

after(() => {
    for (const directory of temporary.splice(0)) {
        rmSync(directory, { recursive: true, force: true });
    }
});

function fixture() {
    const directory = mkdtempSync(path.join(qa, 'release-test-'));
    temporary.push(directory);
    return {
        source: path.join(directory, 'dist'),
        target: path.join(directory, 'site', 'pages', 'sa2027'),
    };
}

function write(file, content) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
}

describe('release environment', () => {
    it('forces production and preserves the input object', () => {
        const input = { NODE_ENV: 'development', PATH: 'x' };
        assert.deepEqual(buildEnv(input), {
            NODE_ENV: 'production',
            PATH: 'x',
        });
        assert.equal(input.NODE_ENV, 'development');
    });

    it('detects Vue development markers without flagging production text', () => {
        assert.equal(
            looksLikeDevBuild(
                'Component is missing template or render function',
            ),
            true,
        );
        assert.equal(looksLikeDevBuild('production runtime'), false);
    });

    it('resolves targets and accepts only a relative base', () => {
        const target = path.join(qa, 'site', 'pages', 'sa2027');
        assert.equal(parseArgs(['--target', target]).target, target);
        assert.equal(baseMatchesTarget('./'), true);
        assert.equal(baseMatchesTarget('/pages/sa2027/'), false);
    });
});

describe('release synchronization', () => {
    it('keeps foreign files and neighbours while pruning stale build files', () => {
        const { source, target } = fixture();
        write(path.join(source, 'index.html'), 'new');
        write(path.join(source, 'assets', 'app.js'), 'js');
        write(path.join(source, 'sitemap.xml'), 'same');
        write(path.join(target, 'index.html'), 'old');
        write(path.join(target, 'assets', 'old.js'), 'old');
        write(path.join(target, 'sitemap.xml'), 'same');
        write(path.join(target, 'stale', 'old.txt'), 'stale');
        write(path.join(target, 'google123.html'), 'verification');
        const neighbour = path.join(path.dirname(target), 'neighbour.txt');
        write(neighbour, 'neighbour');

        const plan = planRelease(source, target);
        assert.deepEqual(plan, {
            add: ['assets/app.js'],
            update: ['index.html'],
            same: ['sitemap.xml'],
            remove: ['assets/old.js', 'stale/old.txt'],
            keep: ['google123.html'],
        });
        applyPlan(plan, source, target);
        assert.equal(readFileSync(path.join(target, 'index.html'), 'utf8'), 'new');
        assert.deepEqual(readdirSync(path.join(target, 'assets')), ['app.js']);
        assert.equal(existsSync(path.join(target, 'stale')), false);
        assert.equal(
            readFileSync(path.join(target, 'google123.html'), 'utf8'),
            'verification',
        );
        assert.equal(readFileSync(neighbour, 'utf8'), 'neighbour');
    });

    it('inserts site-only markup into HTML files only', () => {
        const { source, target } = fixture();
        assert.equal(
            bodySnippetFile(`${target}${path.sep}`),
            `${target}.body.html`,
        );
        write(
            path.join(source, 'index.html'),
            '<html><body class="app">page</body></html>',
        );
        write(path.join(source, 'assets', 'app.js'), '<body>');
        const transform = htmlTransform('<!-- counter -->');
        const plan = planRelease(source, target, [], transform);
        applyPlan(plan, source, target, transform);
        assert.equal(
            readFileSync(path.join(target, 'index.html'), 'utf8'),
            '<html><body class="app">\n<!-- counter -->\npage</body></html>',
        );
        assert.equal(
            readFileSync(path.join(target, 'assets', 'app.js'), 'utf8'),
            '<body>',
        );
        assert.equal(insertAfterBody('<p>none</p>', 'x'), '<p>none</p>');
    });
});
