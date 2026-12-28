import { computed, ref } from 'vue';
import {
    createPaletteId,
    distinctColor,
    findCustomPalette,
    harmoniousColors,
    uniquePaletteName,
} from '../palettes/custom';
import { t } from '../i18n/index';
import {
    customPaletteSelection,
    PALETTES,
    paletteColor,
    rgbToHex,
} from '../palettes/catalog';
import type {
    CustomPalette,
    CustomPaletteMode,
    PaletteKey,
    PaletteSelection,
} from '../palettes/catalog';

interface EditorProps {
    selection: PaletteSelection;
    palettes: readonly CustomPalette[];
    particleCount: number;
    singleColor: string;
}

export function usePaletteEditor(
    props: EditorProps,
    onPreview: (palette: CustomPalette) => void,
) {
    const draft = ref<CustomPalette>({
        id: '',
        name: '',
        mode: 'cycle',
        colors: ['#ffffff'],
    });
    const editedId = ref<string | undefined>();
    const nameError = ref(false);

    const previewColors = computed(() => Array.from(
        { length: props.particleCount },
        (_, index) => rgbToHex(paletteColor(
            customPaletteSelection(draft.value.id),
            index,
            props.particleCount,
            props.singleColor,
            draft.value,
        )),
    ));

    function initialName(existing?: CustomPalette): string {
        if (existing) return existing.name;
        const base = props.selection.startsWith('custom:')
            ? t('My palette')
            : t(PALETTES[props.selection as PaletteKey].name);
        return `${base} ${t('(copy)')}`;
    }

    function initialColors(existing?: CustomPalette): string[] {
        if (existing) return [...existing.colors];
        if (props.selection === 'single') return [props.singleColor];
        if (!props.selection.startsWith('custom:')) {
            return Array.from(
                { length: props.particleCount },
                (_, index) => rgbToHex(paletteColor(
                    props.selection,
                    index,
                    props.particleCount,
                    props.singleColor,
                )),
            );
        }
        return [];
    }

    function preview(): void {
        onPreview({
            ...draft.value,
            colors: [...draft.value.colors],
        });
    }

    function initialize(): void {
        const existing = findCustomPalette(props.palettes, props.selection);
        editedId.value = existing?.id;
        draft.value = {
            id: existing?.id ?? createPaletteId(),
            name: initialName(existing),
            mode: existing?.mode ?? 'cycle',
            colors: initialColors(existing),
        };
        nameError.value = false;
        preview();
    }

    function changeMode(mode: CustomPaletteMode): void {
        draft.value.mode = mode;
        preview();
    }

    function changeColor(index: number, color: string): void {
        draft.value.colors[index] = color;
        preview();
    }

    function moveColor(index: number, direction: -1 | 1): void {
        const destination = index + direction;
        if (destination < 0 || destination >= draft.value.colors.length) return;
        [draft.value.colors[index], draft.value.colors[destination]] = [
            draft.value.colors[destination],
            draft.value.colors[index],
        ];
        preview();
    }

    function removeColor(index: number): void {
        if (draft.value.colors.length === 1) return;
        draft.value.colors.splice(index, 1);
        preview();
    }

    function addColor(): void {
        draft.value.colors.push(distinctColor(draft.value.colors));
        preview();
    }

    function randomize(): void {
        draft.value.colors = harmoniousColors(draft.value.colors.length);
        preview();
    }

    function savedPalette(): CustomPalette | null {
        const name = draft.value.name.trim();
        if (!name) {
            nameError.value = true;
            return null;
        }
        return {
            ...draft.value,
            name: uniquePaletteName(name, props.palettes, editedId.value),
            colors: [...draft.value.colors],
        };
    }

    return {
        draft,
        editedId,
        nameError,
        previewColors,
        initialize,
        changeMode,
        changeColor,
        moveColor,
        removeColor,
        addColor,
        randomize,
        savedPalette,
    };
}
