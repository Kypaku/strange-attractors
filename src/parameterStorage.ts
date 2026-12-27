import {
    createDefaultParameters,
    parametersFromStorageJson,
    parametersToStorageJson,
} from './parameters';
import type { ViewerParameters } from './parameters';

const STORAGE_KEY = 'strange-attractors:parameters';

export function loadParameters(): ViewerParameters {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        return stored
            ? parametersFromStorageJson(stored)
            : createDefaultParameters();
    } catch {
        return createDefaultParameters();
    }
}

export function saveParameters(parameters: ViewerParameters): void {
    try {
        window.localStorage.setItem(
            STORAGE_KEY,
            parametersToStorageJson(parameters),
        );
    } catch {
        // Параметры остаются активными до закрытия страницы при недоступном хранилище.
    }
}
