<script setup lang="ts">
import { computed, ref } from 'vue';
import type { AttractorParameters } from '../../../attractors/definitions';
import {
    customParameterSpec,
    type AnimationParameterSpec,
    type ParameterAnimation,
} from '../../../animation/parameters/changes';
import {
    customDimensions,
    variableName,
} from '../../../attractors/equation/polynomial';
import { t } from '../../../i18n';
import SliderControl from '../../controls/RangeSlider.vue';

const props = defineProps<{
    animation: ParameterAnimation;
    specs: AnimationParameterSpec[];
    parameters: AttractorParameters;
    custom: boolean;
    disabled: boolean;
    previewFrame: number;
    totalFrames: number;
    previewValues: AttractorParameters;
}>();
const emit = defineEmits<{
    add: [key: string];
    remove: [index: number];
    from: [index: number, value: number];
    to: [index: number, value: number];
    course: [value: 'one-way' | 'round-trip'];
    smooth: [value: boolean];
    preview: [frame: number];
    seek: [frame: number];
}>();
const pickerOpen = ref(false);
const selected = ref('');
const customAxis = ref(0);
const customDegree = ref(1);
const customFactors = ref<number[]>([0, 0, 0]);
const remaining = computed(() => props.specs.filter(
    spec => !props.animation.changes.some(change => change.key === spec.key),
));
const dimensions = computed(() => customDimensions(props.parameters));
const factors = computed(() =>
    customFactors.value.slice(0, customDegree.value),
);

function add(): void {
    let spec = remaining.value.find(item => item.key === selected.value);
    if (!spec && selected.value === '__custom__' && props.custom) {
        spec = customParameterSpec(
            customAxis.value,
            factors.value,
            props.parameters,
        );
    }
    if (!spec || props.animation.changes.some(item => item.key === spec.key)) return;
    emit('add', spec.key);
    selected.value = '';
    pickerOpen.value = false;
}

function rangeFor(key: string): AnimationParameterSpec {
    return props.specs.find(spec => spec.key === key) ?? {
        key,
        label: key,
        min: -1,
        max: 1,
        step: 0.01,
        defaultValue: props.parameters[key] ?? 0,
        custom: true,
    };
}

function changeCourse(event: Event): void {
    emit('course', (event.target as HTMLSelectElement).value as
        'one-way' | 'round-trip');
}

function seek(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    emit('seek', value);
}

function preview(event: Event): void {
    emit('preview', Number((event.target as HTMLInputElement).value));
}

const finite = (value: number): boolean => Number.isFinite(value);

function formatValue(value: number): string {
    return Number.isFinite(value) ? String(Number(value.toPrecision(5))) : '—';
}
</script>

<template>
    <section class="parameter-animation">
        <div class="parameter-animation__heading">
            <h3>{{ t('Parameter changes') }}</h3>
            <button type="button" :disabled="disabled"
                    @click="pickerOpen = !pickerOpen">
                {{ t('Add parameter') }}
            </button>
        </div>
        <div v-if="pickerOpen" class="parameter-animation__picker">
            <label for="animation-parameter-choice">
                {{ t('Parameter') }}
            </label>
            <select id="animation-parameter-choice" v-model="selected">
                <option value="">{{ t('Choose a parameter') }}</option>
                <option v-for="spec in remaining" :key="spec.key" :value="spec.key">
                    {{ spec.label }}
                </option>
                <option v-if="custom" value="__custom__">
                    {{ t('Other coefficient…') }}
                </option>
            </select>
            <div v-if="selected === '__custom__'" class="coefficient-picker">
                <label>
                    <span>{{ t('Equation') }}</span>
                    <select v-model.number="customAxis">
                        <option v-for="axis in dimensions" :key="axis" :value="axis - 1">
                            d{{ variableName(axis - 1) }}
                        </option>
                    </select>
                </label>
                <label>
                    <span>{{ t('Degree') }}</span>
                    <select v-model.number="customDegree">
                        <option :value="0">{{ t('Constant') }}</option>
                        <option v-for="degree in 3" :key="degree" :value="degree">
                            {{ degree }}
                        </option>
                    </select>
                </label>
                <label v-for="factor in customDegree" :key="factor">
                    <span>{{ t('Factor') }} {{ factor }}</span>
                    <select v-model.number="customFactors[factor - 1]">
                        <option v-for="axis in dimensions" :key="axis" :value="axis - 1">
                            {{ variableName(axis - 1) }}
                        </option>
                    </select>
                </label>
            </div>
            <button type="button" :disabled="!selected" @click="add">
                {{ t('Add') }}
            </button>
        </div>
        <div
            v-for="(change, index) in animation.changes"
            :key="change.key"
            class="parameter-animation__line"
        >
            <div class="parameter-animation__line-title">
                <strong>{{ rangeFor(change.key).label }}</strong>
                <span>{{ formatValue(previewValues[change.key] ?? change.from) }}</span>
                <button type="button" :disabled="disabled"
                        :aria-label="t('Remove parameter')"
                        @click="emit('remove', index)">
                    {{ t('Remove') }}
                </button>
            </div>
            <div class="parameter-animation__values">
                <SliderControl
                    :id="`animation-parameter-${index}-from`"
                    :label="t('From')" :model-value="change.from"
                    :min="rangeFor(change.key).min" :max="rangeFor(change.key).max"
                    :step="rangeFor(change.key).step"
                    :default-value="parameters[change.key] ?? change.from"
                    :is-valid="finite" :disabled="disabled"
                    @update:model-value="emit('from', index, $event)"
                />
                <SliderControl
                    :id="`animation-parameter-${index}-to`"
                    :label="t('To')" :model-value="change.to"
                    :min="rangeFor(change.key).min" :max="rangeFor(change.key).max"
                    :step="rangeFor(change.key).step"
                    :default-value="rangeFor(change.key).defaultValue"
                    :is-valid="finite" :disabled="disabled"
                    @update:model-value="emit('to', index, $event)"
                />
            </div>
        </div>
        <label class="render-field" for="animation-parameter-course">
            <span>{{ t('Course') }}</span>
            <select id="animation-parameter-course" :value="animation.course"
                    :disabled="disabled" @change="changeCourse">
                <option value="one-way">{{ t('One way') }}</option>
                <option value="round-trip">{{ t('There and back') }}</option>
            </select>
        </label>
        <label class="parameter-animation__check">
            <input type="checkbox" :checked="animation.smooth" :disabled="disabled"
                   @change="emit('smooth', ($event.target as HTMLInputElement).checked)">
            <span>{{ t('Smooth acceleration and braking') }}</span>
        </label>
        <div class="parameter-animation__preview">
            <div class="parameter-animation__preview-label">
                <label for="animation-preview-moment">{{ t('Preview moment') }}</label>
                <output for="animation-preview-moment">
                    {{ previewFrame + 1 }} / {{ totalFrames }}
                </output>
            </div>
            <input class="parameter-animation__moment-range" type="range"
                   id="animation-preview-moment"
                   :value="previewFrame" min="0" :max="Math.max(0, totalFrames - 1)"
                   :disabled="disabled" @input="preview" @change="seek">
        </div>
    </section>
</template>
