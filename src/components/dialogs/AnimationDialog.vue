<script setup lang="ts">
import type { TrajectoryMode } from '../../parameters/schema';
import type { StillRenderSource } from '../../render/stillTypes';
import { t } from '../../i18n';
import type { ViewerView } from '../../parameters/schema';
import { useAnimationDialog } from '../../animation/useAnimationDialog';
import { formatAnimationMoment } from '../../animation/parameters/format';
import { useAnimationOutputScroll } from '../../animation/useAnimationOutputScroll';
import SliderControl from '../controls/RangeSlider.vue';
import TrajectoryControl from '../controls/TrajectoryMode.vue';
import ParameterAnimationControls from './animation/ParameterAnimationControls.vue';

const props = defineProps<{
    particleCount: number;
    tail: number;
    trajectory: TrajectoryMode;
    speed: number;
    maximumSpeed: boolean;
    view: ViewerView;
    getSource: () => StillRenderSource | null;
}>();
const emit = defineEmits<{ suspend: [value: boolean] }>();
const {
    button, dialog, contentSelect, previewHost, video, settings, status, busy,
    progress, frame, totalFrames, estimated, error, result, videoUrl,
    usedSize, fileSize, openDialog, closeDialog, onClose, onPointerDown,
    onClick, createPreview, createVideo, cancel, saveVideo, updateDimension,
    positiveInteger, positiveNumber, finiteNumber, parameterAttractor,
    parameterValues, parameterAnimation, parameterSpecs, previewValues,
    previewFrame, invalidMoment, addParameter, removeParameter,
    setParameterValue, setParameterCourse, setParameterSmooth,
    setPreviewFrame, seekPreview,
} = useAnimationDialog(props, (value) => emit('suspend', value));
const outputColumn = useAnimationOutputScroll(result);
void [button, dialog, contentSelect, previewHost, video, outputColumn];

</script>

<template>
    <button
        ref="button"
        class="render-button"
        type="button"
        aria-haspopup="dialog"
        :disabled="view !== '3d'"
        :title="view !== '3d' ? t('Video is available in 3D view only.') : undefined"
        @click="openDialog"
    >
        {{ t('Animation') }}
    </button>
    <dialog
        ref="dialog"
        class="settings-dialog render-dialog animation-dialog"
        aria-labelledby="animation-title"
        @pointerdown="onPointerDown"
        @click="onClick"
        @close="onClose"
    >
        <div class="settings-dialog__header">
            <h2 id="animation-title">{{ t('Animation') }}</h2>
            <button class="settings-dialog__close" type="button"
                    :aria-label="t('Close animation')" @click="closeDialog">
                ×
            </button>
        </div>
        <div class="render-dialog__body animation-dialog__body">
            <div class="animation-dialog__settings">
                <fieldset class="render-settings" :disabled="busy">
                    <label class="render-field" for="animation-content">
                        <span>{{ t('Content') }}</span>
                        <select id="animation-content" ref="contentSelect"
                                v-model="settings.content">
                            <option value="particles">{{ t('Moving particles') }}</option>
                            <option value="attractor">{{ t('Whole attractor') }}</option>
                        </select>
                    </label>
                    <SliderControl
                        id="animation-duration" :label="t('Duration in seconds')"
                        :model-value="settings.duration" :min="1" :max="120"
                        :step="1" :default-value="10" integer :is-valid="positiveInteger"
                        @update:model-value="settings.duration = $event"
                    />
                    <label class="render-field" for="animation-fps">
                        <span>{{ t('Frames per second') }}</span>
                        <select id="animation-fps" v-model.number="settings.fps">
                            <option :value="30">30</option>
                            <option :value="60">60</option>
                        </select>
                    </label>
                    <label class="render-field" for="animation-size">
                        <span>{{ t('Size') }}</span>
                        <select id="animation-size" v-model="settings.sizePreset">
                            <option value="1080p">{{ t('Full HD 1920×1080') }}</option>
                            <option value="4k">{{ t('4K 3840×2160') }}</option>
                            <option value="square">{{ t('Square 1080×1080') }}</option>
                            <option value="vertical">{{ t('Vertical 1080×1920') }}</option>
                            <option value="custom">{{ t('Custom') }}</option>
                        </select>
                    </label>
                    <div v-if="settings.sizePreset === 'custom'" class="render-dimensions">
                        <label>
                            <span>{{ t('Width') }}</span>
                            <input type="number" min="1" :value="settings.width"
                                   @change="updateDimension($event, 'width')">
                        </label>
                        <label>
                            <span>{{ t('Height') }}</span>
                            <input type="number" min="1" :value="settings.height"
                                   @change="updateDimension($event, 'height')">
                        </label>
                    </div>
                    <p class="animation-used-size">
                        {{ t('Video size actually used:') }} {{ usedSize }}
                    </p>
                    <SliderControl
                        id="animation-turns" :label="t('Camera turns')"
                        :model-value="settings.turns" :min="-5" :max="5"
                        :step="0.25" :default-value="1" :is-valid="finiteNumber"
                        @update:model-value="settings.turns = $event"
                    />
                    <SliderControl
                        v-if="settings.content === 'particles'"
                        id="animation-speed" :label="t('Speed of motion')"
                        :model-value="settings.speed" :min="0.1" :max="100"
                        :step="0.1" :default-value="speed"
                        logarithmic :is-valid="positiveNumber"
                        @update:model-value="settings.speed = $event"
                    />
                    <TrajectoryControl
                        name="animation-trajectory"
                        :model-value="settings.trajectory"
                        @update:model-value="settings.trajectory = $event"
                    />
                    <SliderControl
                        id="animation-particles" :label="t('Particles')"
                        :model-value="settings.particles" :min="1" :max="50"
                        :step="1" :default-value="particleCount" integer
                        :is-valid="positiveInteger"
                        @update:model-value="settings.particles = $event"
                    />
                    <SliderControl
                        v-if="settings.content === 'particles'"
                        id="animation-tail" :label="t('Tail length (points)')"
                        :model-value="settings.tail" :min="100" :max="30000"
                        :step="50" :default-value="tail" integer
                        :is-valid="positiveInteger"
                        @update:model-value="settings.tail = $event"
                    />
                    <SliderControl
                        v-else
                        id="animation-points" :label="t('Points per particle')"
                        :model-value="settings.pointsPerParticle" :min="10000"
                        :max="1000000" :step="10000" :default-value="20000"
                        integer :is-valid="positiveInteger"
                        @update:model-value="settings.pointsPerParticle = $event"
                    />
                    <ParameterAnimationControls
                        :animation="parameterAnimation"
                        :specs="parameterSpecs"
                        :parameters="parameterValues"
                        :custom="parameterAttractor === 'custom'"
                        :disabled="busy"
                        :preview-frame="previewFrame"
                        :total-frames="totalFrames"
                        :preview-values="previewValues"
                        @add="addParameter"
                        @remove="removeParameter"
                        @from="(index, value) => setParameterValue(index, 'from', value)"
                        @to="(index, value) => setParameterValue(index, 'to', value)"
                        @course="setParameterCourse"
                        @smooth="setParameterSmooth"
                        @preview="setPreviewFrame"
                        @seek="seekPreview"
                    />
                </fieldset>
                <SliderControl
                    id="animation-brightness" :label="t('Brightness')"
                    :model-value="settings.brightness" :min="0.1" :max="3"
                    :step="0.05" :default-value="1" :is-valid="positiveNumber"
                    @update:model-value="settings.brightness = $event"
                />
            </div>
            <div ref="outputColumn" class="animation-dialog__output">
                <div v-if="busy && status !== 'cancelling'"
                     class="render-progress" aria-live="polite">
                    <div class="render-progress__label">
                        <span>
                            {{ progress }}% · {{ frame }}/{{ totalFrames }}
                            <template v-if="estimated"> · {{ t('Time left:') }}
                                {{ estimated }} s
                            </template>
                        </span>
                        <button type="button" @click="cancel">{{ t('Cancel') }}</button>
                    </div>
                    <progress :value="progress" max="100">{{ progress }}%</progress>
                </div>
                <div v-show="!result" ref="previewHost" class="render-preview"></div>
                <div v-if="result" class="animation-result">
                    <video ref="video" :src="videoUrl" controls playsinline></video>
                    <p>{{ fileSize }}</p>
                </div>
                <p v-if="error" class="render-error" role="alert">{{ error }}</p>
                <p v-if="invalidMoment !== null" class="render-error" role="status">
                    {{ t('The attractor stays invalid near') }}
                    {{ formatAnimationMoment(invalidMoment) }}.
                </p>
                <div class="render-actions">
                    <button type="button" :disabled="busy"
                            @click="createPreview">{{ t('Preview') }}</button>
                    <button type="button" :disabled="busy"
                            @click="createVideo">{{ t('Create video') }}</button>
                    <button v-if="result" type="button" @click="saveVideo">
                        {{ t('Save video') }}
                    </button>
                </div>
            </div>
        </div>
    </dialog>
</template>
