import { renderLibraryPage, pageFromHtml } from '../../library/render.mjs';

export function libraryPages() {
    return {
        name: 'sa2027-library-pages',
        transformIndexHtml(html) {
            const page = pageFromHtml(html);
            return page ? renderLibraryPage(html, page) : html;
        },
    };
}
