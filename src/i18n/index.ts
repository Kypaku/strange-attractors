import { computed, ref } from 'vue';
import ru from './ru';

export type Locale = 'en' | 'ru';
export type LanguagePreference = 'auto' | Locale;

export function chooseLocale(languages: readonly string[]): Locale {
    for (const language of languages) {
        const primarySubtag = language.toLowerCase().split('-')[0];
        if (primarySubtag === 'en' || primarySubtag === 'ru') {
            return primarySubtag;
        }
    }
    return 'en';
}

function browserLocale(): Locale {
    return chooseLocale(
        typeof navigator === 'undefined' ? [] : navigator.languages,
    );
}

const detectedLocale = ref<Locale>(browserLocale());
const languagePreference = ref<LanguagePreference>('auto');

export const locale = computed<Locale>(
    () => languagePreference.value === 'auto'
        ? detectedLocale.value
        : languagePreference.value,
);

export function setLanguagePreference(language: LanguagePreference): void {
    languagePreference.value = language;
    if (language === 'auto') {
        detectedLocale.value = browserLocale();
    }
}

if (typeof window !== 'undefined') {
    window.addEventListener('languagechange', () => {
        if (languagePreference.value === 'auto') {
            detectedLocale.value = browserLocale();
        }
    });
}

export function t(text: string): string {
    return locale.value === 'ru' ? ru[text] ?? text : text;
}
