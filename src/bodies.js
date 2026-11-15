import * as THREE from "three";
import { TYPES, STAR_COLORS, BH_RADIUS_PER_MASS } from "./config.js";
import {
  makeStarMaterial,
  makePlanetMaterial,
  makeAtmosphereMaterial,
  makeRingMaterial,
  makeDiskMaterial,
  makeHorizonMaterial,
  makeBeamMaterial,
} from "./shaders.js";
import { createGlowTexture, createFlareTexture } from "./textures.js";

const glowTexture = createGlowTexture();
const flareTexture = createFlareTexture();

const unitSphere = new THREE.SphereGeometry(1, 56, 36);
const pickSphere = new THREE.SphereGeometry(1, 16, 10);
const planetRingGeometry = new THREE.RingGeometry(1.42, 2.3, 160, 1);
const diskGeometry = new THREE.RingGeometry(1.045, 7.8, 180, 1);
const photonRingGeometry = new THREE.TorusGeometry(1.07, 0.02, 8, 128);

const beamGeometry = new THREE.ConeGeometry(1, 1, 28, 1, true);
beamGeometry.rotateX(Math.PI);
beamGeometry.translate(0, 0.5, 0);

const pickMaterial = new THREE.MeshBasicMaterial({
  transparent: true,
  opacity: 0,
  depthWrite: false,
  colorWrite: false,
});

let nextId = 1;

export const seededRandom = (seed) => {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = t;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
};

const TERRESTRIAL_VARIANTS = [
  {
    key: "earth",
    colors: ["#062841", "#0d5f86", "#4f7c42", "#b8a47b"],
    atmo: "#69c8ff",
    cloud: 0.66,
  },
  {
    key: "ocean",
    colors: ["#041b33", "#0b5d8c", "#3e704c", "#d3c69a"],
    atmo: "#7ed8ff",
    cloud: 0.5,
  },
  {
    key: "desert",
    colors: ["#35170c", "#7c3417", "#b47743", "#e2c188"],
    atmo: "#ff9b5e",
    cloud: 0.14,
  },
  {
    key: "ice",
    colors: ["#0a2238", "#2a6a8a", "#9fc8dc", "#f2fbff"],
    atmo: "#a9e4ff",
    cloud: 0.38,
  },
  {
    key: "volcanic",
    colors: ["#170a09", "#4c1210", "#7f3521", "#db8446"],
    atmo: "#ff6a3d",
    cloud: 0.08,
  },
  {
    key: "toxic",
    colors: ["#18220f", "#3f4f19", "#788c3d", "#cdd77e"],
    atmo: "#c4ff82",
    cloud: 0.58,
  },
];

const GAS_VARIANTS = [
  {
    key: "jupiter",
    colors: ["#b5865d", "#ead6b2", "#c47549", "#f3e4ca"],
    atmo: "#ffc994",
    ring: false,
  },
  {
    key: "saturn",
    colors: ["#b79a68", "#ead9a9", "#9a7a4b", "#f4e8c7"],
    atmo: "#ffe0a7",
    ring: true,
    ringColors: ["#d8c39b", "#f0e0bd"],
  },
  {
    key: "neptune",
    colors: ["#18447a", "#397bb8", "#71add8", "#d3eaff"],
    atmo: "#79c8ff",
    ring: false,
  },
  {
    key: "amber",
    colors: ["#7e4c27", "#d39d52", "#66391a", "#f0d39b"],
    atmo: "#ffb45e",
    ring: false,
  },
  {
    key: "rose",
    colors: ["#74304a", "#c57a93", "#542238", "#f1c9d6"],
    atmo: "#ff9dbb",
    ring: false,
  },
  {
    key: "teal",
    colors: ["#12484d", "#3d877f", "#1e5b5e", "#c4e9df"],
    atmo: "#8ff1e2",
    ring: true,
    ringColors: ["#7cb3b0", "#c9e5df"],
  },
];

const ASTEROID_PALETTES = [
  ["#8f8174", "#5d5349", "#b7a795"],
  ["#9a7b63", "#574334", "#c2a589"],
  ["#7d7a72", "#4c4b47", "#aaa69a"],
  ["#8b6b58", "#563f34", "#b9947a"],
];

const createAsteroidGeometry = (seed) => {
  const geometry = new THREE.IcosahedronGeometry(1, 3);
  const position = geometry.attributes.position;
  const vector = new THREE.Vector3();
  const random = seededRandom(seed);
  const phaseA = random() * Math.PI * 2;
  const phaseB = random() * Math.PI * 2;

  for (let i = 0; i < position.count; i += 1) {
    vector.fromBufferAttribute(position, i);
    const noise =
      Math.sin(vector.x * 4.7 + phaseA) * 0.07 +
      Math.sin(vector.y * 6.1 + phaseB) * 0.055 +
      Math.sin(vector.z * 8.3 + phaseA * 0.7) * 0.04;
    vector.multiplyScalar(1 + noise);
    position.setXYZ(i, vector.x, vector.y, vector.z);
  }

  geometry.computeVertexNormals();
  return geometry;
};

const variantFor = (list, seed, explicitKey) => {
  if (explicitKey) {
    return list.find((variant) => variant.key === explicitKey) ?? list[0];
  }
  return list[Math.floor(seededRandom(seed)() * list.length) % list.length];
};

const addGlow = (group, hex, texture, opacity, scale) => {
  const material = new THREE.SpriteMaterial({
    map: texture,
    color: new THREE.Color(hex),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.setScalar(scale);
  group.add(sprite);
  return sprite;
};

const createPick = (body, radius) => {
  const mesh = new THREE.Mesh(pickSphere, pickMaterial);
  mesh.scale.setScalar(Math.max(radius * 1.45, 0.5));
  mesh.renderOrder = 1;
  mesh.userData.body = body;
  body.group.add(mesh);
  return mesh;
};

const buildStar = (body, palette) => {
  const { group, radius } = body;
  const material = makeStarMaterial(palette, body.seed);
  body.mesh = new THREE.Mesh(unitSphere, material);
  body.mesh.scale.setScalar(radius);
  group.add(body.mesh);

  const outerGlow = addGlow(group, palette.glow, glowTexture, 0.32, Math.min(radius * 4, 18));
  const flare = addGlow(group, palette.hot, flareTexture, 0.22, Math.min(radius * 2.6, 11));
  body.glows = [
    { sprite: outerGlow, baseScale: 4, baseOpacity: 0.32, pulse: 0.018, cap: 28 },
    { sprite: flare, baseScale: 2.6, baseOpacity: 0.22, pulse: 0.012, cap: 16 },
  ];
  body.spinSpeed = 0.018 + (body.seed % 11) * 0.0015;
  body.kind = "luminous";
};

const buildWhiteDwarf = (body) => {
  const { group, radius } = body;
  const palette = {
    color: "#e8f5ff",
    hot: "#ffffff",
    glow: "#9ed5ff",
  };
  const material = makeStarMaterial(palette, body.seed);
  material.uniforms.uIntensity.value = 1.28;
  body.mesh = new THREE.Mesh(unitSphere, material);
  body.mesh.scale.setScalar(radius);
  group.add(body.mesh);

  const outerGlow = addGlow(group, "#a9d9ff", glowTexture, 0.46, radius * 6.6);
  const flare = addGlow(group, "#eaf7ff", flareTexture, 0.36, radius * 4.6);
  body.glows = [
    { sprite: outerGlow, baseScale: 6.6, baseOpacity: 0.46, pulse: 0.02, cap: 7.5 },
    { sprite: flare, baseScale: 4.6, baseOpacity: 0.36, pulse: 0.01, cap: 5.5 },
  ];
  body.spinSpeed = 0.03;
  body.kind = "luminous";
  body.lightColor = new THREE.Color("#cbe7ff");
  body.lightPower = 0.52 * Math.pow(body.mass / 180, 0.3);
};

const buildNeutron = (body) => {
  const { group, radius } = body;
  const palette = {
    color: "#dff7ff",
    hot: "#ffffff",
    glow: "#7fd4ff",
  };
  const material = makeStarMaterial(palette, body.seed);
  material.uniforms.uIntensity.value = 1.46;
  body.mesh = new THREE.Mesh(unitSphere, material);
  body.mesh.scale.setScalar(radius);
  group.add(body.mesh);

  const outerGlow = addGlow(group, "#6fc8ff", glowTexture, 0.5, radius * 11.5);
  const flare = addGlow(group, "#e5f8ff", flareTexture, 0.44, radius * 7.8);
  body.glows = [
    { sprite: outerGlow, baseScale: 11.5, baseOpacity: 0.5, pulse: 0.045, cap: 8.5 },
    { sprite: flare, baseScale: 7.8, baseOpacity: 0.44, pulse: 0.025, cap: 6.5 },
  ];

  const beamPivot = new THREE.Group();
  beamPivot.rotation.z = 0.34;
  group.add(beamPivot);
  body.beamPivot = beamPivot;
  body.beams = [];

  const beamLength = Math.max(radius * 24, 8.2);
  for (let i = 0; i < 2; i += 1) {
    const beamMaterial = makeBeamMaterial("#9ddeff");
    beamMaterial.uniforms.uIntensity.value = 0.68;
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.scale.set(radius * 0.95, beamLength, radius * 0.95);
    beam.rotation.z = i === 0 ? 0 : Math.PI;
    beam.renderOrder = 2;
    beamPivot.add(beam);
    body.beams.push(beam);
  }

  body.beamLength = beamLength;
  body.spinSpeed = 0.06;
  body.kind = "luminous";
  body.lightColor = new THREE.Color("#bfe8ff");
  body.lightPower = 0.24 * Math.pow(body.mass / 220, 0.3);
};

const buildBlackHole = (body) => {
  const { group, radius } = body;
  const horizonMaterial = makeHorizonMaterial("#ff9f63");
  horizonMaterial.uniforms.uIntensity.value = 1.65;
  body.mesh = new THREE.Mesh(unitSphere, horizonMaterial);
  body.mesh.scale.setScalar(radius);
  group.add(body.mesh);

  const diskPivot = new THREE.Group();
  diskPivot.rotation.z = 0.26;
  diskPivot.rotation.x = 0.08;
  group.add(diskPivot);

  const diskMaterial = makeDiskMaterial(1.045, 7.8, body.seed);
  const disk = new THREE.Mesh(diskGeometry, diskMaterial);
  disk.rotation.x = -Math.PI / 2;
  disk.scale.setScalar(radius);
  disk.renderOrder = 3;
  diskPivot.add(disk);
  body.disk = disk;

  const photonMaterial = new THREE.MeshBasicMaterial({
    color: "#ffb27b",
    transparent: true,
    opacity: 0.7,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const photonRing = new THREE.Mesh(photonRingGeometry, photonMaterial);
  photonRing.rotation.x = -Math.PI / 2;
  photonRing.scale.setScalar(radius);
  photonRing.renderOrder = 4;
  diskPivot.add(photonRing);
  body.photonRing = photonRing;

  const halo = addGlow(group, "#ff8a44", glowTexture, 0.28, Math.min(radius * 13.5, 12));
  const lens = addGlow(group, "#ffd2a4", glowTexture, 0.2, Math.min(radius * 5.2, 7));
  body.glows = [
    { sprite: halo, baseScale: 13.5, baseOpacity: 0.28, pulse: 0.02, cap: 12 },
    { sprite: lens, baseScale: 5.2, baseOpacity: 0.2, pulse: 0.01, cap: 7 },
  ];
  body.spinSpeed = 0;
  body.kind = "blackHole";
};

const buildPlanet = (body, variant) => {
  const { group, radius, type } = body;
  const mode = type === "terrestrial" ? 0 : type === "gas" ? 1 : 2;
  let colors;
  let atmo;
  let cloud;
  let ring = null;

  if (type === "terrestrial") {
    const picked = variantFor(TERRESTRIAL_VARIANTS, body.seed, variant);
    colors = picked.colors;
    atmo = picked.atmo;
    cloud = picked.cloud;
    body.variant = picked.key;
  } else if (type === "gas") {
    const picked = variantFor(GAS_VARIANTS, body.seed, variant);
    colors = picked.colors;
    atmo = picked.atmo;
    cloud = 0;
    body.variant = picked.key;
    if (picked.ring) ring = picked.ringColors ?? ["#cbb894", "#efe1c2"];
  } else {
    const palette = ASTEROID_PALETTES[Math.floor(seededRandom(body.seed)() * ASTEROID_PALETTES.length)];
    colors = [palette[0], palette[1], palette[2], palette[0]];
    atmo = "#000000";
    cloud = 0;
    body.variant = "rock";
    body.asteroidGeometry = createAsteroidGeometry(body.seed);
    body.mesh = new THREE.Mesh(body.asteroidGeometry, null);
  }

  const material = makePlanetMaterial({
    mode,
    colors,
    seed: body.seed,
    cloud,
    atmo,
  });
  const geometry = type === "asteroid" ? body.asteroidGeometry : unitSphere;
  if (!body.mesh) body.mesh = new THREE.Mesh(geometry, material);
  else body.mesh.material = material;
  body.mesh.scale.setScalar(radius);
  body.mesh.rotation.z = type === "asteroid" ? 0.3 : (body.seed % 17) * 0.018 - 0.15;
  group.add(body.mesh);

  if (type !== "asteroid") {
    const atmosphere = new THREE.Mesh(
      unitSphere,
      makeAtmosphereMaterial(atmo, type === "terrestrial" ? 0.62 : 0.4)
    );
    atmosphere.scale.setScalar(radius * 1.055);
    atmosphere.renderOrder = 2;
    group.add(atmosphere);
    body.atmosphere = atmosphere;
  }

  if (ring) {
    const ringPivot = new THREE.Group();
    ringPivot.rotation.z = 0.34;
    group.add(ringPivot);
    const ringMaterial = makeRingMaterial({
      inner: 1.42,
      outer: 2.3,
      seed: body.seed + 11,
      colors: ring,
      opacity: type === "gas" ? 0.74 : 0.5,
    });
    const ringMesh = new THREE.Mesh(planetRingGeometry, ringMaterial);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.scale.setScalar(radius);
    ringMesh.renderOrder = 2;
    ringPivot.add(ringMesh);
    body.ring = ringMesh;
  }

  body.spinSpeed = type === "asteroid" ? 0.18 + (body.seed % 10) * 0.012 : 0.04 + (body.seed % 7) * 0.005;
  body.kind = "planet";
};

export const createBody = (options) => {
  const type = options.type;
  const preset = TYPES[type];
  let mass = options.mass ?? preset.mass[2];
  let radius;
  if (type === "blackHole") {
    radius = mass * BH_RADIUS_PER_MASS;
  } else {
    radius = options.radius ?? preset.radius[2];
  }

  const seed = options.seed ?? Math.random() * 10000;
  const body = {
    id: nextId++,
    type,
    seed,
    mass,
    radius,
    starColor: options.starColor ?? "yellow",
    position: options.position ? options.position.clone() : new THREE.Vector3(),
    velocity: options.velocity ? options.velocity.clone() : new THREE.Vector3(),
    accel: new THREE.Vector3(),
    group: new THREE.Group(),
    glows: [],
    trailColor: preset.trail,
    accent: preset.accent,
    accentRgb: preset.rgb,
    lightColor: null,
    lightPower: 0,
    alive: true,
    pickScale: Math.max(radius * 1.45, 0.5),
  };
  body.group.position.copy(body.position);
  body.group.userData.body = body;

  if (type === "star") {
    const palette = STAR_COLORS[body.starColor] ?? STAR_COLORS.yellow;
    buildStar(body, palette);
    body.lightColor = new THREE.Color(palette.color);
    body.accent = palette.color;
    body.accentRgb = palette.rgb;
    body.trailColor = palette.glow;
    updateStarLuminosity(body);
  } else if (type === "whiteDwarf") {
    buildWhiteDwarf(body);
  } else if (type === "neutron") {
    buildNeutron(body);
  } else if (type === "blackHole") {
    buildBlackHole(body);
  } else {
    buildPlanet(body, options.variant);
  }

  body.pick = createPick(body, radius);
  body.pickScale = body.pick.scale.x;
  return body;
};

const updateStarLuminosity = (body) => {
  const palette = STAR_COLORS[body.starColor] ?? STAR_COLORS.yellow;
  const colorPower = {
    red: 0.72,
    orange: 0.9,
    yellow: 1,
    blue: 1.2,
    white: 1.25,
  }[body.starColor] ?? 1;
  body.lightPower = 1.75 * Math.pow(body.mass / 320, 0.36) * colorPower;
  body.lightColor = new THREE.Color(palette.color);
  if (body.mesh?.material?.uniforms?.uIntensity) {
    body.mesh.material.uniforms.uIntensity.value = 0.78 * colorPower + 0.08;
  }
};

export const applyBodyRadius = (body, radius) => {
  const preset = TYPES[body.type];
  const clamped = THREE.MathUtils.clamp(radius, preset.radius[0], preset.radius[1]);
  body.radius = clamped;
  body.mesh?.scale.setScalar(clamped);

  if (body.atmosphere) body.atmosphere.scale.setScalar(clamped * 1.055);
  if (body.ring) body.ring.scale.setScalar(clamped);
  if (body.disk) body.disk.scale.setScalar(clamped);
  if (body.photonRing) body.photonRing.scale.setScalar(clamped);

  for (const glow of body.glows) {
    const scale = glow.cap ? Math.min(clamped * glow.baseScale, glow.cap) : clamped * glow.baseScale;
    glow.sprite.scale.setScalar(scale);
  }

  if (body.beams) {
    const beamLength = Math.max(clamped * 24, 8.2);
    body.beamLength = beamLength;
    for (const beam of body.beams) {
      beam.scale.set(clamped * 0.95, beamLength, clamped * 0.95);
    }
  }

  body.pickScale = Math.max(clamped * 1.45, 0.5);
  if (body.pick) body.pick.scale.setScalar(body.pickScale);
  return clamped;
};

export const applyBodyMass = (body, mass) => {
  const preset = TYPES[body.type];
  const clamped = THREE.MathUtils.clamp(mass, preset.mass[0], preset.mass[1]);
  body.mass = clamped;

  if (body.type === "blackHole") {
    applyBodyRadius(body, clamped * BH_RADIUS_PER_MASS);
  }

  if (body.type === "star") {
    updateStarLuminosity(body);
    if (body.mesh?.material?.uniforms?.uSeed) {
      body.mesh.material.uniforms.uSeed.value = body.seed;
    }
  } else if (body.type === "whiteDwarf") {
    body.lightPower = 0.52 * Math.pow(body.mass / 180, 0.3);
  } else if (body.type === "neutron") {
    body.lightPower = 0.24 * Math.pow(body.mass / 220, 0.3);
  }
  return clamped;
};

export const applyStarColor = (body, colorKey) => {
  if (body.type !== "star") return;
  const palette = STAR_COLORS[colorKey] ?? STAR_COLORS.yellow;
  body.starColor = colorKey;
  body.accent = palette.color;
  body.accentRgb = palette.rgb;
  body.trailColor = palette.glow;

  if (body.mesh?.material?.uniforms) {
    body.mesh.material.uniforms.uColor.value.set(palette.color);
    body.mesh.material.uniforms.uHot.value.set(palette.hot);
  }

  if (body.glows[0]) {
    body.glows[0].sprite.material.color.set(palette.glow);
  }
  if (body.glows[1]) {
    body.glows[1].sprite.material.color.set(palette.hot);
  }

  updateStarLuminosity(body);
};

export const updateBodyVisual = (body, dt, simTime) => {
  body.group.position.copy(body.position);

  if (body.kind === "luminous") {
    body.mesh.rotation.y += body.spinSpeed * dt;
    const uniforms = body.mesh.material.uniforms;
    uniforms.uTime.value = simTime;
  } else if (body.kind === "planet") {
    body.mesh.rotation.y += body.spinSpeed * dt;
    if (body.mesh.material.uniforms?.uTime) {
      body.mesh.material.uniforms.uTime.value = simTime;
    }
  }

  if (body.disk?.material?.uniforms) {
    body.disk.material.uniforms.uTime.value = simTime;
  }

  if (body.beamPivot) {
    body.beamPivot.rotation.y += 2.15 * dt;
    for (const beam of body.beams) {
      beam.material.uniforms.uTime.value = simTime;
    }
  }

  for (const glow of body.glows) {
    if (glow.pulse) {
      const pulse = 1 + Math.sin(simTime * (1.15 + glow.pulse * 8) + body.seed) * glow.pulse;
      const base = glow.cap ? Math.min(body.radius * glow.baseScale, glow.cap) : body.radius * glow.baseScale;
      glow.sprite.scale.setScalar(base * pulse);
      glow.sprite.material.opacity = glow.baseOpacity * (0.94 + (pulse - 1) * 1.7);
    }
  }
};

export const rebuildTrailColorForBody = (body, trail) => {
  if (!trail) return;
  trail.material.uniforms.uColor.value.set(body.trailColor);
};

export const disposeBody = (body) => {
  body.group.traverse((child) => {
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (material !== pickMaterial) material.dispose?.();
      }
    }
    if (child.geometry && child.geometry !== unitSphere && child.geometry !== pickSphere &&
        child.geometry !== planetRingGeometry && child.geometry !== diskGeometry &&
        child.geometry !== photonRingGeometry && child.geometry !== beamGeometry) {
      child.geometry.dispose?.();
    }
  });
  body.group.removeFromParent();
  body.alive = false;
};
