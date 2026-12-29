import './styles.css';

type Locale = 'en' | 'ru';

const STORAGE_KEY = 'strange-attractors:settings';
const languageButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-set-language]'),
);
const languageNodes = Array.from(
    document.querySelectorAll<HTMLElement>('[data-language]'),
);

function browserLocale(): Locale {
    const languages = navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
    for (const language of languages) {
        const primarySubtag = language.toLowerCase().split('-')[0];
        if (primarySubtag === 'en' || primarySubtag === 'ru') {
            return primarySubtag;
        }
    }
    return 'en';
}

function storedLanguage(): Locale | 'auto' {
    try {
        const source = localStorage.getItem(STORAGE_KEY);
        const value: unknown = source ? JSON.parse(source) : null;
        const language = value && typeof value === 'object'
            ? (value as Record<string, unknown>).language
            : undefined;
        return language === 'en' || language === 'ru' || language === 'auto'
            ? language
            : 'auto';
    } catch {
        return 'auto';
    }
}

function applyLanguage(locale: Locale): void {
    document.documentElement.lang = locale;
    const title = locale === 'ru'
        ? document.body.dataset.titleRu
        : document.body.dataset.titleEn;
    if (title) document.title = title;
    for (const node of languageNodes) {
        node.hidden = node.dataset.language !== locale;
    }
    for (const button of languageButtons) {
        const selected = button.dataset.setLanguage === locale;
        button.setAttribute('aria-pressed', String(selected));
    }
}

function persistLanguage(language: Locale): void {
    let settings: Record<string, unknown> = {};
    try {
        const source = localStorage.getItem(STORAGE_KEY);
        const value: unknown = source ? JSON.parse(source) : null;
        if (value && typeof value === 'object' && !Array.isArray(value)) {
            settings = value as Record<string, unknown>;
        }
    } catch {
        settings = {};
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
        ...settings,
        language,
    }));
}

const preference = storedLanguage();
applyLanguage(preference === 'auto' ? browserLocale() : preference);

for (const button of languageButtons) {
    button.addEventListener('click', () => {
        const language = button.dataset.setLanguage;
        if (language !== 'en' && language !== 'ru') return;
        persistLanguage(language);
        applyLanguage(language);
    });
}
