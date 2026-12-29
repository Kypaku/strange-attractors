import type {
    AttractorDefinition,
    ParameterSpec,
} from '../definitions';

export function defineSystem(
    definition: Omit<AttractorDefinition, 'parameters'>,
): AttractorDefinition {
    return {
        ...definition,
        parameters: Object.fromEntries(
            definition.spec.map((parameter) => [
                parameter.key,
                parameter.defaultValue,
            ]),
        ),
    };
}

export function parameter(
    key: string,
    label: string,
    min: number,
    max: number,
    step: number,
    defaultValue: number,
): ParameterSpec {
    return { key, label, min, max, step, defaultValue };
}
