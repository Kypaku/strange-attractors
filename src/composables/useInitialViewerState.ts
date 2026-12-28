import { reactive, ref } from 'vue';
import type { AttractorKey } from '../attractors/definitions';
import type { PolynomialStart } from '../attractors/equation/polynomial';
import type {
    AttractorParameterValues,
    RenderAxes,
    TrajectoryMode,
    ViewerParameters,
    ViewerView,
    VisibleGraphs,
    VisibleProjections,
} from '../parameters/schema';

export function useInitialViewerState(initial: ViewerParameters) {
    return {
        attractor: ref<AttractorKey>(initial.attractor),
        attractorParameters: reactive<AttractorParameterValues>(
            initial.attractorParameters,
        ),
        dt: ref(initial.dt),
        speed: ref(initial.speed),
        maximumSpeed: ref(initial.maximumSpeed),
        particleCount: ref(initial.particleCount),
        tail: ref(initial.tail),
        autoRotate: ref(initial.autoRotate),
        coordinateGrid: ref(initial.coordinateGrid),
        singleColor: ref(initial.singleColor),
        customStart: ref<PolynomialStart>([...initial.customStart]),
        trajectory: ref<TrajectoryMode>(initial.trajectory),
        view: ref<ViewerView>(initial.view),
        graphs: ref<VisibleGraphs>([...initial.graphs]),
        projections: ref<VisibleProjections>(
            initial.projections.map(pair => [...pair]),
        ),
        customDimensions: ref(initial.customDimensions),
        renderAxes: ref<RenderAxes>([...initial.renderAxes]),
    };
}
