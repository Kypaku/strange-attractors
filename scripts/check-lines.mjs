import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';

const MAX_LINES = 500;
const SOURCE_DIRECTORY = join(process.cwd(), 'src');

async function checkedFiles(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) {
            files.push(...await checkedFiles(path));
        } else if (entry.isFile() && /\.(css|vue)$/.test(entry.name)) {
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
for (const path of await checkedFiles(SOURCE_DIRECTORY)) {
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
