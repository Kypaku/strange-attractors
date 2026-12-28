import { readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import process from 'node:process';

const MAX_FILES = 10;
const PROJECT_DIRECTORY = process.cwd();
const EXCLUDED_DIRECTORIES = new Set([
    '.git',
    '.vscode',
    'dist',
    'node_modules',
]);
const ROOT_EXCEPTIONS = new Set([
    // GitHub требует эти файлы именно в корне репозитория.
    'README.md',
    'LICENSE',
    'CITATION.cff',
]);

async function checkDirectory(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const relativePath = relative(PROJECT_DIRECTORY, directory) || '.';
    const fileCount = entries.filter(entry =>
        entry.isFile()
        && !EXCLUDED_DIRECTORIES.has(entry.name)
        && !(relativePath === '.' && ROOT_EXCEPTIONS.has(entry.name)),
    ).length;
    const oversized = fileCount > MAX_FILES;
    if (oversized) {
        process.stderr.write(
            `${relativePath}: folder has ${fileCount} files, maximum is ${MAX_FILES}\n`,
        );
        process.exitCode = 1;
    }
    for (const entry of entries) {
        if (
            entry.isDirectory()
            && !EXCLUDED_DIRECTORIES.has(
                relative(PROJECT_DIRECTORY, join(directory, entry.name)),
            )
            && !EXCLUDED_DIRECTORIES.has(entry.name)
        ) {
            await checkDirectory(join(directory, entry.name));
        }
    }
}

await checkDirectory(PROJECT_DIRECTORY);
