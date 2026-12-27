import type { Ref } from 'vue';

type ApplyValue<T> = (value: T) => boolean | void;

export function usePersistedUpdate<T>(
    target: Ref<T>,
    apply: ApplyValue<T>,
    persist: () => void,
): (value: T) => void {
    return (value: T) => {
        if (apply(value) === false) {
            return;
        }
        target.value = value;
        persist();
    };
}
