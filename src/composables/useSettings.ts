import { reactive, readonly } from 'vue';
import { setLanguagePreference } from '../i18n/index';
import type { LanguagePreference } from '../i18n/index';

const STORAGE_KEY = 'strange-attractors:settings';
const DEFAULT_SETTINGS = {
    autostart: true,
    language: 'auto' as const,
    frameRateLimit: 60,
};

interface Settings {
    autostart: boolean;
    language: LanguagePreference;
    frameRateLimit: number;
}

function loadSettings(): Settings {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (!stored) {
            return { ...DEFAULT_SETTINGS };
        }

        const value: unknown = JSON.parse(stored);
        if (typeof value !== 'object' || value === null) {
            return { ...DEFAULT_SETTINGS };
        }

        const { autostart, language, frameRateLimit } =
            value as Record<string, unknown>;
        return {
            autostart:
                typeof autostart === 'boolean'
                    ? autostart
                    : DEFAULT_SETTINGS.autostart,
            language:
                language === 'en' || language === 'ru' || language === 'auto'
                    ? language
                    : DEFAULT_SETTINGS.language,
            frameRateLimit:
                typeof frameRateLimit === 'number'
                && Number.isInteger(frameRateLimit)
                && frameRateLimit >= 1
                    ? frameRateLimit
                    : DEFAULT_SETTINGS.frameRateLimit,
        };
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}

export function useSettings(): {
    settings: Readonly<Settings>;
    setAutostart: (value: boolean) => void;
    setLanguage: (value: LanguagePreference) => void;
    setFrameRateLimit: (value: number) => void;
} {
    const settings = reactive<Settings>(loadSettings());
    setLanguagePreference(settings.language);

    function persist(): void {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        } catch {
            // Настройки остаются активными до закрытия страницы при недоступном хранилище.
        }
    }

    function setAutostart(value: boolean): void {
        settings.autostart = value;
        persist();
    }

    function setLanguage(value: LanguagePreference): void {
        settings.language = value;
        setLanguagePreference(value);
        persist();
    }

    function setFrameRateLimit(value: number): void {
        settings.frameRateLimit = value;
        persist();
    }

    return {
        settings: readonly(settings),
        setAutostart,
        setLanguage,
        setFrameRateLimit,
    };
}
