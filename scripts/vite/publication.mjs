import { readFileSync } from 'node:fs';

const packageJson = JSON.parse(
    readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
);
const packages = [
    'three',
    'vue',
    'mediabunny',
    '@vue/runtime-dom',
    '@vue/runtime-core',
    '@vue/reactivity',
    '@vue/shared',
];

export function publicationMetadata() {
    return {
        name: 'sa2027-publication-metadata',
        transformIndexHtml: (html) =>
            html.replaceAll('__APP_VERSION__', packageJson.version),
        generateBundle() {
            const licenses = packages.map((name) => {
                const text = readFileSync(
                    new URL(
                        `../../node_modules/${name}/LICENSE`,
                        import.meta.url,
                    ),
                    'utf8',
                );
                return `===== ${name} =====\n\n${text.trim()}\n`;
            });
            this.emitFile({
                type: 'asset',
                fileName: 'THIRD-PARTY-LICENSES.txt',
                source: licenses.join('\n'),
            });
            this.emitFile({
                type: 'asset',
                fileName: 'CITATION.cff',
                source: readFileSync(
                    new URL('../../CITATION.cff', import.meta.url),
                ),
            });
        },
    };
}
