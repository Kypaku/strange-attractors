// Проверки преобразования CITATION.cff в безопасные метаданные Zenodo.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { describe, it } from 'node:test';
import {
    clearDraft,
    conceptId,
    isDraft,
    parseCitation,
    sourceArchive,
    zenodoMetadata,
} from '../scripts/release/zenodo.mjs';

describe('Zenodo metadata', () => {
    const packageJson = JSON.parse(readFileSync(
        new URL('../package.json', import.meta.url),
        'utf8',
    ));
    const sample = `cff-version: 1.2.0
title: "Example"
abstract: >-
  First line
  second line.
authors:
  - given-names: Ann
    family-names: Lee
version: 1.2.3
date-released: "2026-01-02"
license: MIT
repository-code: "https://github.com/x/y"
keywords:
  - one
  - two words
`;

    it('reads plain CFF fields and maps them to a deposit', () => {
        const citation = parseCitation(sample);
        assert.equal(citation.abstract, 'First line second line.');
        assert.deepEqual(citation.authors, [
            { 'given-names': 'Ann', 'family-names': 'Lee' },
        ]);
        assert.deepEqual(citation.keywords, ['one', 'two words']);
        assert.equal(conceptId(citation), null);
        assert.deepEqual(
            zenodoMetadata(citation, '1.2.3', '2026-01-02'),
            {
                upload_type: 'software',
                title: 'Example',
                creators: [{ name: 'Lee, Ann' }],
                description:
                    '<p>First line second line.</p>'
                    + '<p>Source code: '
                    + '<a href="https://github.com/x/y">'
                    + 'https://github.com/x/y</a></p>',
                version: '1.2.3',
                publication_date: '2026-01-02',
                access_right: 'open',
                license: 'mit',
                keywords: ['one', 'two words'],
                related_identifiers: [{
                    identifier: 'https://github.com/x/y/tree/v1.2.3',
                    relation: 'isSupplementTo',
                    resource_type: 'software',
                    scheme: 'url',
                }],
            },
        );
    });

    it('reads this repository with its concept DOI', () => {
        const citation = parseCitation(
            readFileSync(new URL('../CITATION.cff', import.meta.url), 'utf8'),
        );
        assert.match(citation.title, /SA2027/);
        assert.equal(citation.version, packageJson.version);
        assert.equal(citation.doi, '10.5281/zenodo.25760925');
        assert.equal(conceptId(citation), '25760925');
    });
});

describe('Zenodo drafts', () => {
    const files = [{ id: 'a' }, { id: 'b' }];

    it('clears only an unpublished draft', async () => {
        const calls = [];
        await clearDraft(
            async (...args) => calls.push(args),
            { id: 7, state: 'unsubmitted', submitted: false, files },
        );
        assert.deepEqual(calls, [
            ['DELETE', '/deposit/depositions/7/files/a'],
            ['DELETE', '/deposit/depositions/7/files/b'],
        ]);
        assert.equal(isDraft({ id: 8, state: 'done', submitted: true }), false);
        await assert.rejects(
            clearDraft(async (...args) => calls.push(args), {
                id: 8,
                state: 'done',
                submitted: true,
                files,
            }),
            /published record/,
        );
        assert.equal(calls.length, 2);
    });
});

describe('Zenodo release prerequisites', () => {
    const missingVersion = '999.999.999-missing-tag';

    it('previews metadata but reports a missing tag in dry-run mode', () => {
        const result = spawnSync(
            process.execPath,
            [
                'scripts/release/zenodo.mjs',
                '--dry-run',
                '--version',
                missingVersion,
            ],
            { cwd: process.cwd(), encoding: 'utf8' },
        );
        assert.equal(result.status, 0, result.stderr);
        assert.match(result.stdout, /"version": "999\.999\.999-missing-tag"/);
        assert.match(
            result.stdout,
            /tag v999\.999\.999-missing-tag is still missing/,
        );
    });

    it('requires the tag before creating a source archive', () => {
        assert.throws(
            () => sourceArchive(missingVersion),
            /Command failed/,
        );
    });
});
