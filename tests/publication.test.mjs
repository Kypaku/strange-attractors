// Согласованность версии, адресов, метаданных и необходимых публикационных файлов.

import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';

const read = (relative) =>
    readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const packageJson = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
const html = read('index.html');
const citation = read('CITATION.cff');
const changelog = read('docs/CHANGELOG.md');
const sitemap = read('public/sitemap.xml');
const address = 'https://kypaku.github.io/pages/sa2027/';
const sitemapAddresses = [
    address,
    `${address}library/`,
    `${address}library/papers/`,
    `${address}library/apps/`,
];

function meta(key) {
    const expression = new RegExp(
        `<meta\\s+(?:property|name)="${key}"\\s+content="([^"]*)"`,
    );
    const match = html.match(expression);
    assert.ok(match, `missing metadata ${key}`);
    return match[1];
}

function jsonLd() {
    const match = html.match(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    );
    assert.ok(match, 'missing JSON-LD');
    return JSON.parse(match[1]);
}

describe('publication metadata', () => {
    it('agrees on version and release date', () => {
        const citationVersion = citation.match(/^version: (.+)$/m)?.[1];
        const citationDate = citation.match(
            /^date-released: "([^"]+)"$/m,
        )?.[1];
        const newestRelease = changelog.match(
            /^## ([^ —]+) — (\d{4}-\d{2}-\d{2})$/m,
        );
        assert.ok(newestRelease, 'missing changelog release section');
        assert.equal(lock.version, packageJson.version);
        assert.equal(lock.packages[''].version, packageJson.version);
        assert.equal(citationVersion, packageJson.version);
        assert.equal(newestRelease[1], packageJson.version);
        assert.equal(newestRelease[2], citationDate);
        assert.equal(jsonLd().softwareVersion, '__APP_VERSION__');
    });

    it('agrees on all canonical page addresses', () => {
        assert.ok(html.includes(`<link rel="canonical" href="${address}">`));
        assert.equal(meta('og:url'), address);
        assert.equal(jsonLd().url, address);
        assert.deepEqual(
            [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map(
                (match) => match[1],
            ),
            sitemapAddresses,
        );
    });

    it('has complete cards and real image dimensions', () => {
        assert.equal(
            html.match(/<title>([^<]*)<\/title>/)[1],
            'Strange Attractors – 3D Chaos Simulator in the Browser',
        );
        assert.equal(meta('og:image'), `${address}screen1.jpg`);
        assert.equal(meta('twitter:image'), meta('og:image'));
        assert.equal(meta('og:image:width'), '1280');
        assert.equal(meta('og:image:height'), '640');
        const jpg = readFileSync(
            new URL('../public/screen1.jpg', import.meta.url),
        );
        let dimensions = null;
        for (let offset = 2; offset + 9 < jpg.length;) {
            if (jpg[offset] !== 0xff) {
                offset++;
                continue;
            }
            const marker = jpg[offset + 1];
            if (marker >= 0xc0 && marker <= 0xc3) {
                dimensions = [
                    jpg.readUInt16BE(offset + 7),
                    jpg.readUInt16BE(offset + 5),
                ];
                break;
            }
            offset += 2 + jpg.readUInt16BE(offset + 2);
        }
        assert.deepEqual(dimensions, [1280, 640]);
        assert.ok(jpg.length < 300 * 1024);
    });

    it('bundles the exact video muxer version and its licence', () => {
        assert.equal(packageJson.dependencies.mediabunny, '1.66.8');
        assert.equal(
            lock.packages['node_modules/mediabunny'].version,
            '1.66.8',
        );
        const publication = read('scripts/vite/publication.mjs');
        assert.match(publication, /'mediabunny'/);
        assert.ok(
            read('node_modules/mediabunny/LICENSE').includes(
                'Mozilla Public License Version 2.0',
            ),
        );
    });

    it('has a generated compact icon and UTF-8 BOM PowerShell wrapper', () => {
        const icon = readFileSync(
            new URL('../public/favicon.svg', import.meta.url),
            'utf8',
        );
        assert.match(icon, /viewBox="0 0 32 32"/);
        assert.ok(Buffer.byteLength(icon) < 6 * 1024);
        assert.ok(existsSync(
            new URL('../scripts/assets/generate-favicon.mjs', import.meta.url),
        ));
        const wrapper = readFileSync(
            new URL('../scripts/release/release.ps1', import.meta.url),
        );
        assert.deepEqual([...wrapper.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
        assert.ok(statSync(new URL('../README.md', import.meta.url)).size > 0);
    });
});
