<script setup lang="ts">
import { t } from '../../i18n/index';
import type { TrajectoryMode, ViewerView } from '../../parameters/schema';
import type { StillRenderSource } from '../../render/stillTypes';
import { useStillRenderDialog } from '../../composables/useStillRenderDialog';
import SliderControl from '../controls/RangeSlider.vue';
import TrajectoryControl from '../controls/TrajectoryMode.vue';

const props = defineProps<{
    particleCount: number;
    trajectory: TrajectoryMode;
    view: ViewerView;
    getSource: () => StillRenderSource | null;
}>();

const emit = defineEmits<{
    suspend: [value: boolean];
}>();

const {
    button, dialog, sizeSelect, preview, settings, status, progress,
    elapsed, error, positiveInteger, positiveNumber, openDialog,
    closeDialog, onPointerDown, onClick, onClose, startRender,
    cancelRender, savePng, updateDimension, updateBrightness,
} = useStillRenderDialog(props, (value) => emit('suspend', value));
void [button, dialog, sizeSelect, preview];
</script>

<template>
    <button
        ref="button"
        class="render-button"
        type="button"
        aria-haspopup="dialog"
        :disabled="view !== '3d'"
        :title="view !== '3d' ? t('Rendering is available in 3D view only.') : undefined"
        @click="openDialog"
    >
        {{ t('Render') }}
    </button>

    <dialog
        ref="dialog"
        class="settings-dialog render-dialog"
        aria-labelledby="render-title"
        @pointerdown="onPointerDown"
        @click="onClick"
        @close="onClose"
    >
        <div class="settings-dialog__header">
            <h2 id="render-title">{{ t('Render') }}</h2>
            <button
                class="settings-dialog__close"
                type="button"
                :aria-label="t('Close render')"
                @click="closeDialog"
            >
                ×
            </button>
        </div>

        <div class="render-dialog__body">
            <fieldset class="render-settings" :disabled="status === 'running'">
                <label class="render-field" for="render-size">
                    <span>{{ t('Size') }}</span>
                    <select
                        id="render-size"
                        ref="sizeSelect"
                        v-model="settings.sizePreset"
                        :disabled="status === 'running'"
                    >
                        <option value="window">{{ t('Window size') }}</option>
                        <option value="1080p">{{ t('Full HD 1920×1080') }}</option>
                        <option value="4k">{{ t('4K 3840×2160') }}</option>
                        <option value="square">{{ t('Square 4096×4096') }}</option>
                        <option value="custom">{{ t('Custom') }}</option>
                    </select>
                </label>

                <div v-if="settings.sizePreset === 'custom'" class="render-dimensions">
                    <label>
                        <span>{{ t('Width') }}</span>
                        <input
                            id="render-width"
                            type="number"
                            min="1"
                            :value="settings.width"
                            :disabled="status === 'running'"
                            @change="updateDimension($event, 'width')"
                        >
                    </label>
                    <label>
                        <span>{{ t('Height') }}</span>
                        <input
                            id="render-height"
                            type="number"
                            min="1"
                            :value="settings.height"
                            :disabled="status === 'running'"
                            @change="updateDimension($event, 'height')"
                        >
                    </label>
                </div>

                <SliderControl
                    id="render-particles"
                    :label="t('Particles')"
                    :model-value="settings.particles"
                    :min="1"
                    :max="50"
                    :step="1"
                    :default-value="particleCount"
                    integer
                    :is-valid="positiveInteger"
                    @update:model-value="settings.particles = $event"
                />
                <SliderControl
                    id="render-points"
                    :label="t('Points per particle')"
                    :model-value="settings.pointsPerParticle"
                    :min="10000"
                    :max="1000000"
                    :step="10000"
                    :default-value="200000"
                    integer
                    :is-valid="positiveInteger"
                    @update:model-value="settings.pointsPerParticle = $event"
                />

                <TrajectoryControl
                    name="render-trajectory"
                    :model-value="settings.trajectory"
                    @update:model-value="settings.trajectory = $event"
                />

                <label class="chk render-heads">
                    <input v-model="settings.heads" type="checkbox" :disabled="status === 'running'">
                    {{ t('Show particle heads') }}
                </label>
            </fieldset>

            <SliderControl
                id="render-brightness"
                :label="t('Brightness')"
                :model-value="settings.brightness"
                :min="0.1"
                :max="3"
                :step="0.05"
                :default-value="1"
                :is-valid="positiveNumber"
                @update:model-value="updateBrightness"
            />

            <div v-if="status === 'running'" class="render-progress" aria-live="polite">
                <div class="render-progress__label">
                    <span>{{ progress }}% · {{ elapsed }}</span>
                    <button type="button" @click="cancelRender">{{ t('Cancel') }}</button>
                </div>
                <progress :value="progress" max="100">{{ progress }}%</progress>
            </div>

            <div v-show="status === 'done'" ref="preview" class="render-preview"></div>
            <p v-if="error" class="render-error" role="alert">{{ error }}</p>

            <div class="render-actions">
                <button
                    type="button"
                    :disabled="status === 'running'"
                    @click="startRender"
                >
                    {{ t('Start render') }}
                </button>
                <button v-if="status === 'done'" type="button" @click="savePng">
                    {{ t('Save PNG') }}
                </button>
            </div>
        </div>
    </dialog>
</template>
