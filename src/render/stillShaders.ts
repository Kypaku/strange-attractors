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
uniform float directOutput;
varying vec2 vUv;
void main() {
    vec3 accumulated = texture2D(densityTexture, vUv).rgb;
    if (directOutput > 0.5) {
        vec3 direct = min(accumulated * max(brightness, 0.0), vec3(1.0));
        gl_FragColor = vec4(background + direct, 1.0);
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
    vec3 colourful = mix(saturated, pureHue * mapped, 0.82);
    vec3 exposed = colourful * pow(max(brightness, 0.01), 0.35);
    float ceiling = min(0.88, 0.82 + 0.06 * log2(max(brightness, 1.0)));
    vec3 limited = exposed * min(1.0, ceiling / max(max(exposed.r, exposed.g), exposed.b));
    gl_FragColor = vec4(background + limited, 1.0);
    #include <colorspace_fragment>
}`;
