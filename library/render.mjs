import { APPLICATION_GROUPS, APPLICATION_INTRO } from './content/apps.mjs';
import { LINKS } from './content/links.mjs';
import { PAPER_SECTIONS } from './content/papers.mjs';

const SITE = 'https://kypaku.github.io/pages/sa2027';
const PAGES = {
    library: {
        title: 'SA2027 Library',
        description: 'Scientific papers and related applications for studying and visualizing strange attractors.',
        canonical: `${SITE}/library/`,
    },
    papers: {
        title: 'Scientific Papers — SA2027 Library',
        description: 'A bilingual reading list on strange attractors, hyperchaos, numerical calculation, visualization, and chaos measurement.',
        canonical: `${SITE}/library/papers/`,
    },
    apps: {
        title: 'Other Applications — SA2027 Library',
        description: 'Related browser tools, desktop programs, and libraries for strange attractors and dynamical systems.',
        canonical: `${SITE}/library/apps/`,
    },
};

const OPEN_IN_APP = {
    lorenz: '../../index.html#v=1&a=lorenz',
    rossler76: '../../index.html#v=1&a=rossler',
    thomas: '../../index.html#v=1&a=thomas',
    rossler79: '../../index.html#v=1&a=custom&dims=4&start=-10%2C-6%2C0%2C10'
        + '&eq=dw_w%3A0.05%3Bdw_z%3A-0.5%3Bdx_y%3A-1%3Bdx_z%3A-1'
        + '%3Bdy_w%3A1%3Bdy_x%3A1%3Bdy_y%3A0.25%3Bdz_one%3A3%3Bdz_xz%3A1'
        + '&tail=15000&axes=xyw&speed=10',
    yao: '../../index.html#v=1&a=lorenz&dt=0.02',
};

const EQUATION_LABELS = {
    yes: { en: 'Yes', ru: 'Да' },
    no: { en: 'No', ru: 'Нет' },
    notStated: { en: 'Not stated', ru: 'Не указано' },
};

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function bilingual(value, tag = 'span') {
    return `<${tag} data-language="en">${escapeHtml(value.en)}</${tag}>`
        + `<${tag} data-language="ru" hidden>${escapeHtml(value.ru)}</${tag}>`;
}

function external(href, text) {
    return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${text.startsWith('<')
        ? text
        : escapeHtml(text)}</a>`;
}

function relativePaths(page) {
    if (page === 'library') {
        return {
            app: '../index.html',
            library: './index.html',
            papers: './papers/index.html',
            apps: './apps/index.html',
        };
    }
    return {
        app: '../../index.html',
        library: '../index.html',
        papers: page === 'papers' ? './index.html' : '../papers/index.html',
        apps: page === 'apps' ? './index.html' : '../apps/index.html',
    };
}

function header(page) {
    const paths = relativePaths(page);
    const current = value => value === page ? ' aria-current="page"' : '';
    return `<header class="library-header">
      <a class="brand" href="${paths.app}">
        ${bilingual({ en: '← Back to the application', ru: '← К приложению' })}
      </a>
      <nav aria-label="Library">
        <a href="${paths.library}"${current('library')}>${bilingual({ en: 'Library', ru: 'Библиотека' })}</a>
        <a href="${paths.papers}"${current('papers')}>${bilingual({ en: 'Scientific papers', ru: 'Научные статьи' })}</a>
        <a href="${paths.apps}"${current('apps')}>${bilingual({ en: 'Other applications', ru: 'Другие приложения' })}</a>
      </nav>
      <div class="language-switch" aria-label="Language">
        <button type="button" data-set-language="en" aria-pressed="true">English</button>
        <button type="button" data-set-language="ru" aria-pressed="false">Русский</button>
      </div>
    </header>`;
}

function homeBody() {
    return `<main class="library-main home">
      <p class="eyebrow">SA2027</p>
      <h1>${bilingual({ en: 'Library', ru: 'Библиотека' })}</h1>
      <p class="lead">${bilingual({
            en: 'Reading and related tools for strange attractors, numerical chaos, and their visualization.',
            ru: 'Литература и близкие инструменты для странных аттракторов, численного хаоса и его визуализации.',
        })}</p>
      <div class="library-cards">
        <a class="library-card" href="./papers/index.html">
          <span class="card-number">01</span>
          <h2>${bilingual({ en: 'Scientific papers', ru: 'Научные статьи' })}</h2>
          <p>${bilingual({
                en: 'Primary papers on systems, hyperchaos, computation, visualization, and measurements.',
                ru: 'Оригинальные работы о системах, гиперхаосе, расчёте, визуализации и измерениях.',
            })}</p>
        </a>
        <a class="library-card" href="./apps/index.html">
          <span class="card-number">02</span>
          <h2>${bilingual({ en: 'Other applications', ru: 'Другие приложения' })}</h2>
          <p>${bilingual({
                en: 'Browser tools, desktop programs, and libraries for related work.',
                ru: 'Браузерные инструменты, программы для компьютера и библиотеки.',
            })}</p>
        </a>
      </div>
    </main>`;
}

function startList(section) {
    if (!section.startLinks) return '';
    const entries = new Map(
        PAPER_SECTIONS.flatMap(item => item.entries).map(entry => [entry.id, entry]),
    );
    return `<ul class="start-list">${section.startLinks.map(id => {
        const entry = entries.get(id);
        return `<li><a href="#${id}">${escapeHtml(entry.authors)} — ${escapeHtml(entry.title)}</a></li>`;
    }).join('')}</ul>`;
}

function paperEntry(entry) {
    const source = entry.link === 'notEstablished'
        ? `<span class="source-unavailable">${bilingual({
            en: 'Original source not established',
            ru: 'Первоисточник не установлен',
        })}</span>`
        : external(LINKS[entry.link], /^https:\/\/arxiv/.test(LINKS[entry.link])
            ? `arXiv:${LINKS[entry.link].match(/abs\/([^/]+)$/)?.[1] ?? ''}`
            : /^https:\/\/doi.org/.test(LINKS[entry.link]) ? 'DOI' : bilingual({ en: 'Open', ru: 'Открыть' }));
    const open = OPEN_IN_APP[entry.id]
        ? `<a class="open-in-app" href="${OPEN_IN_APP[entry.id]}" target="_blank" rel="noopener noreferrer">${bilingual({
            en: 'Open in the application',
            ru: 'Открыть в приложении',
        })}</a>`
        : '';
    return `<article class="reference" id="${entry.id}">
      <p class="reference-authors">${escapeHtml(entry.authors)}</p>
      <h3>${escapeHtml(entry.title)}</h3>
      <p class="reference-publication">${escapeHtml(entry.publication)}</p>
      <p>${bilingual(entry.about)}</p>
      <div class="reference-actions"><span>${source}</span>${open}</div>
    </article>`;
}

function papersBody() {
    return `<main class="library-main reading-page">
      <p class="eyebrow">${bilingual({ en: 'Library', ru: 'Библиотека' })}</p>
      <h1>${bilingual({ en: 'Scientific papers', ru: 'Научные статьи' })}</h1>
      <p class="lead">${bilingual({
            en: 'A reading list assembled from the project’s source notes.',
            ru: 'Список для чтения, собранный из рабочих материалов проекта.',
        })}</p>
      <p class="scope-note">${bilingual({
            en: 'The short descriptions follow abstracts and generally known facts.',
            ru: 'Краткие описания следуют аннотациям и общеизвестным сведениям.',
        })}</p>
      <nav class="section-index" aria-label="Paper sections">
        ${PAPER_SECTIONS.map(section => `<a href="#${section.id}-section">${bilingual(section.title)}</a>`).join('')}
      </nav>
      ${PAPER_SECTIONS.map(section => `<section class="reference-section" id="${section.id}-section">
        <h2>${bilingual(section.title)}</h2>
        ${section.intro ? `<p class="section-intro">${bilingual(section.intro)}</p>` : ''}
        ${startList(section)}
        <div class="reference-list">${section.entries.map(paperEntry).join('')}</div>
      </section>`).join('')}
    </main>`;
}

function appEntry(entry) {
    const website = LINKS[entry.website];
    const code = entry.code !== 'none'
        ? external(LINKS[entry.code], bilingual({ en: 'Code', ru: 'Код' }))
        : '';
    return `<article class="application-card">
      <h3>${external(website, entry.name)}</h3>
      <p>${bilingual(entry.features)}</p>
      <dl>
        <div><dt>${bilingual({ en: 'Own equation', ru: 'Свое уравнение' })}</dt>
          <dd>${bilingual(EQUATION_LABELS[entry.equation])}</dd></div>
        <div><dt>${bilingual({ en: 'Technology', ru: 'Технология' })}</dt>
          <dd>${bilingual(entry.technology)}</dd></div>
      </dl>
      ${code ? `<p class="code-link">${code}</p>` : ''}
    </article>`;
}

function appsBody() {
    return `<main class="library-main reading-page">
      <p class="eyebrow">${bilingual({ en: 'Library', ru: 'Библиотека' })}</p>
      <h1>${bilingual({ en: 'Other applications', ru: 'Другие приложения' })}</h1>
      <p class="lead">${bilingual({
            en: APPLICATION_INTRO.en.lead,
            ru: APPLICATION_INTRO.ru.lead,
        })}</p>
      <p class="scope-note">${bilingual({
            en: APPLICATION_INTRO.en.note,
            ru: APPLICATION_INTRO.ru.note,
        })}</p>
      ${APPLICATION_GROUPS.map(group => `<section class="reference-section" id="${group.id}">
        <h2>${bilingual(group.title)}</h2>
        <div class="application-list">${group.entries.map(appEntry).join('')}</div>
      </section>`).join('')}
    </main>`;
}

export function pageFromHtml(html) {
    return /data-library-page="(library|papers|apps)"/.exec(html)?.[1] ?? null;
}

export function renderLibraryPage(html, page) {
    const metadata = PAGES[page];
    const body = page === 'library'
        ? homeBody()
        : page === 'papers' ? papersBody() : appsBody();
    return html
        .replaceAll('__PAGE_TITLE__', escapeHtml(metadata.title))
        .replaceAll('__PAGE_DESCRIPTION__', escapeHtml(metadata.description))
        .replaceAll('__CANONICAL__', metadata.canonical)
        .replace('<!--__LIBRARY_BODY__-->', `${header(page)}${body}`);
}
