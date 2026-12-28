import { parametersFromFileJson, parametersToFileJson } from './schema';
import type { ViewerParameters } from './schema';

const FILE_NAME = 'strange-attractors.json';

export function downloadParameters(parameters: ViewerParameters): void {
    const blob = new Blob([parametersToFileJson(parameters)], {
        type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = FILE_NAME;
    link.click();
    URL.revokeObjectURL(url);
}

export async function readParametersFile(
    file: File,
): Promise<ViewerParameters | null> {
    try {
        return parametersFromFileJson(await file.text());
    } catch {
        return null;
    }
}
