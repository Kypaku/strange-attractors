import { computed, ref } from 'vue';
import {
    findCustomPalette,
    importCustomPalette,
    loadCustomPalettes,
    samePalette,
    saveCustomPalettes,
} from '../palettes/custom';
import {
    customPaletteSelection,
    DEFAULT_PALETTE,
} from '../palettes/catalog';
import type { CustomPalette, PaletteSelection } from '../palettes/catalog';

export interface PaletteUpdate {
    palettes: CustomPalette[];
    selection: PaletteSelection;
    transient?: CustomPalette;
}

type ApplyPalette = (
    selection: PaletteSelection,
    palette?: CustomPalette,
) => void;

function transientImport(
    palettes: readonly CustomPalette[],
    imported: CustomPalette,
): { selection: PaletteSelection; palette?: CustomPalette } {
    const existing = palettes.find(palette => samePalette(palette, imported));
    if (existing) {
        return { selection: customPaletteSelection(existing.id) };
    }
    const ids = new Set(palettes.map(palette => palette.id));
    let id = imported.id;
    let suffix = 1;
    while (ids.has(id)) {
        id = `${imported.id}-link-${suffix}`;
        suffix++;
    }
    const palette = { ...imported, id, colors: [...imported.colors] };
    return { selection: customPaletteSelection(id), palette };
}

export function useViewerPalettes(
    initial: PaletteSelection,
    imported: CustomPalette | undefined,
    apply: ApplyPalette,
    persist: () => void,
    persistImported = true,
) {
    const storedPalettes = loadCustomPalettes();
    const initialTransient = imported && !persistImported
        ? transientImport(storedPalettes, imported)
        : null;
    const importedPalette = imported && persistImported
        ? importCustomPalette(storedPalettes, imported)
        : null;
    const transientPalette = ref(initialTransient?.palette);
    const customPalettes = ref(
        importedPalette?.palettes ?? storedPalettes,
    );
    if (importedPalette) {
        saveCustomPalettes(importedPalette.palettes);
    }
    const requestedSelection = importedPalette
        && initial === customPaletteSelection(imported?.id ?? '')
        ? importedPalette.selection
        : initialTransient?.selection ?? initial;
    const availablePalettes = computed(() => transientPalette.value
        && !findCustomPalette(
            customPalettes.value,
            customPaletteSelection(transientPalette.value.id),
        )
        ? [...customPalettes.value, transientPalette.value]
        : customPalettes.value,
    );
    const selection = findCustomPalette(availablePalettes.value, requestedSelection)
        || !requestedSelection.startsWith('custom:')
        ? requestedSelection
        : DEFAULT_PALETTE;
    const palette = ref<PaletteSelection>(selection);

    function currentPalette(): CustomPalette | undefined {
        return findCustomPalette(availablePalettes.value, palette.value);
    }

    function applyCurrent(): void {
        apply(palette.value, currentPalette());
    }

    function materializeTransient(): void {
        const palette = transientPalette.value;
        if (!palette) return;
        const existing = findCustomPalette(customPalettes.value, customPaletteSelection(
            palette.id,
        ));
        if (!existing) {
            customPalettes.value = [...customPalettes.value, {
                ...palette,
                colors: [...palette.colors],
            }];
        }
        transientPalette.value = undefined;
        saveCustomPalettes(customPalettes.value);
    }

    function updatePalette(value: PaletteSelection): void {
        materializeTransient();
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
        if (transientPalette.value?.id === value.id) {
            transientPalette.value = undefined;
        }
        saveCustomPalettes(palettes);
        updatePalette(customPaletteSelection(value.id));
    }

    function remove(id: string): void {
        customPalettes.value = customPalettes.value.filter(
            (stored) => stored.id !== id,
        );
        if (transientPalette.value?.id === id) {
            transientPalette.value = undefined;
        }
        saveCustomPalettes(customPalettes.value);
        if (palette.value === customPaletteSelection(id)) {
            updatePalette(DEFAULT_PALETTE);
        }
    }

    function resolveImport(
        selection: PaletteSelection,
        imported?: CustomPalette,
        transient = false,
    ): PaletteUpdate {
        if (imported) {
            if (transient) {
                const result = transientImport(customPalettes.value, imported);
                return {
                    palettes: [...customPalettes.value],
                    selection: result.selection,
                    transient: result.palette,
                };
            }
            const result = importCustomPalette(customPalettes.value, imported);
            return {
                palettes: result.palettes,
                selection: selection === customPaletteSelection(imported.id)
                    ? result.selection
                    : selection,
            };
        }
        return {
            palettes: [...customPalettes.value],
            selection: selection.startsWith('custom:')
                && !findCustomPalette(customPalettes.value, selection)
                ? DEFAULT_PALETTE
                : selection,
        };
    }

    function commitImport(update: PaletteUpdate, persistImport = true): void {
        customPalettes.value = update.palettes;
        transientPalette.value = update.transient;
        if (persistImport) saveCustomPalettes(update.palettes);
        palette.value = update.selection;
    }

    return {
        customPalettes: availablePalettes,
        palette,
        currentPalette,
        updatePalette,
        preview,
        restore: applyCurrent,
        save,
        remove,
        resolveImport,
        commitImport,
        materializeTransient,
    };
}
