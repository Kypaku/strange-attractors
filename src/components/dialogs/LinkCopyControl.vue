<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { t } from '../../i18n/index';

const props = defineProps<{ getLink: () => string }>();
const message = ref('');
const manualLink = ref('');
const input = ref<HTMLInputElement | null>(null);

async function copy(): Promise<void> {
    const link = props.getLink();
    message.value = '';
    manualLink.value = '';
    try {
        if (!navigator.clipboard) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(link);
        message.value = t('Link copied.');
    } catch {
        manualLink.value = link;
        await nextTick();
        input.value?.focus();
        input.value?.select();
    }
}
</script>

<template>
    <button type="button" @click="copy">{{ t('Copy link') }}</button>
    <p
        v-if="message"
        class="settings-parameters__copy-message"
        role="status"
        aria-live="polite"
    >
        {{ message }}
    </p>
    <input
        v-if="manualLink"
        ref="input"
        class="settings-parameters__link"
        type="text"
        readonly
        :aria-label="t('Link to copy')"
        :value="manualLink"
    >
</template>
