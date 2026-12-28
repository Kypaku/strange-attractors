<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { parseNumberInput } from '../../components/controls/numberInput';
import type { PolynomialAxis, PolynomialTerm } from './polynomial';
import { POLYNOMIAL_TERMS } from './polynomial';
import TermField from './TermField.vue';
import TermPicker from './TermPicker.vue';

const props = defineProps<{
    axis: PolynomialAxis;
    axisIndex: number;
    draft: string[][];
    negative: boolean[][];
    active: boolean[][];
}>();

const emit = defineEmits<{
    input: [term: number, axis: number, value: string];
    focus: [term: number, axis: number];
    blur: [term: number, axis: number];
    toggleSign: [term: number, axis: number];
    remove: [term: number, axis: number];
    add: [term: number, axis: number];
}>();

const expression = ref<HTMLElement | null>(null);
const equationLabel = computed(() => `${props.axis === 'dx' ? 'dx' : props.axis === 'dy' ? 'dy' : 'dz'}/dt`);
const presentTerms = computed(() => POLYNOMIAL_TERMS.filter(
    (_term, termIndex) => props.active[termIndex][props.axisIndex],
));
const missingTerms = computed(() => POLYNOMIAL_TERMS.filter(
    (_term, termIndex) => !props.active[termIndex][props.axisIndex],
));

function termIndex(term: PolynomialTerm): number {
    return POLYNOMIAL_TERMS.indexOf(term);
}

function invalid(value: string): boolean {
    return value.trim().length > 0 && parseNumberInput(value) === null;
}

async function add(term: PolynomialTerm): Promise<void> {
    const index = termIndex(term);
    emit('add', index, props.axisIndex);
    await nextTick();
    expression.value?.querySelector<HTMLInputElement>(
        `[data-term-id="${term.key}"] input`,
    )?.focus();
}
</script>

<template>
    <div class="equation-line">
        <span class="equation-line__left">{{ equationLabel }} =</span>
        <div ref="expression" class="equation-expression">
            <span v-if="presentTerms.length === 0" class="equation-zero">0</span>
            <TermField
                v-for="(term, visibleIndex) in presentTerms"
                :key="term.key"
                :term-id="term.key"
                :label="term.label"
                :equation-label="equationLabel"
                :value="draft[termIndex(term)][axisIndex]"
                :negative="negative[termIndex(term)][axisIndex]"
                :first="visibleIndex === 0"
                :invalid="invalid(draft[termIndex(term)][axisIndex])"
                @input="emit('input', termIndex(term), axisIndex, $event)"
                @focus="emit('focus', termIndex(term), axisIndex)"
                @blur="emit('blur', termIndex(term), axisIndex)"
                @toggle-sign="emit('toggleSign', termIndex(term), axisIndex)"
                @remove="emit('remove', termIndex(term), axisIndex)"
            />
            <TermPicker
                :equation-label="equationLabel"
                :terms="missingTerms"
                @add="add"
            />
        </div>
    </div>
</template>
