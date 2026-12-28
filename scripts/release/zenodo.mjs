#!/usr/bin/env node
// Создаёт черновик версии в Zenodo; публикация возможна только с --publish.

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../..',
);

export function parseCitation(text) {
    const lines = text.split(/\r?\n/);
    const output = {};
    const unquote = (value) =>
        value.trim().replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
    for (let index = 0; index < lines.length; index++) {
        const match = /^([A-Za-z-]+):\s*(.*)$/.exec(lines[index]);
        if (!match) {
            continue;
        }
        const [, key, rest] = match;
        if (rest === '>-' || rest === '>' || rest === '|') {
            const block = [];
            while (index + 1 < lines.length && /^\s+\S/.test(lines[index + 1])) {
                block.push(lines[++index].trim());
            }
            output[key] = block.join(' ');
        } else if (rest === '') {
            const items = [];
            while (
                index + 1 < lines.length
                && /^\s+(-\s|\S)/.test(lines[index + 1])
            ) {
                const line = lines[++index];
                const item = /^\s+-\s+(.*)$/.exec(line);
                const field = /^\s+(?:-\s+)?([A-Za-z-]+):\s*(.*)$/.exec(line);
                if (field) {
                    if (item) {
                        items.push({});
                    }
                    items[items.length - 1][field[1]] = unquote(field[2]);
                } else if (item) {
                    items.push(unquote(item[1]));
                }
            }
            output[key] = items;
        } else {
            output[key] = unquote(rest);
        }
    }
    return output;
}

export function conceptId(citation) {
    const match = /^10\.5281\/zenodo\.(\d+)$/.exec(citation.doi || '');
    return match ? match[1] : null;
}

const escapeHtml = (value) =>
    value.replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');

export function zenodoMetadata(citation, version, date) {
    const repository = citation['repository-code'];
    const description = [
        `<p>${escapeHtml(citation.abstract || citation.title)}</p>`,
        citation.url
            ? `<p>Live version: <a href="${citation.url}">${citation.url}</a></p>`
            : '',
        `<p>Source code: <a href="${repository}">${repository}</a></p>`,
    ].join('');
    return {
        upload_type: 'software',
        title: citation.title,
        creators: (citation.authors || []).map((author) => ({
            name: `${author['family-names']}, ${author['given-names']}`,
        })),
        description,
        version,
        publication_date: date,
        access_right: 'open',
        license: String(citation.license || '').toLowerCase(),
        keywords: citation.keywords || [],
        related_identifiers: [{
            identifier: `${repository}/tree/v${version}`,
            relation: 'isSupplementTo',
            resource_type: 'software',
            scheme: 'url',
        }],
    };
}

function parseArgs(argv) {
    const options = {
        version: null,
        publish: false,
        dryRun: false,
        sandbox: false,
        help: false,
    };
    for (let index = 0; index < argv.length; index++) {
        const argument = argv[index];
        if (argument === '--publish') {
            options.publish = true;
        } else if (argument === '--dry-run') {
            options.dryRun = true;
        } else if (argument === '--sandbox') {
            options.sandbox = true;
        } else if (argument === '--version') {
            options.version = argv[++index];
        } else if (argument.startsWith('--version=')) {
            options.version = argument.slice(10);
        } else if (argument === '--help' || argument === '-h') {
            options.help = true;
        } else {
            throw new Error(`unknown argument: ${argument}`);
        }
    }
    return options;
}

export function readToken() {
    if (process.env.ZENODO_TOKEN) {
        return process.env.ZENODO_TOKEN.trim();
    }
    const files = [
        path.join(os.homedir(), '.sa2027', 'zenodo-token'),
        path.join(os.homedir(), '.ca2026', 'zenodo-token'),
    ];
    for (const file of files) {
        if (fs.existsSync(file)) {
            return fs.readFileSync(file, 'utf8').trim();
        }
    }
    throw new Error(
        `no token: set ZENODO_TOKEN or put it into ${files[0]}`,
    );
}

async function send(method, url, init, tries = 5) {
    for (let attempt = 1; ; attempt++) {
        try {
            const response = await fetch(url, init);
            return { response, text: await response.text() };
        } catch (error) {
            const code = error.cause?.code || error.message;
            const safe = method !== 'POST'
                || /CONNECT_TIMEOUT|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|EAI_AGAIN/
                    .test(code);
            if (attempt >= tries || !safe) {
                throw new Error(`${method} ${url}: ${code}`, { cause: error });
            }
            console.log(`  ${method} failed (${code}), retry ${attempt}`);
            await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
        }
    }
}

export function client(base, token) {
    return async function api(method, url, body, raw = false) {
        const full = url.startsWith('http') ? url : base + url;
        console.log(`  ${method} ${full.replace(base, '')}`);
        const { response, text } = await send(method, full, {
            method,
            headers: {
                Authorization: `Bearer ${token}`,
                'User-Agent': 'sa2027-release-script',
                Accept: 'application/json',
                ...(raw
                    ? { 'Content-Type': 'application/octet-stream' }
                    : body ? { 'Content-Type': 'application/json' } : {}),
            },
            body: raw ? body : body ? JSON.stringify(body) : undefined,
        });
        if (!response.ok) {
            throw new Error(
                `${method} ${full.replace(base, '')}: ${response.status} `
                + text.slice(0, 500),
            );
        }
        return text ? JSON.parse(text) : null;
    };
}

export const isDraft = (deposit) =>
    !deposit.submitted && deposit.state !== 'done';

export async function clearDraft(api, draft) {
    if (!isDraft(draft)) {
        throw new Error(
            `${draft.id} is a published record, not a draft: nothing was changed`,
        );
    }
    for (const file of draft.files || []) {
        await api(
            'DELETE',
            `/deposit/depositions/${draft.id}/files/${file.id}`,
        );
    }
}

function hasTag(version) {
    const result = spawnSync(
        'git',
        ['rev-parse', '--verify', `v${version}^{tag}`],
        { cwd: root, stdio: 'ignore' },
    );
    if (result.error) {
        throw result.error;
    }
    return result.status === 0;
}

export function sourceArchive(version) {
    const tag = `v${version}`;
    execFileSync('git', ['rev-parse', '--verify', `${tag}^{tag}`], {
        cwd: root,
        stdio: 'ignore',
    });
    const name = `strange-attractors-${tag}.zip`;
    const data = execFileSync('git', [
        'archive',
        '--format=zip',
        `--prefix=strange-attractors-${version}/`,
        tag,
    ], {
        cwd: root,
        maxBuffer: 512 * 1024 * 1024,
    });
    return { name, data };
}

function tagDate(version) {
    return execFileSync(
        'git',
        ['log', '-1', '--format=%cs', `v${version}`],
        { cwd: root, encoding: 'utf8' },
    ).trim();
}

async function main() {
    const options = parseArgs(process.argv.slice(2));
    if (options.help) {
        console.log(
            'Usage: node scripts/release/zenodo.mjs '
            + '[--dry-run] [--publish] [--sandbox] [--version 0.1.0]',
        );
        return;
    }
    const citation = parseCitation(
        fs.readFileSync(path.join(root, 'CITATION.cff'), 'utf8'),
    );
    const version = options.version || citation.version;
    const tagged = hasTag(version);
    const date = version === citation.version && citation['date-released']
        ? citation['date-released']
        : tagged
            ? tagDate(version)
            : options.dryRun && citation['date-released']
                ? citation['date-released']
                : tagDate(version);
    const metadata = zenodoMetadata(citation, version, date);
    const concept = conceptId(citation);
    if (options.dryRun) {
        console.log(
            `version ${version}, strange-attractors-v${version}.zip, `
            + `concept ${concept || 'new'}`,
        );
        console.log(JSON.stringify(metadata, null, 2));
        if (!tagged) {
            console.log(
                `tag v${version} is still missing; the source archive was not created`,
            );
        }
        return;
    }
    const archive = sourceArchive(version);
    console.log(
        `version ${version}, ${archive.name} `
        + `(${archive.data.length} bytes), concept ${concept || 'new'}`,
    );
    const base = options.sandbox
        ? 'https://sandbox.zenodo.org/api'
        : 'https://zenodo.org/api';
    const api = client(base, readToken());

    let draft;
    if (concept) {
        const latest = await api('GET', `/records/${concept}/versions/latest`);
        if (latest.metadata?.version === version) {
            throw new Error(`version ${version} is already published`);
        }
        const open = await api('GET', '/deposit/depositions?status=draft') || [];
        const pending = open.find((deposit) =>
            isDraft(deposit)
            && String(deposit.conceptrecid) === String(concept),
        );
        draft = pending
            ? await api('GET', `/deposit/depositions/${pending.id}`)
            : await api('POST', `/deposit/depositions/${latest.id}/actions/newversion`);
        if (!draft.links?.bucket) {
            draft = await api('GET', draft.links.latest_draft);
        }
        await clearDraft(api, draft);
    } else {
        const open = await api('GET', '/deposit/depositions?status=draft') || [];
        const found = open.find((deposit) =>
            isDraft(deposit) && deposit.metadata?.title === metadata.title,
        );
        draft = found
            ? await api('GET', `/deposit/depositions/${found.id}`)
            : await api('POST', '/deposit/depositions', {});
        await clearDraft(api, draft);
    }
    if (!draft.links?.bucket) {
        throw new Error(`draft ${draft.id} has no file bucket link`);
    }
    await api(
        'PUT',
        `${draft.links.bucket}/${encodeURIComponent(archive.name)}`,
        archive.data,
        true,
    );
    draft = await api(
        'PUT',
        `/deposit/depositions/${draft.id}`,
        { metadata },
    );
    console.log(`draft ${draft.id}: ${draft.links.html}`);
    if (!options.publish) {
        console.log('not published (add --publish)');
        return;
    }
    const done = await api(
        'POST',
        `/deposit/depositions/${draft.id}/actions/publish`,
    );
    console.log(`published: ${done.links.record_html || done.links.html}`);
    console.log(`DOI ${done.doi}, concept DOI ${done.conceptdoi}`);
}

if (
    process.argv[1]
    && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
    main().catch((error) => {
        console.error(error.message);
        process.exitCode = 1;
    });
}
