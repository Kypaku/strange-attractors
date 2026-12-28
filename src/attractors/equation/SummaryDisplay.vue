<script setup lang="ts">
import type { AttractorDefinition } from '../definitions';
import type { AttractorParameters } from '../definitions';
import { t } from '../../i18n/index';
import type { SimulationDiagnostic } from '../../simulation/engine';
import EquationDisplay from './FormulaDisplay.vue';

defineProps<{
    custom: boolean;
    definition: AttractorDefinition;
    parameters: AttractorParameters;
    diagnostic: SimulationDiagnostic;
    dimensions: number;
}>();
</script>

<template>
    <EquationDisplay
        v-if="custom"
        :parameters="parameters"
        :diagnostic="diagnostic"
        :dimensions="dimensions"
    />
    <div v-else id="eq">
        <span class="nm">{{ t(definition.name) }}</span>
        <span v-html="definition.equation"></span>
        <span class="ds">{{ t(definition.description) }}</span>
    </div>
</template>
