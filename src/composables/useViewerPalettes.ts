import { ref } from 'vue';
import {
    findCustomPalette,
    importCustomPalette,
    loadCustomPalettes,
    saveCustomPalettes,
} from '../palettes/customPalettes';
import {
    customPaletteSelection,
    DEFAULT_PALETTE,
} from '../palettes';
import type { CustomPalette, PaletteSelection } from '../palettes';

export interface PaletteUpdate {
    palettes: CustomPalette[];
    selection: PaletteSelection;
}

type ApplyPalette = (
    selection: PaletteSelection,
    palette?: CustomPalette,
) => void;

export function useViewerPalettes(
    initial: PaletteSelection,
    apply: ApplyPalette,
    persist: () => void,
) {
    const customPalettes = ref(loadCustomPalettes());
    const selection = findCustomPalette(customPalettes.value, initial)
        || !initial.startsWith('custom:')
        ? initial
        : DEFAULT_PALETTE;
    const palette = ref<PaletteSelection>(selection);

    function currentPalette(): CustomPalette | undefined {
        return findCustomPalette(customPalettes.value, palette.value);
    }

    function applyCurrent(): void {
        apply(palette.value, currentPalette());
    }

    function updatePalette(value: PaletteSelection): void {
        palette.value = value;
        applyCurrent();
        persist();
    }

    function preview(value: CustomPalette): void {
        apply(customPaletteSelection(value.id), value);
    }

    function save(value: CustomPalette): void {
        const index = customPalettes.value.findIndex(
            (stored) => stored.id === value.id,
        );
        const palettes = [...customPalettes.value];
        if (index === -1) palettes.push(value);
        else palettes[index] = value;
        customPalettes.value = palettes;
        saveCustomPalettes(palettes);
        updatePalette(customPaletteSelection(value.id));
    }

    function remove(id: string): void {
        customPalettes.value = customPalettes.value.filter(
            (stored) => stored.id !== id,
        );
        saveCustomPalettes(customPalettes.value);
        if (palette.value === customPaletteSelection(id)) {
            updatePalette(DEFAULT_PALETTE);
        }
    }

    function resolveImport(
        selection: PaletteSelection,
        imported?: CustomPalette,
    ): PaletteUpdate {
        if (imported) {
            const result = importCustomPalette(customPalettes.value, imported);
            return result;
        }
        return {
            palettes: [...customPalettes.value],
            selection: selection.startsWith('custom:')
                && !findCustomPalette(customPalettes.value, selection)
                ? DEFAULT_PALETTE
                : selection,
        };
    }

    function commitImport(update: PaletteUpdate): void {
        customPalettes.value = update.palettes;
        saveCustomPalettes(update.palettes);
        palette.value = update.selection;
    }

    return {
        customPalettes,
        palette,
        currentPalette,
        updatePalette,
        preview,
        restore: applyCurrent,
        save,
        remove,
        resolveImport,
        commitImport,
    };
}
