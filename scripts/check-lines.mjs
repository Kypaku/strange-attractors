import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import process from 'node:process';

const MAX_LINES = 500;
const PROJECT_DIRECTORY = process.cwd();
const EXCLUDED_DIRECTORIES = new Set([
    '.git',
    '.vscode',
    'dist',
    'node_modules',
]);
// package-lock.json генерируется npm и не проверяется по числу строк.
const EXCLUDED_FILES = new Set(['package-lock.json']);
const TEXT_EXTENSIONS = new Set([
    '.cff',
    '.css',
    '.html',
    '.json',
    '.md',
    '.mjs',
    '.ps1',
    '.svg',
    '.ts',
    '.txt',
    '.vue',
    '.xml',
    '.yaml',
    '.yml',
]);

async function checkedFiles(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()
            && !EXCLUDED_DIRECTORIES.has(entry.name)
        ) {
            files.push(...await checkedFiles(path));
        } else if (
            entry.isFile()
            && !EXCLUDED_FILES.has(entry.name)
            && (
                TEXT_EXTENSIONS.has(extname(entry.name))
                || extname(entry.name) === ''
            )
        ) {
            files.push(path);
        }
    }
    return files;
}

function lineCount(source) {
    if (source.length === 0) {
        return 0;
    }
    const endings = source.match(/\r\n|\r|\n/g)?.length ?? 0;
    return endings + (/[^\r\n]$/.test(source) ? 1 : 0);
}

const oversized = [];
for (const path of await checkedFiles(PROJECT_DIRECTORY)) {
    const lines = lineCount(await readFile(path, 'utf8'));
    if (lines > MAX_LINES) {
        oversized.push({ lines, path });
    }
}

if (oversized.length > 0) {
    for (const file of oversized) {
        process.stderr.write(
            `${file.path}: file has ${file.lines} lines, maximum is ${MAX_LINES}\n`,
        );
    }
    process.exitCode = 1;
}
