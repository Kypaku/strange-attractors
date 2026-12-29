import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { URL } from 'node:url';
import { APPLICATION_GROUPS } from '../library/content/apps.mjs';
import { LINKS } from '../library/content/links.mjs';
import { PAPER_SECTIONS } from '../library/content/papers.mjs';
import { renderLibraryPage } from '../library/render.mjs';

const root = new URL('..', import.meta.url);
const noteFiles = ['.vscode/ref/papers.md', '.vscode/ref/similar-apps.md'];
const notes = (await Promise.all(noteFiles.map(file =>
    readFile(new URL(file, root), 'utf8'),
))).join('\n');
const languages = ['en', 'ru'];

function assertBilingual(value, context) {
    assert.deepEqual(Object.keys(value).sort(), languages, context);
    for (const language of languages) {
        assert.ok(value[language].trim(), `${context}.${language}`);
    }
}

function render(page, relative) {
    return renderLibraryPage(
        `<!doctype html><html data-library-page="${page}">`
        + '<head><title>__PAGE_TITLE__</title>'
        + '<meta name="description" content="__PAGE_DESCRIPTION__">'
        + '<link rel="canonical" href="__CANONICAL__"></head>'
        + '<body><!--__LIBRARY_BODY__--></body></html>',
        relative,
    );
}

test('library records are complete, bilingual, and deduplicated', () => {
    const papers = PAPER_SECTIONS.flatMap(section => section.entries);
    assert.ok(papers.length > 25);
    for (const entry of papers) {
        for (const field of ['id', 'title', 'publication', 'link']) {
            assert.ok(entry[field].trim(), `paper ${entry.id}: ${field}`);
        }
        if (typeof entry.authors === 'string') {
            assert.ok(entry.authors.trim(), `paper ${entry.id}: authors`);
        } else {
            assertBilingual(entry.authors, `paper ${entry.id}: authors`);
        }
        assertBilingual(entry.about, `paper ${entry.id}: about`);
        if (entry.link !== 'notEstablished') assert.ok(LINKS[entry.link]);
    }
    const apps = APPLICATION_GROUPS.flatMap(group => group.entries);
    assert.ok(apps.length > 15);
    for (const entry of apps) {
        for (const field of ['name', 'website', 'code', 'equation']) {
            assert.ok(entry[field].trim(), `application ${entry.name}: ${field}`);
        }
        assert.ok(LINKS[entry.website], `application ${entry.name}: website`);
        if (entry.code !== 'none') assert.ok(LINKS[entry.code]);
        assertBilingual(entry.features, `application ${entry.name}: features`);
        if (entry.technology) {
            assertBilingual(entry.technology, `application ${entry.name}: technology`);
        }
    }
    const sourceLinks = Object.values(LINKS);
    assert.equal(new Set(sourceLinks).size, sourceLinks.length);
});

test('every page URL is present exactly in the checked notes', () => {
    for (const url of Object.values(LINKS)) {
        assert.ok(notes.includes(url), `URL missing from notes: ${url}`);
    }
    const rendered = ['library', 'papers', 'apps']
        .map(page => render(page, page)).join('\n');
    const pageUrls = [...rendered.matchAll(
        /<a href="(https?:\/\/[^"]+)" target="_blank"/g,
    )].map(match => match[1].replaceAll('&amp;', '&'));
    for (const url of pageUrls) {
        assert.ok(Object.values(LINKS).includes(url), `unknown page URL: ${url}`);
    }
});

test('all pages render English and Russian metadata-safe HTML', async () => {
    const expected = {
        library: 'https://kypaku.github.io/pages/sa2027/library/',
        papers: 'https://kypaku.github.io/pages/sa2027/library/papers/',
        apps: 'https://kypaku.github.io/pages/sa2027/library/apps/',
    };
    for (const page of Object.keys(expected)) {
        const template = await readFile(
            new URL(`library/${page === 'library' ? '' : `${page}/`}index.html`, root),
            'utf8',
        );
        const html = renderLibraryPage(template, page);
        assert.match(html, /data-language="en">[^<]/);
        assert.match(html, /data-language="ru"/);
        assert.ok(html.includes(`href="${expected[page]}"`));
        assert.ok(html.includes(`content="${expected[page]}"`));
        assert.ok(!html.includes('__PAGE_'));
        assert.ok(!html.includes('__LIBRARY_'));
    }
    const sitemap = await readFile(new URL('public/sitemap.xml', root), 'utf8');
    for (const canonical of Object.values(expected)) {
        assert.ok(sitemap.includes(`<loc>${canonical}</loc>`));
    }
});
