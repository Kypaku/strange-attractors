import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { publicationMetadata } from './scripts/vite/publication.mjs';
import { libraryPages } from './scripts/vite/library.mjs';

export default defineConfig({
    base: './',
    plugins: [libraryPages(), publicationMetadata(), vue()],
    build: {
        rollupOptions: {
            input: {
                app: 'index.html',
                library: 'library/index.html',
                papers: 'library/papers/index.html',
                apps: 'library/apps/index.html',
            },
        },
    },
});
