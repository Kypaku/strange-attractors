import ru from './ru';

export type Locale = 'en' | 'ru';

export function chooseLocale(languages: readonly string[]): Locale {
    for (const language of languages) {
        const primarySubtag = language.toLowerCase().split('-')[0];
        if (primarySubtag === 'en' || primarySubtag === 'ru') {
            return primarySubtag;
        }
    }
    return 'en';
}

export const locale = chooseLocale(
    typeof navigator === 'undefined' ? [] : navigator.languages,
);

export function t(text: string): string {
    return locale === 'ru' ? ru[text] ?? text : text;
}
