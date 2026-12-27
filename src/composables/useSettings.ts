import { reactive, readonly } from 'vue';

const STORAGE_KEY = 'strange-attractors:settings';
const DEFAULT_SETTINGS = {
    autostart: true,
};

interface Settings {
    autostart: boolean;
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

        const { autostart } = value as Record<string, unknown>;
        return {
            autostart:
                typeof autostart === 'boolean'
                    ? autostart
                    : DEFAULT_SETTINGS.autostart,
        };
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}

export function useSettings(): {
    settings: Readonly<Settings>;
    setAutostart: (value: boolean) => void;
} {
    const settings = reactive<Settings>(loadSettings());

    function setAutostart(value: boolean): void {
        settings.autostart = value;
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        } catch {
            // Settings remain active for this session if storage is unavailable.
        }
    }

    return {
        settings: readonly(settings),
        setAutostart,
    };
}
