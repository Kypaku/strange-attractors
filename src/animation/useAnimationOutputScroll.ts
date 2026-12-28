import { nextTick, ref, watch } from 'vue';
import type { Ref } from 'vue';
import type { AnimationVideo } from './types';

export function useAnimationOutputScroll(result: Ref<AnimationVideo | null>) {
    const outputColumn = ref<HTMLElement | null>(null);
    watch(result, async value => {
        if (!value) return;
        await nextTick();
        outputColumn.value?.scrollIntoView({ block: 'nearest' });
    });
    return outputColumn;
}
