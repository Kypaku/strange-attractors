import {
    onBeforeUnmount,
    onMounted,
    ref,
    watch,
} from 'vue';
import {
    parametersFromAddress,
    parametersToAddress,
} from '../../parameters/address';
import type { ViewerParameters } from '../../parameters/schema';

interface InitialAddress {
    parameters: ViewerParameters;
    fromAddress: boolean;
    notice: string;
}

type ApplyParameters = (
    parameters: ViewerParameters,
    onResult?: (success: boolean) => void,
    persist?: boolean,
) => void;

export function initialAddressState(
    hash: string,
    stored: ViewerParameters,
): InitialAddress {
    const result = parametersFromAddress(hash);
    if (result.kind === 'parameters') {
        return {
            parameters: result.parameters,
            fromAddress: true,
            notice: '',
        };
    }
    const notice = result.kind === 'unsupported'
        ? 'The link version is not supported.'
        : result.kind === 'invalid'
            ? 'The link could not be loaded.'
            : '';
    return { parameters: stored, fromAddress: false, notice };
}

export function useAddressShare(
    snapshot: () => ViewerParameters,
    apply: ApplyParameters,
    initialNotice: string,
) {
    const notice = ref(initialNotice);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastUpdate = 0;

    function currentLink(): string {
        return `${window.location.origin}${window.location.pathname}`
            + `${window.location.search}#${parametersToAddress(snapshot())}`;
    }

    function flush(): string {
        if (timer) {
            clearTimeout(timer);
            timer = undefined;
        }
        const hash = parametersToAddress(snapshot());
        window.history.replaceState(
            window.history.state,
            '',
            `${window.location.pathname}${window.location.search}#${hash}`,
        );
        lastUpdate = Date.now();
        return currentLink();
    }

    function schedule(): void {
        const elapsed = Date.now() - lastUpdate;
        if (elapsed >= 250) {
            flush();
            return;
        }
        if (!timer) timer = setTimeout(flush, 250 - elapsed);
    }

    function applyHash(): void {
        const result = parametersFromAddress(window.location.hash);
        if (result.kind === 'parameters') {
            apply(result.parameters, (success) => {
                notice.value = success ? '' : 'The link could not be loaded.';
                if (success) flush();
            }, false);
            return;
        }
        notice.value = result.kind === 'unsupported'
            ? 'The link version is not supported.'
            : result.kind === 'invalid'
                ? 'The link could not be loaded.'
                : '';
    }

    watch(snapshot, schedule, { deep: true });
    onMounted(() => {
        window.addEventListener('hashchange', applyHash);
        flush();
    });
    onBeforeUnmount(() => {
        window.removeEventListener('hashchange', applyHash);
        if (timer) clearTimeout(timer);
    });
    return { notice, getLink: flush };
}
