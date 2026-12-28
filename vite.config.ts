import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { publicationMetadata } from './scripts/vite/publication.mjs';

export default defineConfig({
    base: './',
    plugins: [publicationMetadata(), vue()],
});
