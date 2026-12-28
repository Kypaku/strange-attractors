<script setup lang="ts">
import type { AttractorParameters } from '../definitions';
import { t } from '../../i18n/index';
import type { SimulationDiagnostic } from '../../simulation/engine';
import { formatPolynomial } from './polynomial';

defineProps<{
    parameters: AttractorParameters;
    diagnostic: SimulationDiagnostic;
}>();
</script>

<template>
    <div id="eq">
        <span class="nm">{{ t('Custom equation') }}</span>
        <span class="equation-formulas">
            <span>dx/dt = {{ formatPolynomial(parameters, 'dx') }}</span>
            <span>dy/dt = {{ formatPolynomial(parameters, 'dy') }}</span>
            <span>dz/dt = {{ formatPolynomial(parameters, 'dz') }}</span>
        </span>
        <p v-if="diagnostic" class="equation-diagnostic" role="status">
            {{ t(diagnostic === 'runaway'
                ? 'The trajectory runs away; showing its safe starting point.'
                : 'The trajectory stays at one point.') }}
        </p>
        <span class="ds">{{ t('A general polynomial system of degree three.') }}</span>
    </div>
</template>
