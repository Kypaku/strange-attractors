export const POINT_VERTEX = `
attribute vec3 particleColor;
uniform float pointSize;
varying vec3 vColor;
void main() {
    vColor = particleColor;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = pointSize;
}`;

export const POINT_FRAGMENT = `
varying vec3 vColor;
uniform float pointWeight;
void main() {
    float distanceFromCenter = length(gl_PointCoord - vec2(0.5));
    float alpha = 1.0 - smoothstep(0.32, 0.5, distanceFromCenter);
    if (alpha <= 0.0) discard;
    gl_FragColor = vec4(vColor * pointWeight * alpha, pointWeight);
}`;

export const LINE_FRAGMENT = `
varying vec3 vColor;
uniform float pointWeight;
void main() {
    gl_FragColor = vec4(vColor * pointWeight, pointWeight);
}`;

export const STATS_VERTEX = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
}`;

export const STATS_FRAGMENT = `
uniform sampler2D densityTexture;
varying vec2 vUv;
void main() {
    vec3 color = texture2D(densityTexture, vUv).rgb;
    float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor = vec4(luminance, luminance, luminance, 1.0);
}`;

export const OUTPUT_VERTEX = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
}`;

export const OUTPUT_FRAGMENT = `
uniform sampler2D densityTexture;
uniform float reference;
uniform float brightness;
uniform vec3 background;
uniform vec2 inverseSize;
uniform float directOutput;
uniform float saturationLimit;
uniform float saturationLift;
varying vec2 vUv;
void main() {
    vec3 accumulated = texture2D(densityTexture, vUv).rgb;
    bool frameBorder = vUv.x < inverseSize.x * 2.0
        || vUv.x > 1.0 - inverseSize.x * 2.0
        || vUv.y < inverseSize.y * 2.0
        || vUv.y > 1.0 - inverseSize.y * 2.0;
    if (directOutput > 0.5) {
        vec3 direct = min(accumulated * max(brightness, 0.0), vec3(1.0));
        gl_FragColor = frameBorder
            ? vec4(0.0, 0.0, 0.0, 1.0)
            : vec4(background + direct, 1.0);
        #include <colorspace_fragment>
        return;
    }
    float luminance = max(dot(accumulated, vec3(0.2126, 0.7152, 0.0722)), 0.0000001);
    float amount = max(0.0, brightness) * luminance / max(reference * 0.85, 0.0000001);
    float mapped = pow(1.0 - exp(-amount * 1.15), 0.72);
    vec3 saturated = accumulated * (mapped / luminance);
    float minimum = min(min(accumulated.r, accumulated.g), accumulated.b);
    vec3 chroma = accumulated - vec3(minimum);
    float chromaPeak = max(max(chroma.r, chroma.g), chroma.b);
    vec3 pureHue = chromaPeak > 0.0000001
        ? chroma / chromaPeak
        : accumulated / max(luminance, 0.0000001);
    float maximum = max(max(saturated.r, saturated.g), saturated.b);
    float minimumValue = min(min(saturated.r, saturated.g), saturated.b);
    float currentSaturation = maximum > 0.0
        ? (maximum - minimumValue) / maximum
        : 0.0;
    float targetSaturation = min(saturationLimit, 1.0);
    float lift = saturationLift * clamp(
        (targetSaturation - currentSaturation)
            / max(1.0 - currentSaturation, 0.0000001),
        0.0,
        1.0
    );
    vec3 colourful = mix(saturated, pureHue * maximum, lift);
    vec3 exposed = colourful * pow(max(brightness, 0.01), 0.35);
    float ceiling = min(0.88, 0.82 + 0.06 * log2(max(brightness, 1.0)));
    vec3 limited = exposed * min(1.0, ceiling / max(max(exposed.r, exposed.g), exposed.b));
    gl_FragColor = frameBorder
        ? vec4(0.0, 0.0, 0.0, 1.0)
        : vec4(background + limited, 1.0);
    #include <colorspace_fragment>
}`;
