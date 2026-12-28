<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { parseNumberInput } from '../../components/controls/numberInput';
import type { DraftTerm } from './draft';
import { variableName } from './polynomial';
import type { PolynomialTerm } from './polynomial';
import TermField from './TermField.vue';
import TermPicker from './TermPicker.vue';

const props = defineProps<{
    axis: number;
    dimensions: number;
    terms: DraftTerm[];
}>();

const emit = defineEmits<{
    input: [axis: number, key: string, value: string];
    focus: [axis: number, key: string];
    blur: [axis: number, key: string];
    toggleSign: [axis: number, key: string];
    remove: [axis: number, term: PolynomialTerm];
    add: [axis: number, term: PolynomialTerm];
}>();

const expression = ref<HTMLElement | null>(null);
const equationLabel = computed(() => `d${variableName(props.axis)}/dt`);

function invalid(value: string): boolean {
    return value.trim().length > 0 && parseNumberInput(value) === null;
}

async function add(term: PolynomialTerm): Promise<void> {
    emit('add', props.axis, term);
    await nextTick();
    expression.value?.querySelector<HTMLInputElement>(
        `[data-term-id="${CSS.escape(term.key)}"] input`,
    )?.focus();
}
</script>

<template>
    <div class="equation-line">
        <span class="equation-line__left">{{ equationLabel }} =</span>
        <div ref="expression" class="equation-expression">
            <span v-if="terms.length === 0" class="equation-zero">0</span>
            <TermField
                v-for="(item, visibleIndex) in terms"
                :key="item.term.key"
                :term-id="item.term.key"
                :label="item.term.label"
                :equation-label="equationLabel"
                :value="item.value"
                :negative="item.negative"
                :first="visibleIndex === 0"
                :invalid="invalid(item.value)"
                @input="emit('input', axis, item.term.key, $event)"
                @focus="emit('focus', axis, item.term.key)"
                @blur="emit('blur', axis, item.term.key)"
                @toggle-sign="emit('toggleSign', axis, item.term.key)"
                @remove="emit('remove', axis, item.term)"
            />
            <TermPicker
                :equation-label="equationLabel"
                :dimensions="dimensions"
                @add="add"
            />
        </div>
    </div>
</template>
