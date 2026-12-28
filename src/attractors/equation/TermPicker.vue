<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { t } from '../../i18n/index';
import type { PolynomialTerm } from './polynomial';

const props = defineProps<{
    equationLabel: string;
    terms: readonly PolynomialTerm[];
}>();

const emit = defineEmits<{
    add: [term: PolynomialTerm];
}>();

const trigger = ref<HTMLButtonElement | null>(null);
const dialog = ref<HTMLDialogElement | null>(null);
const groups = computed(() => {
    const result: Array<{ degree: number; terms: PolynomialTerm[] }> = [];
    for (const term of props.terms) {
        let group = result.find(item => item.degree === term.degree);
        if (!group) {
            group = { degree: term.degree, terms: [] };
            result.push(group);
        }
        group.terms.push(term);
    }
    return result;
});
let pointerStartedOnBackdrop = false;

function isBackdrop(event: MouseEvent | PointerEvent): boolean {
    const rect = dialog.value?.getBoundingClientRect();
    return Boolean(rect && (
        event.clientX < rect.left
        || event.clientX > rect.right
        || event.clientY < rect.top
        || event.clientY > rect.bottom
    ));
}

async function open(): Promise<void> {
    dialog.value?.showModal();
    await nextTick();
    dialog.value?.querySelector<HTMLButtonElement>(
        '.equation-term-picker__term',
    )?.focus();
}

function close(): void {
    dialog.value?.close();
}

function choose(term: PolynomialTerm): void {
    emit('add', term);
    close();
}

function onClick(event: MouseEvent): void {
    if (pointerStartedOnBackdrop && isBackdrop(event)) {
        close();
    }
    pointerStartedOnBackdrop = false;
}
</script>

<template>
    <button
        ref="trigger"
        class="equation-add-term"
        type="button"
        aria-haspopup="dialog"
        :disabled="terms.length === 0"
        @click="open"
    >+ {{ t('term') }}</button>
    <dialog
        ref="dialog"
        class="settings-dialog equation-term-picker"
        :aria-label="`${t('Add term')}: ${equationLabel}`"
        @pointerdown="pointerStartedOnBackdrop = isBackdrop($event)"
        @click="onClick"
        @close="trigger?.focus()"
    >
        <div class="settings-dialog__header">
            <h2>{{ t('Add term') }}</h2>
            <button
                class="settings-dialog__close"
                type="button"
                :aria-label="t('Close term list')"
                @click="close"
            >×</button>
        </div>
        <div class="equation-term-picker__content">
            <section
                v-for="group in groups"
                :key="group.degree"
                class="equation-term-picker__group"
                :aria-label="group.degree === 0
                    ? t('Constant')
                    : `${t('Degree')} ${group.degree}`"
            >
                <h3>{{ group.degree === 0
                    ? t('Constant')
                    : `${t('Degree')} ${group.degree}` }}</h3>
                <div>
                    <button
                        v-for="term in group.terms"
                        :key="term.key"
                        class="equation-term-picker__term"
                        type="button"
                        @click="choose(term)"
                    >{{ term.label }}</button>
                </div>
            </section>
        </div>
    </dialog>
</template>
