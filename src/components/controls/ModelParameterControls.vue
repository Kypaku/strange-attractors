<script setup lang="ts">
import type {
    AttractorDefinition,
    AttractorParameters,
} from '../../attractors/definitions';
import EquationDialog from '../../attractors/equation/EditorDialog.vue';
import type { PolynomialStart } from '../../attractors/equation/polynomial';
import { t } from '../../i18n/index';
import type { AttractorParameterValues } from '../../parameters/schema';
import { isFiniteNumber } from '../../parameters/schema';
import SliderControl from './RangeSlider.vue';

defineProps<{
    custom: boolean;
    definition: AttractorDefinition;
    parameters: AttractorParameters;
    customStart: PolynomialStart;
    allParameters: AttractorParameterValues;
}>();

const emit = defineEmits<{
    customEquation: [parameters: AttractorParameters, start: PolynomialStart];
    parameter: [key: string, value: number];
}>();
</script>

<template>
    <div class="sec">{{ t('Parameters') }}</div>
    <div id="params">
        <EquationDialog
            v-if="custom"
            :parameters="parameters"
            :start="customStart"
            :source-parameters="allParameters"
            @apply="(value, start) => emit('customEquation', value, start)"
        />
        <SliderControl
            v-for="parameter in definition.spec"
            :id="`parameter-${parameter.key}`"
            :key="parameter.key"
            :label="parameter.label"
            :model-value="parameters[parameter.key]"
            :min="parameter.min"
            :max="parameter.max"
            :step="parameter.step"
            :default-value="parameter.defaultValue"
            :is-valid="isFiniteNumber"
            @update:model-value="emit('parameter', parameter.key, $event)"
        />
    </div>
</template>
