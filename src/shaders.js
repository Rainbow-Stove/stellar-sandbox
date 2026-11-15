import * as THREE from "three";

export const NOISE_GLSL = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.23, 0.37));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise3(vec3 x) {
  vec3 p = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(p + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(p + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(p + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(p + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(p + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(p + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(p + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(p + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm3(vec3 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 5; i++) {
    value += amplitude * noise3(p);
    p = p * 2.03 + vec3(7.3, 3.1, 11.7);
    amplitude *= 0.5;
  }
  return value;
}
`;

export const STAR_VERT = /* glsl */ `
varying vec3 vObj;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vObj = position;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vViewDir = cameraPosition - worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const STAR_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColor;
uniform vec3 uHot;
uniform float uTime;
uniform float uSeed;
uniform float uIntensity;

varying vec3 vObj;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

${NOISE_GLSL}

void main() {
  vec3 p = normalize(vObj);
  float n1 = fbm3(p * 3.15 + vec3(uSeed) + vec3(0.0, uTime * 0.028, 0.0));
  float n2 = fbm3(p * 9.5 - vec3(uSeed * 0.7) - vec3(0.0, uTime * 0.045, 0.0));
  float n3 = fbm3(p * 22.0 + vec3(uSeed * 1.9) + vec3(uTime * 0.018, 0.0, 0.0));

  float granulation = n1 * 0.67 + n2 * 0.39 + n3 * 0.12;
  float cells = smoothstep(0.37, 0.74, granulation);

  vec3 color = mix(uColor * 0.52, uHot, pow(cells, 1.45));
  color = mix(color, uHot, smoothstep(0.78, 0.98, n3 + n2 * 0.35) * 0.25);

  float spots = smoothstep(0.67, 0.79, fbm3(p * 5.2 + 24.0 + uSeed));
  color = mix(color, uColor * 0.23, spots * 0.24);

  float ndv = clamp(dot(normalize(vWorldNormal), normalize(vViewDir)), 0.0, 1.0);
  float limb = 0.58 + 0.7 * pow(ndv, 0.3);
  color *= limb;

  float rim = pow(1.0 - ndv, 2.6);
  color += uColor * rim * 0.3;
  color *= uIntensity;

  gl_FragColor = vec4(color, 1.0);
}
`;

export const BH_HORIZON_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColor;
uniform float uIntensity;

varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  float ndv = clamp(dot(normalize(vWorldNormal), normalize(vViewDir)), 0.0, 1.0);
  float rim = pow(1.0 - ndv, 7.0);
  vec3 color = uColor * rim * uIntensity;
  gl_FragColor = vec4(color, 1.0);
}
`;

export const PLANET_VERT = /* glsl */ `
varying vec3 vObj;
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;
varying vec3 vViewDir;

void main() {
  vObj = position;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPosition.xyz;
  vViewDir = cameraPosition - worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const PLANET_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform vec3 uColorD;
uniform vec3 uAtmo;
uniform float uSeed;
uniform float uTime;
uniform float uCloud;
uniform int uMode;
uniform int uLightCount;
uniform vec3 uLightPos[2];
uniform vec3 uLightColor[2];
uniform float uLightPower[2];

varying vec3 vObj;
varying vec3 vWorldNormal;
varying vec3 vWorldPosition;
varying vec3 vViewDir;

${NOISE_GLSL}

void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(vViewDir);
  vec3 seed = vec3(uSeed);

  float ndl0 = 0.0;
  vec3 light = vec3(0.045, 0.056, 0.088);
  vec3 specular = vec3(0.0);

  for (int i = 0; i < 2; i++) {
    if (i < uLightCount) {
      vec3 toLight = uLightPos[i] - vWorldPosition;
      float distanceToLight = length(toLight);
      vec3 L = toLight / max(distanceToLight, 0.0001);
      float ndl = max(dot(N, L), 0.0);
      if (i == 0) ndl0 = ndl;
      float falloff = 1.0 / (1.0 + distanceToLight * distanceToLight * 0.00034);
      float power = uLightPower[i] * falloff;
      light += uLightColor[i] * ndl * power;
      vec3 H = normalize(L + V);
      specular += uLightColor[i] * pow(max(dot(N, H), 0.0), 58.0) * power * 0.3;
    }
  }

  vec3 surface = vec3(0.4);
  float landMask = 0.0;
  float iceMask = 0.0;

  if (uMode == 0) {
    float continents = fbm3(p * 2.35 + seed);
    float detail = fbm3(p * 6.6 + seed * 2.7);
    float continentField = continents + detail * 0.16;
    landMask = smoothstep(0.475, 0.565, continentField);

    vec3 ocean = mix(uColorA * 0.5, uColorB, smoothstep(0.34, 0.62, continents));
    float elevation = smoothstep(0.52, 0.82, continentField);
    vec3 land = mix(uColorC, uColorD, elevation);
    land = mix(land, uColorD * 1.18, smoothstep(0.37, 0.72, detail) * 0.28);
    surface = mix(ocean, land, landMask);

    iceMask = smoothstep(0.69, 0.86, abs(p.y) + 0.055 * fbm3(p * 8.0 + seed * 4.0));
    surface = mix(surface, vec3(0.74, 0.87, 0.98), iceMask);

    float clouds = smoothstep(0.54, 0.74, fbm3(p * 3.1 + seed * 5.0 + vec3(uTime * 0.004, 0.0, 0.0)));
    clouds *= uCloud;
    surface = mix(surface, vec3(0.88, 0.94, 1.0), clouds * 0.5);
    specular *= (1.0 - landMask) * (1.0 - iceMask) * 0.55;
  } else if (uMode == 1) {
    vec3 warpVec = vec3(p.x * 1.5, p.y * 3.2, p.z * 1.5);
    float warp = fbm3(warpVec + seed);
    float bands = sin(p.y * 19.0 + warp * 5.6 + uTime * 0.012);
    float fine = fbm3(vec3(p.x * 3.0, p.y * 27.0, p.z * 3.0) + seed * 3.0);
    float storm = fbm3(vec3(p.x * 5.0 + sin(p.y * 10.0) * 1.4, p.y * 9.0, p.z * 5.0) + seed);
    float field = bands * 0.44 + fine * 0.31 + storm * 0.25;
    surface = mix(uColorA, uColorB, smoothstep(-0.2, 0.72, field));
    surface = mix(surface, uColorC, smoothstep(0.56, 0.9, storm) * 0.52);
    float upperHaze = smoothstep(0.58, 0.95, p.y) * 0.18;
    surface = mix(surface, uColorD, upperHaze);
    specular *= 0.08;
  } else {
    float coarse = fbm3(p * 4.6 + seed);
    float grit = fbm3(p * 18.0 + seed * 4.7);
    surface = mix(uColorB, uColorA, smoothstep(0.22, 0.76, coarse));
    surface = mix(surface, uColorC, smoothstep(0.45, 0.82, grit) * 0.38);
    surface *= 0.82;
    specular *= 0.03;
  }

  vec3 color = surface * light + specular;

  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.2);
  float atmosphere = uAtmo.r + uAtmo.g + uAtmo.b;
  if (atmosphere > 0.001) {
    vec3 keyDirection = normalize(uLightPos[0] - vWorldPosition);
    float rimLight = 0.18 + max(dot(N, keyDirection), 0.0) * 0.82;
    color += uAtmo * rim * rimLight * (uMode == 0 ? 0.62 : 0.36);
  }

  color = max(color, vec3(0.0));
  gl_FragColor = vec4(color, 1.0);
}
`;

export const ATMO_VERT = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vViewDir = cameraPosition - worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const ATMO_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColor;
uniform float uStrength;

varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  float ndv = clamp(dot(normalize(vWorldNormal), normalize(vViewDir)), 0.0, 1.0);
  float rim = pow(1.0 - ndv, 2.35);
  gl_FragColor = vec4(uColor, rim * uStrength);
}
`;

export const RING_VERT = /* glsl */ `
varying vec2 vPlane;
varying vec3 vNormalW;
varying vec3 vViewDir;

void main() {
  vPlane = position.xy;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vViewDir = cameraPosition - worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const RING_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uInner;
uniform float uOuter;
uniform float uSeed;
uniform float uOpacity;

varying vec2 vPlane;

${NOISE_GLSL}

void main() {
  float radius = length(vPlane);
  float t = clamp((radius - uInner) / max(uOuter - uInner, 0.001), 0.0, 1.0);
  float angle = atan(vPlane.y, vPlane.x);
  float bands = sin(radius * 58.0 + fbm3(vec3(cos(angle), sin(angle), 0.0) * 4.0 + uSeed) * 4.0);
  float fine = fbm3(vec3(cos(angle) * 2.0, sin(angle) * 2.0, radius * 18.0) + uSeed);
  float alpha = smoothstep(0.0, 0.055, t) * (1.0 - smoothstep(0.87, 1.0, t));
  alpha *= 0.36 + 0.5 * (bands * 0.5 + 0.5) + fine * 0.2;
  alpha *= uOpacity;
  vec3 color = mix(uColorA, uColorB, smoothstep(-0.5, 0.8, bands + fine * 0.6));
  color *= 0.8 + 0.45 * fine;
  gl_FragColor = vec4(color, alpha);
}
`;

export const DISK_VERT = /* glsl */ `
varying vec2 vPlane;
varying vec3 vWorldPosition;

void main() {
  vPlane = position.xy;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPosition = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const DISK_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uSeed;
uniform float uInner;
uniform float uOuter;
uniform float uFrontOnly;
uniform vec3 uCenter;

varying vec2 vPlane;
varying vec3 vWorldPosition;

${NOISE_GLSL}

void main() {
  if (uFrontOnly > 0.5) {
    if (dot(vWorldPosition - uCenter, cameraPosition - uCenter) <= 0.0) discard;
  }

  float radius = length(vPlane);
  float t = clamp((radius - uInner) / max(uOuter - uInner, 0.001), 0.0, 1.0);
  float angle = atan(vPlane.y, vPlane.x);

  float angularSpeed = 1.5 / (0.35 + t * 2.4);
  float spin = uTime * angularSpeed;
  float a = angle + spin;
  float swirl = fbm3(vec3(cos(a) * radius * 1.15, sin(a) * radius * 1.15, radius * 2.1 + uSeed));
  float fine = fbm3(vec3(cos(a * 1.6) * radius * 3.4, sin(a * 1.6) * radius * 3.4, radius * 5.0));
  float density = smoothstep(0.0, 0.035, t) * (1.0 - smoothstep(0.58, 1.0, t));
  density *= 0.44 + 0.66 * swirl + 0.28 * fine;
  density = max(density, 0.0);

  float hot = pow(1.0 - t, 2.8);
  vec3 color = mix(vec3(0.55, 0.045, 0.006), vec3(1.0, 0.31, 0.035), smoothstep(0.0, 0.55, t));
  color = mix(color, vec3(1.0, 0.78, 0.4), hot * 0.95);
  float doppler = 0.5 + 0.9 * pow(max(cos(angle - 2.1), 0.0), 2.5);
  color *= density * doppler * (0.85 + hot * 2.2) * 1.3;

  float alpha = clamp(density * 0.92, 0.0, 1.0);
  gl_FragColor = vec4(color, alpha);
}
`;

export const BEAM_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColor;
uniform float uTime;
uniform float uIntensity;

varying float vHeight;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  float ndv = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
  float edge = pow(1.0 - ndv, 1.2);
  float lengthFade = smoothstep(0.0, 0.16, vHeight) * (1.0 - smoothstep(0.48, 1.0, vHeight));
  float pulse = 0.78 + 0.22 * sin(uTime * 3.0 - vHeight * 12.0);
  float alpha = lengthFade * (0.12 + edge * 0.18) * pulse * uIntensity;
  gl_FragColor = vec4(uColor * (1.0 + edge * 0.55), alpha);
}
`;

export const BEAM_VERT = /* glsl */ `
varying float vHeight;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vHeight = uv.y;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vViewDir = cameraPosition - worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const DUST_VERT = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;

attribute float aSize;
attribute vec3 aColor;
attribute float aSeed;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float twinkle = 0.66 + 0.34 * sin(uTime * 1.6 + aSeed * 31.4159);
  gl_PointSize = clamp(aSize * (320.0 / max(-mvPosition.z, 0.1)) * uPixelRatio, 0.7, 11.0);
  vColor = aColor;
  vAlpha = twinkle * (0.36 + 0.64 * clamp(11.0 - gl_PointSize, 0.0, 11.0) / 11.0);
}
`;

export const DUST_FRAG = /* glsl */ `
precision highp float;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float distanceToCenter = length(uv);
  if (distanceToCenter > 0.5) discard;
  float core = smoothstep(0.5, 0.02, distanceToCenter);
  float glow = smoothstep(0.5, 0.12, distanceToCenter) * 0.35;
  float alpha = clamp(core * core + glow, 0.0, 1.0) * vAlpha;
  gl_FragColor = vec4(vColor * 1.12, alpha);
}
`;

export const STARFIELD_VERT = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;

attribute float aSize;
attribute vec3 aColor;
attribute float aPhase;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float twinkle = 0.72 + 0.28 * sin(uTime * (0.45 + aPhase * 0.7) + aPhase * 18.0);
  gl_PointSize = aSize * uPixelRatio * (0.9 + twinkle * 0.22);
  vColor = aColor;
  vAlpha = 0.24 + twinkle * 0.64;
}
`;

export const STARFIELD_FRAG = /* glsl */ `
precision highp float;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float core = smoothstep(0.5, 0.05, d);
  float alpha = core * vAlpha;
  gl_FragColor = vec4(vColor * (0.34 + core * 0.82), alpha);
}
`;

export const SKY_VERT = /* glsl */ `
varying vec3 vDirection;

void main() {
  vDirection = normalize(position);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const SKY_FRAG = /* glsl */ `
precision highp float;

varying vec3 vDirection;

${NOISE_GLSL}

void main() {
  vec3 d = normalize(vDirection);
  float n1 = fbm3(d * 2.1 + vec3(8.4, 1.3, 5.2));
  float n2 = fbm3(d * 4.6 + vec3(-3.1, 7.8, 2.4));
  float n3 = fbm3(d * 8.2 + vec3(1.7, -4.4, 9.1));

  vec3 bandNormal = normalize(vec3(0.38, 0.79, 0.24));
  float bandCoord = dot(d, bandNormal) + 0.08;
  float band = exp(-pow(bandCoord * 2.35, 2.0));

  vec3 base = mix(vec3(0.0015, 0.0024, 0.0065), vec3(0.0055, 0.009, 0.022), smoothstep(0.2, 0.85, n1));
  vec3 color = base;
  color += vec3(0.026, 0.045, 0.088) * pow(n1, 2.7) * (0.55 + band * 0.9);
  color += vec3(0.062, 0.022, 0.094) * pow(n2, 3.8) * (0.35 + band * 0.9);
  color += vec3(0.015, 0.05, 0.075) * pow(n3, 4.5) * 0.5;
  color += band * vec3(0.012, 0.026, 0.052) * (0.45 + n2 * 0.8);

  gl_FragColor = vec4(color, 1.0);
}
`;

export const TRAIL_VERT = /* glsl */ `
attribute float aAlpha;
uniform float uPixelRatio;

varying float vAlpha;

void main() {
  vAlpha = aAlpha;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const TRAIL_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColor;
uniform float uOpacity;

varying float vAlpha;

void main() {
  gl_FragColor = vec4(uColor, vAlpha * uOpacity);
}
`;

export const makeStarMaterial = (palette, seed) => {
  const color = new THREE.Color(palette.color);
  const hot = new THREE.Color(palette.hot);
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uHot: { value: hot },
      uTime: { value: 0 },
      uSeed: { value: seed },
      uIntensity: { value: 1.38 },
    },
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    depthWrite: true,
  });
};

export const makePlanetMaterial = (options) => {
  const {
    mode,
    colors,
    seed,
    cloud = 0.55,
    atmo,
  } = options;

  const toLinear = (hex) => new THREE.Color(hex);

  return new THREE.ShaderMaterial({
    uniforms: {
      uColorA: { value: toLinear(colors[0]) },
      uColorB: { value: toLinear(colors[1]) },
      uColorC: { value: toLinear(colors[2]) },
      uColorD: { value: toLinear(colors[3]) },
      uAtmo: { value: toLinear(atmo) },
      uSeed: { value: seed },
      uTime: { value: 0 },
      uCloud: { value: cloud },
      uMode: { value: mode },
      uLightCount: { value: 0 },
      uLightPos: { value: [new THREE.Vector3(), new THREE.Vector3()] },
      uLightColor: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
      uLightPower: { value: [1.0, 0.0] },
    },
    vertexShader: PLANET_VERT,
    fragmentShader: PLANET_FRAG,
  });
};

export const makeAtmosphereMaterial = (hex, strength = 0.55) => {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uStrength: { value: strength },
    },
    vertexShader: ATMO_VERT,
    fragmentShader: ATMO_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
};

export const makeRingMaterial = (options) => {
  const { inner, outer, seed, colors, opacity = 0.62 } = options;
  return new THREE.ShaderMaterial({
    uniforms: {
      uColorA: { value: new THREE.Color(colors[0]) },
      uColorB: { value: new THREE.Color(colors[1]) },
      uInner: { value: inner },
      uOuter: { value: outer },
      uSeed: { value: seed },
      uOpacity: { value: opacity },
    },
    vertexShader: RING_VERT,
    fragmentShader: RING_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
};

export const makeDiskMaterial = (inner, outer, seed) => {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uInner: { value: inner },
      uOuter: { value: outer },
      uFrontOnly: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
    },
    vertexShader: DISK_VERT,
    fragmentShader: DISK_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
};

export const makeDiskFrontMaterial = (inner, outer, seed) => {
  const material = makeDiskMaterial(inner, outer, seed);
  material.uniforms.uFrontOnly.value = 1;
  material.depthTest = false;
  material.stencilTest = true;
  material.stencilWrite = true;
  material.stencilRef = 1;
  material.stencilFunc = THREE.EqualStencilFunc;
  material.stencilFail = THREE.KeepStencilOp;
  material.stencilZFail = THREE.KeepStencilOp;
  material.stencilZPass = THREE.KeepStencilOp;
  return material;
};

export const makeHorizonMaterial = (hex) => {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uIntensity: { value: 1.1 },
    },
    vertexShader: STAR_VERT,
    fragmentShader: BH_HORIZON_FRAG,
  });
};

export const makeBeamMaterial = (hex) => {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
};

export const makeDustMaterial = (pixelRatio) => {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: DUST_VERT,
    fragmentShader: DUST_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
};

export const makeStarfieldMaterial = (pixelRatio) => {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: STARFIELD_VERT,
    fragmentShader: STARFIELD_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
};

export const makeTrailMaterial = (hex) => {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uOpacity: { value: 0.68 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: TRAIL_VERT,
    fragmentShader: TRAIL_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
};
