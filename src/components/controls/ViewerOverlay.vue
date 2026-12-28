<script setup lang="ts">
import type { ViewerView } from '../../parameters/schema';
import { t } from '../../i18n';

defineProps<{
    view: ViewerView;
    fps: string;
    linkNotice: string;
}>();
</script>

<template>
    <div v-if="view === '3d'" id="hint">
        {{ t('LMB — rotate · scroll — zoom · RMB — pan · “Reset” fits the attractor in view') }}
    </div>
    <div id="fps">{{ fps }}</div>
    <p v-if="linkNotice" class="link-notice" role="status">
        {{ t(linkNotice) }}
    </p>
</template>
