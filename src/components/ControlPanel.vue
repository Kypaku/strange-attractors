<script setup lang="ts">
import { computed } from 'vue';
import { ATTRACTOR_KEYS, ATTRACTORS } from '../attractors';
import type { AttractorKey } from '../attractors';
import SettingsDialog from './SettingsDialog.vue';

const props = defineProps<{
    attractor: AttractorKey;
    parameters: Record<string, number>;
    dt: number;
    particleCount: number;
    tail: number;
    paused: boolean;
    hasStarted: boolean;
    autostart: boolean;
}>();

const emit = defineEmits<{
    'update:attractor': [value: AttractorKey];
    'update:parameter': [key: string, value: number];
    'update:dt': [value: number];
    'update:particleCount': [value: number];
    'update:tail': [value: number];
    'update:autoRotate': [value: boolean];
    'update:autostart': [value: boolean];
    togglePause: [];
    reset: [];
}>();

const definition = computed(() => ATTRACTORS[props.attractor]);

function format(value: number): string {
    const absolute = Math.abs(value);
    return absolute >= 100
        ? value.toFixed(0)
        : absolute >= 10
            ? value.toFixed(1)
            : absolute >= 1
                ? value.toFixed(2)
                : absolute >= 0.01
                    ? value.toFixed(3)
                    : value.toFixed(4);
}

function inputValue(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
}

function inputAttractor(event: Event): AttractorKey {
    return (event.target as HTMLSelectElement).value as AttractorKey;
}
</script>

<template>
    <div id="panel">
        <h1>Странные аттракторы</h1>
        <div class="sub">
            интерактивная визуализация · метод Рунге–Кутты 4-го порядка
        </div>

        <div class="sec">Система</div>
        <select
            id="attractor"
            :value="attractor"
            @change="emit('update:attractor', inputAttractor($event))"
        >
            <option v-for="key in ATTRACTOR_KEYS" :key="key" :value="key">
                {{ ATTRACTORS[key].name }}
            </option>
        </select>

        <div class="sec">Параметры</div>
        <div id="params">
            <template v-for="parameter in definition.spec" :key="parameter.key">
                <div class="lv">
                    <span>{{ parameter.label }}</span>
                    <b>{{ format(parameters[parameter.key]) }}</b>
                </div>
                <input
                    type="range"
                    :min="parameter.min"
                    :max="parameter.max"
                    :step="parameter.step"
                    :value="parameters[parameter.key]"
                    @input="emit('update:parameter', parameter.key, inputValue($event))"
                >
            </template>
        </div>

        <div class="sec">Симуляция</div>
        <div class="lv">
            <span>Шаг интегрирования dt</span>
            <b>{{ format(dt) }}</b>
        </div>
        <input
            id="dt"
            type="range"
            min="0.001"
            max="0.02"
            step="0.0005"
            :value="dt"
            @input="emit('update:dt', inputValue($event))"
        >

        <div class="lv">
            <span>Частицы</span>
            <b>{{ particleCount }}</b>
        </div>
        <input
            id="n"
            type="range"
            min="1"
            max="20"
            step="1"
            :value="particleCount"
            @input="emit('update:particleCount', inputValue($event))"
        >

        <div class="lv">
            <span>Длина хвоста (точек)</span>
            <b>{{ tail }}</b>
        </div>
        <input
            id="tail"
            type="range"
            min="100"
            max="4000"
            step="50"
            :value="tail"
            @input="emit('update:tail', inputValue($event))"
        >

        <label class="chk">
            <input
                id="autorot"
                type="checkbox"
                @change="emit('update:autoRotate', ($event.target as HTMLInputElement).checked)"
            >
            Автоповорот
        </label>

        <div class="btns">
            <button id="pause" @click="emit('togglePause')">
                {{ hasStarted ? (paused ? 'Продолжить' : 'Пауза') : 'Старт' }}
            </button>
            <button id="reset" @click="emit('reset')">Сброс</button>
        </div>

        <SettingsDialog
            :autostart="autostart"
            @update:autostart="emit('update:autostart', $event)"
        />

        <div id="eq">
            <span class="nm">{{ definition.name }}</span>
            <span v-html="definition.equation"></span>
            <span class="ds">{{ definition.description }}</span>
        </div>
    </div>
</template>
