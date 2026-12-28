<script setup lang="ts">
import { t } from '../../i18n/index';
import InlineNumberField from './InlineNumberField.vue';

defineProps<{
    termId: string;
    label: string;
    equationLabel: string;
    value: string;
    negative: boolean;
    first: boolean;
    invalid: boolean;
}>();

const emit = defineEmits<{
    input: [value: string];
    focus: [];
    blur: [];
    toggleSign: [];
    remove: [];
}>();
</script>

<template>
    <span class="equation-term" :data-term-id="termId">
        <button
            class="equation-term__sign"
            :class="{ 'equation-term__sign--first': first && !negative }"
            type="button"
            :aria-label="t(negative
                ? 'Make coefficient positive'
                : 'Make coefficient negative')"
            @click="emit('toggleSign')"
        >{{ negative ? '−' : first ? '' : '+' }}</button>
        <InlineNumberField
            :value="value"
            :label="`${equationLabel}, ${t('coefficient of')} ${label}`"
            :invalid="invalid"
            @input="emit('input', $event)"
            @focus="emit('focus')"
            @blur="emit('blur')"
        />
        <template v-if="label !== '1'">
            <span aria-hidden="true" class="equation-term__dot">·</span>
            <span class="equation-term__variable">{{ label }}</span>
        </template>
        <button
            class="equation-term__remove"
            type="button"
            :aria-label="`${t('Remove term')} ${label}`"
            @click="emit('remove')"
        >×</button>
    </span>
</template>
