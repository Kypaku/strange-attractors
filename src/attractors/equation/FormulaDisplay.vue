<script setup lang="ts">
import type { AttractorParameters } from '../definitions';
import { t } from '../../i18n/index';
import type { SimulationDiagnostic } from '../../simulation/engine';
import { formatPolynomial, variableName } from './polynomial';

defineProps<{
    parameters: AttractorParameters;
    diagnostic: SimulationDiagnostic;
    dimensions: number;
}>();
</script>

<template>
    <div id="eq">
        <span class="nm">{{ t('Custom equation') }}</span>
        <span class="equation-formulas">
            <span v-for="axis in dimensions" :key="axis">
                d{{ variableName(axis - 1) }}/dt =
                {{ formatPolynomial(parameters, axis - 1) }}
            </span>
        </span>
        <p v-if="diagnostic" class="equation-diagnostic" role="status">
            {{ t(diagnostic === 'runaway'
                ? 'The trajectory runs away; showing its safe starting point.'
                : 'The trajectory stays at one point.') }}
        </p>
        <span class="ds">{{ t('A general polynomial system of degree three.') }}</span>
    </div>
</template>
