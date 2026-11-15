import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { TYPES, BH_RADIUS_PER_MASS } from "./config.js";
import {
  seededRandom,
  createBody,
  applyBodyRadius,
  applyBodyMass,
  applyStarColor,
  updateBodyVisual,
  disposeBody,
} from "./bodies.js";
import { stepPhysics, orbitVelocity } from "./physics.js";
import { DustSystem } from "./dust.js";
import { ImpactEffects } from "./effects.js";
import { UI, SPEED_LIMIT } from "./ui.js";
import { makeStarfieldMaterial, makeTrailMaterial, makeDiskFrontMaterial, SKY_VERT, SKY_FRAG } from "./shaders.js";
import { createSelectionTexture } from "./textures.js";

const canvas = document.querySelector("#scene");
const scene = new THREE.Scene();
const blackHoleMaskScene = new THREE.Scene();

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  stencil: true,
  powerPreference: "high-performance",
  alpha: false,
});
const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.setClearColor(0x000000, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const camera = new THREE.PerspectiveCamera(49, window.innerWidth / window.innerHeight, 0.1, 2200);
const HOME_POSITION = new THREE.Vector3(0, 39, 98);
const HOME_TARGET = new THREE.Vector3(0, 0, 0);
camera.position.copy(HOME_POSITION);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(HOME_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.rotateSpeed = 0.58;
controls.zoomSpeed = 0.82;
controls.panSpeed = 0.62;
controls.minDistance = 5.5;
controls.maxDistance = 560;
controls.minPolarAngle = 0.03;
controls.maxPolarAngle = Math.PI - 0.03;
controls.update();

const composer = new EffectComposer(renderer);
composer.setPixelRatio(pixelRatio);
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));

const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.52,
  0.64,
  0.7
);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ------------------------------------------------------------------ sky */

const skyMaterial = new THREE.ShaderMaterial({
  uniforms: {},
  vertexShader: SKY_VERT,
  fragmentShader: SKY_FRAG,
  side: THREE.BackSide,
  depthWrite: false,
  depthTest: false,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(760, 40, 28), skyMaterial);
sky.renderOrder = -1000;
sky.frustumCulled = false;
scene.add(sky);

const starCount = 1900;
const starPositions = new Float32Array(starCount * 3);
const starColors = new Float32Array(starCount * 3);
const starSizes = new Float32Array(starCount);
const starPhases = new Float32Array(starCount);
const starPalette = ["#dbe8ff", "#ffffff", "#ffe8cf", "#bcd4ff", "#ffd2a2", "#9fb9ff", "#f4f6ff"];
const starRandom = seededRandom(7713);
const tmpColor = new THREE.Color();

for (let i = 0; i < starCount; i += 1) {
  const u = starRandom() * 2 - 1;
  const a = starRandom() * Math.PI * 2;
  const s = Math.sqrt(Math.max(0, 1 - u * u));
  const distance = 460 + starRandom() * 210;
  starPositions[i * 3] = Math.cos(a) * s * distance;
  starPositions[i * 3 + 1] = u * distance;
  starPositions[i * 3 + 2] = Math.sin(a) * s * distance;

  tmpColor.set(starPalette[Math.floor(starRandom() * starPalette.length)]);
  starColors[i * 3] = tmpColor.r;
  starColors[i * 3 + 1] = tmpColor.g;
  starColors[i * 3 + 2] = tmpColor.b;

  const bright = starRandom();
  starSizes[i] = 0.55 + bright * bright * 1.6;
  starPhases[i] = starRandom() * Math.PI * 2;
}

const starfieldGeometry = new THREE.BufferGeometry();
starfieldGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
starfieldGeometry.setAttribute("aColor", new THREE.BufferAttribute(starColors, 3));
starfieldGeometry.setAttribute("aSize", new THREE.BufferAttribute(starSizes, 1));
starfieldGeometry.setAttribute("aPhase", new THREE.BufferAttribute(starPhases, 1));
const starfieldMaterial = makeStarfieldMaterial(pixelRatio);
const starfield = new THREE.Points(starfieldGeometry, starfieldMaterial);
starfield.renderOrder = -900;
starfield.frustumCulled = false;
scene.add(starfield);

/* --------------------------------------------------------------- bodies */

const bodies = [];
const rng = seededRandom(20261114);

class Trail {
  constructor(body) {
    this.body = body;
    this.capacity = 3600;
    this.count = 0;
    this.positions = new Float32Array(this.capacity * 3);
    this.alphas = new Float32Array(this.capacity);
    this.times = new Float64Array(this.capacity);

    this.geometry = new THREE.BufferGeometry();
    this.positionAttribute = new THREE.BufferAttribute(this.positions, 3);
    this.positionAttribute.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttribute = new THREE.BufferAttribute(this.alphas, 1);
    this.alphaAttribute.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("position", this.positionAttribute);
    this.geometry.setAttribute("aAlpha", this.alphaAttribute);
    this.geometry.setDrawRange(0, 0);

    this.material = makeTrailMaterial(body.trailColor);
    this.material.uniforms.uOpacity.value = 0.62;
    this.material.uniforms.uPixelRatio.value = pixelRatio;

    this.line = new THREE.Line(this.geometry, this.material);
    this.line.frustumCulled = false;
    this.line.renderOrder = 2;
    this.line.visible = false;
    scene.add(this.line);
  }

  setColor(hex) {
    this.material.uniforms.uColor.value.set(hex);
  }

  push(position, time) {
    if (this.count >= this.capacity) this.dropLeading(1);
    const index = this.count;
    this.positions[index * 3] = position.x;
    this.positions[index * 3 + 1] = position.y;
    this.positions[index * 3 + 2] = position.z;
    this.times[index] = time;
    this.count += 1;
    this.refreshAlphas();
    this.positionAttribute.needsUpdate = true;
    this.geometry.setDrawRange(0, this.count);
  }

  refreshAlphas() {
    const last = Math.max(1, this.count - 1);
    for (let i = 0; i < this.count; i += 1) {
      const t = i / last;
      this.alphas[i] = 0.07 + t * t * 0.93;
    }
    this.alphaAttribute.needsUpdate = true;
  }

  dropLeading(amount) {
    if (amount <= 0 || this.count === 0) return;
    const n = Math.min(amount, this.count);
    const remaining = this.count - n;
    this.positions.copyWithin(0, n * 3, this.count * 3);
    this.alphas.copyWithin(0, n, this.count);
    this.times.copyWithin(0, n, this.count);
    this.count = remaining;
    this.positionAttribute.needsUpdate = true;
    this.alphaAttribute.needsUpdate = true;
    this.geometry.setDrawRange(0, this.count);
  }

  prune(now, duration) {
    if (!Number.isFinite(duration)) return;
    const cutoff = now - duration;
    let start = 0;
    while (start < this.count && this.times[start] < cutoff) start += 1;
    if (start > 0) this.dropLeading(start);
  }

  clear() {
    this.count = 0;
    this.geometry.setDrawRange(0, 0);
    this.positionAttribute.needsUpdate = true;
    this.alphaAttribute.needsUpdate = true;
  }

  setPixelRatio(pr) {
    this.material.uniforms.uPixelRatio.value = pr;
  }

  dispose() {
    this.line.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

const blackMaskGeometry = new THREE.CircleGeometry(1, 96);
const blackMaskMaterial = new THREE.MeshBasicMaterial({
  color: 0x000000,
  side: THREE.DoubleSide,
  transparent: false,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
});
const addBody = (options) => {
  const body = createBody(options);
  scene.add(body.group);
  bodies.push(body);
  body.trail = new Trail(body);
  body.trailTimer = 0;
  if (body.type === "blackHole") {
    const mask = new THREE.Mesh(blackMaskGeometry, blackMaskMaterial);
    mask.scale.setScalar(body.radius * 1.05);
    mask.renderOrder = 0;
    mask.frustumCulled = false;
    mask.position.copy(body.position);
    mask.quaternion.copy(camera.quaternion);
    blackHoleMaskScene.add(mask);
    body.mask = mask;

    const overlay = new THREE.Mesh(
      body.disk.geometry,
      makeDiskFrontMaterial(
        body.disk.material.uniforms.uInner.value,
        body.disk.material.uniforms.uOuter.value,
        body.seed
      )
    );
    overlay.matrixAutoUpdate = false;
    overlay.frustumCulled = false;
    overlay.renderOrder = 2;
    overlay.material.uniforms.uCenter.value.copy(body.position);
    blackHoleMaskScene.add(overlay);
    body.maskOverlay = overlay;
  }
  return body;
};

const removeBody = (body) => {
  if (body.trail) {
    body.trail.dispose();
    body.trail = null;
  }
  if (body.mask) {
    blackHoleMaskScene.remove(body.mask);
    body.mask = null;
  }
  if (body.maskOverlay) {
    body.maskOverlay.material.dispose();
    blackHoleMaskScene.remove(body.maskOverlay);
    body.maskOverlay = null;
  }
  disposeBody(body);
};

const orbitPlacement = (center, distance, angle, height = 0) => {
  const position = new THREE.Vector3(
    Math.cos(angle) * distance,
    height,
    Math.sin(angle) * distance
  ).add(center.position);
  return { position, velocity: orbitVelocity(center, position, true) };
};

const sun = addBody({
  type: "star",
  mass: 520,
  radius: 3.4,
  position: new THREE.Vector3(0, 0, 0),
  starColor: "yellow",
  seed: 511,
});

const planetSpecs = [
  { type: "terrestrial", variant: "earth", mass: 1.25, radius: 1.02, distance: 10.8, angle: 0.35, height: 0.25 },
  { type: "gas", variant: "jupiter", mass: 30, radius: 2.35, distance: 18.4, angle: 2.35, height: -0.35 },
  { type: "terrestrial", variant: "ice", mass: 0.82, radius: 0.9, distance: 26.4, angle: 4.1, height: 0.4 },
  { type: "gas", variant: "saturn", mass: 44, radius: 2.95, distance: 38.6, angle: 5.45, height: -0.45 },
  { type: "gas", variant: "neptune", mass: 12.5, radius: 1.7, distance: 49.5, angle: 1.1, height: 0.25 },
];

for (const spec of planetSpecs) {
  const orbit = orbitPlacement(sun, spec.distance, spec.angle, spec.height);
  addBody({
    type: spec.type,
    variant: spec.variant,
    mass: spec.mass,
    radius: spec.radius,
    position: orbit.position,
    velocity: orbit.velocity,
  });
}

for (let i = 0; i < 30; i += 1) {
  const distance = 30 + rng() * 4.6;
  const angle = rng() * Math.PI * 2;
  const orbit = orbitPlacement(sun, distance, angle, (rng() - 0.5) * 1.7);
  const mass = 0.0015 + rng() * 0.045;
  addBody({
    type: "asteroid",
    mass,
    radius: 0.11 + Math.cbrt(mass) * 0.52,
    position: orbit.position,
    velocity: orbit.velocity,
    seed: rng() * 10000,
  });
}

const outerBodies = [
  {
    type: "whiteDwarf",
    mass: 52,
    position: new THREE.Vector3(-58, 14, -26),
    velocityScale: 0.94,
  },
  {
    type: "neutron",
    mass: 78,
    position: new THREE.Vector3(-36, -12, 28),
    velocityScale: 0.92,
  },
  {
    type: "blackHole",
    mass: 360,
    position: new THREE.Vector3(18, 28, 44),
    velocityScale: 0.96,
  },
  {
    type: "star",
    mass: 180,
    position: new THREE.Vector3(70, -6, -44),
    velocityScale: 0.92,
    starColor: "orange",
  },
];

for (const spec of outerBodies) {
  const velocity = orbitVelocity(sun, spec.position, true).multiplyScalar(spec.velocityScale);
  addBody({
    type: spec.type,
    mass: spec.mass,
    position: spec.position,
    velocity,
    starColor: spec.starColor,
  });
}

// Keep the whole system centred: cancel the net momentum without changing
// any relative orbit.
{
  const momentum = new THREE.Vector3();
  let totalMass = 0;
  for (const body of bodies) {
    momentum.addScaledVector(body.velocity, body.mass);
    totalMass += body.mass;
  }
  const drift = momentum.divideScalar(totalMass);
  for (const body of bodies) body.velocity.sub(drift);
}

/* ----------------------------------------------------------------- dust */

const dust = new DustSystem(scene, pixelRatio);
dust.seedAmbient(sun, 2400);
const effects = new ImpactEffects(scene);

/* ------------------------------------------------------------- selection */

const selectionMaterial = new THREE.SpriteMaterial({
  map: createSelectionTexture(),
  color: 0xffffff,
  transparent: true,
  opacity: 0.88,
  depthTest: false,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const selectionSprite = new THREE.Sprite(selectionMaterial);
selectionSprite.renderOrder = 12;
selectionSprite.visible = false;
scene.add(selectionSprite);

/* -------------------------------------------------------- velocity arrow */

const ARROW_SPEED_SCALE = 0.32;
const ARROW_HEAD = 1.9;
const UP = new THREE.Vector3(0, 1, 0);
const velocityArrow = new THREE.Group();
const arrowOutlineMaterial = new THREE.MeshBasicMaterial({
  color: 0x02060d,
  transparent: true,
  opacity: 0.75,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
const arrowMaterial = new THREE.MeshBasicMaterial({
  color: 0x9fd2ff,
  transparent: true,
  opacity: 1,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
const arrowShaftOutline = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1, 10), arrowOutlineMaterial);
const arrowHeadOutline = new THREE.Mesh(new THREE.ConeGeometry(0.54, 2.15, 20), arrowOutlineMaterial);
const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1, 10), arrowMaterial);
const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.38, ARROW_HEAD, 20), arrowMaterial);
const arrowPickMaterial = new THREE.MeshBasicMaterial({
  transparent: true,
  opacity: 0,
  depthWrite: false,
  colorWrite: false,
});
const arrowPick = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 8), arrowPickMaterial);
const arrowShaftPick = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1, 8), arrowPickMaterial);
for (const piece of [arrowShaftOutline, arrowHeadOutline, arrowShaft, arrowHead, arrowShaftPick, arrowPick]) {
  piece.renderOrder = 16;
  velocityArrow.add(piece);
}
velocityArrow.visible = false;
scene.add(velocityArrow);

let lastArrowDirection = new THREE.Vector3(1, 0, 0);

const arrowBaseLength = (body) => Math.max(2.4, body.radius * 2.3);

const updateVelocityArrow = () => {
  if (!selected || !selected.alive) {
    velocityArrow.visible = false;
    return;
  }
  const speed = selected.velocity.length();
  if (speed > 0.002) {
    lastArrowDirection.copy(selected.velocity).normalize();
  }
  const base = arrowBaseLength(selected);
  const length = Math.min(base + speed * ARROW_SPEED_SCALE, 24);
  const shaftLength = Math.max(0.4, length - ARROW_HEAD);
  const edge = selected.radius * 1.05;

  arrowShaftOutline.scale.y = shaftLength;
  arrowShaftOutline.position.y = edge + shaftLength * 0.5;
  arrowHeadOutline.position.y = edge + shaftLength + 1.075;
  arrowShaft.scale.y = shaftLength;
  arrowShaft.position.y = edge + shaftLength * 0.5;
  arrowHead.position.y = edge + shaftLength + ARROW_HEAD * 0.5;
  arrowShaftPick.scale.y = shaftLength;
  arrowShaftPick.position.y = edge + shaftLength * 0.5;
  arrowPick.position.y = edge + length;

  const distance = camera.position.distanceTo(selected.position);
  velocityArrow.scale.setScalar(THREE.MathUtils.clamp(distance / 98, 0.55, 4));
  velocityArrow.position.copy(selected.position);
  velocityArrow.quaternion.setFromUnitVectors(UP, lastArrowDirection);
  arrowMaterial.color.set(selected.accent);
  velocityArrow.visible = true;
};

let selected = null;
let cameraTween = null;

const selectBody = (body) => {
  selected = body && body.alive ? body : null;
  ui.setSelected(selected);
  if (selected) {
    selectionSprite.visible = true;
    selectionMaterial.color.set(selected.accent);
    if (selected.velocity.lengthSq() > 0.000004) {
      lastArrowDirection.copy(selected.velocity).normalize();
    }
  } else {
    selectionSprite.visible = false;
  }
  updateVelocityArrow();
};

/* ------------------------------------------------------------- rendering */

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const spawnPlane = new THREE.Plane();
const spawnPoint = new THREE.Vector3();
const cameraDirection = new THREE.Vector3();
const scratch = new THREE.Vector3();
const scratchB = new THREE.Vector3();

const pointerNdc = (clientX, clientY, target) => {
  const rect = renderer.domElement.getBoundingClientRect();
  target.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  target.y = -((clientY - rect.top) / rect.height) * 2 + 1;
};

const pickAt = (clientX, clientY) => {
  pointerNdc(clientX, clientY, pointer);
  raycaster.setFromCamera(pointer, camera);
  scene.updateMatrixWorld();
  const picks = [];
  for (const body of bodies) {
    if (body.alive && body.pick) picks.push(body.pick);
  }
  const hits = raycaster.intersectObjects(picks, false);
  if (!hits.length) return null;
  return hits[0].object.userData.body ?? null;
};

const dragPlane = new THREE.Plane();
const dragPoint = new THREE.Vector3();
const dragOffset = new THREE.Vector3();
const dragHold = new THREE.Vector3();
let dragState = null;

const setDragPlane = (point) => {
  camera.getWorldDirection(cameraDirection);
  dragPlane.setFromNormalAndCoplanarPoint(cameraDirection, point);
};

const dragPointAt = (clientX, clientY) => {
  pointerNdc(clientX, clientY, pointer);
  raycaster.setFromCamera(pointer, camera);
  return raycaster.ray.intersectPlane(dragPlane, dragPoint) ? dragPoint : null;
};

const pickArrowAt = (clientX, clientY) => {
  if (!selected || !velocityArrow.visible) return false;
  pointerNdc(clientX, clientY, pointer);
  raycaster.setFromCamera(pointer, camera);
  scene.updateMatrixWorld();
  velocityArrow.updateMatrixWorld(true);
  return raycaster.intersectObjects([arrowShaftPick, arrowPick], false).length > 0;
};

const dominantBody = (position, excluded = null) => {
  let best = null;
  let bestScore = 0;
  for (const body of bodies) {
    if (!body.alive || body === excluded) continue;
    const dx = position.x - body.position.x;
    const dy = position.y - body.position.y;
    const dz = position.z - body.position.z;
    const distanceSq = dx * dx + dy * dy + dz * dz;
    const score = body.mass / (distanceSq + 1.5);
    if (score > bestScore) {
      bestScore = score;
      best = body;
    }
  }
  return best;
};

const pushOutOfBodies = (position, spawnRadius) => {
  for (let pass = 0; pass < 8; pass += 1) {
    let moved = false;
    for (const body of bodies) {
      if (!body.alive) continue;
      const minDistance = body.radius + spawnRadius * 1.7 + 0.65;
      scratch.subVectors(position, body.position);
      let distance = scratch.length();
      if (distance < minDistance) {
        if (distance < 0.0001) {
          scratch.set(0.7, 0.35, 0.6);
          distance = scratch.length();
        }
        scratch.multiplyScalar(minDistance / distance);
        position.copy(body.position).add(scratch);
        moved = true;
      }
    }
    if (!moved) break;
  }
};

const spawnBody = (type, clientX, clientY) => {
  pointerNdc(clientX, clientY, pointer);
  raycaster.setFromCamera(pointer, camera);
  camera.getWorldDirection(cameraDirection);
  spawnPlane.setFromNormalAndCoplanarPoint(cameraDirection, controls.target);
  if (!raycaster.ray.intersectPlane(spawnPlane, spawnPoint)) return;

  if (type === "dust") {
    pushOutOfBodies(spawnPoint, 1.4);
    const center = dominantBody(spawnPoint);
    const velocity = center ? orbitVelocity(center, spawnPoint, true) : new THREE.Vector3();
    dust.addCloud(spawnPoint.clone(), velocity, 850);
    effects.spawn({
      kind: "birth",
      position: spawnPoint.clone(),
      velocity,
      radius: 2.1,
      mass: 0.08,
      color: "#c9b8ff",
      types: ["dust"],
      dust: 0,
    });
    return;
  }

  const preset = TYPES[type];
  if (!preset) return;
  const spawnRadius = preset.radius[2];
  pushOutOfBodies(spawnPoint, spawnRadius);

  const center = dominantBody(spawnPoint);
  const velocity = center ? orbitVelocity(center, spawnPoint, true) : new THREE.Vector3();

  const body = addBody({
    type,
    position: spawnPoint.clone(),
    velocity,
    seed: Math.random() * 10000,
  });

  effects.spawn({
    kind: "birth",
    position: body.position.clone(),
    velocity: body.velocity.clone(),
    radius: body.radius,
    mass: body.mass,
    color: body.accent,
    types: [body.type],
    dust: 0,
  });

  selectBody(body);
};

const locateSelected = () => {
  if (!selected || !selected.alive) return;
  const body = selected;
  const offset = new THREE.Vector3().subVectors(camera.position, controls.target);
  if (offset.lengthSq() < 0.0001) offset.set(0, 0.28, 1);
  const distance = THREE.MathUtils.clamp(
    offset.length(),
    Math.max(body.radius * 5.5, 7),
    controls.maxDistance * 0.72
  );
  offset.setLength(distance);
  const target = body.position.clone();
  cameraTween = {
    elapsed: 0,
    duration: 0.65,
    fromPosition: camera.position.clone(),
    fromTarget: controls.target.clone(),
    toPosition: target.clone().add(offset),
    toTarget: target,
  };
};

const deleteSelected = () => {
  const body = selected;
  if (!body) return;
  const index = bodies.indexOf(body);
  if (index >= 0) bodies.splice(index, 1);
  selectBody(null);
  removeBody(body);
};

const clearDust = () => {
  dust.clear();
};

const clearAll = () => {
  selectBody(null);
  for (const body of bodies) removeBody(body);
  bodies.length = 0;
  dust.clear();
  effects.clear();
  cameraTween = null;
};

const setSelectedVelocity = (body, speed) => {
  if (!body || !body.alive) return;
  const direction = body.velocity.lengthSq() > 0.000001
    ? body.velocity.clone().normalize()
    : lastArrowDirection.clone();
  body.velocity.copy(direction).multiplyScalar(THREE.MathUtils.clamp(speed, 0, SPEED_LIMIT));
  if (selected === body) {
    updateVelocityArrow();
    ui.updateSelectedSpeed(body, true);
  }
};

/* ------------------------------------------------------------------ UI */

let ui;

const applyTrailSettings = () => {
  // nothing eagerly; each frame reads the UI state so slider changes are live
};

ui = new UI({
  onSpawn: (type, x, y) => spawnBody(type, x, y),
  onPlayChange: () => {},
  onSpeedChange: () => {},
  onTrailChange: () => applyTrailSettings(),
  onRadiusChange: (body, radius) => {
    const applied = applyBodyRadius(body, radius);
    if (body.type === "blackHole") {
      applyBodyMass(body, applied / BH_RADIUS_PER_MASS);
    }
    return body.radius;
  },
  onMassChange: (body, mass) => applyBodyMass(body, mass),
  onColorChange: (body, key) => {
    applyStarColor(body, key);
    if (body.trail) body.trail.setColor(body.trailColor);
    if (selected === body) selectionMaterial.color.set(body.accent);
    ui.refreshSelected();
  },
  onDeselect: () => selectBody(null),
  onLocateSelected: () => locateSelected(),
  onDeleteSelected: () => deleteSelected(),
  onClearDust: () => clearDust(),
  onClearAll: () => clearAll(),
  onVelocityChange: (body, speed) => setSelectedVelocity(body, speed),
  onZoom: (direction) => {
    cameraTween = null;
    const offset = new THREE.Vector3().subVectors(camera.position, controls.target);
    const distance = THREE.MathUtils.clamp(
      offset.length() * (direction > 0 ? 0.8 : 1.25),
      controls.minDistance,
      controls.maxDistance
    );
    camera.position.copy(controls.target).add(offset.setLength(distance));
    controls.update();
  },
  onResetView: () => {
    cameraTween = {
      elapsed: 0,
      duration: 0.72,
      fromPosition: camera.position.clone(),
      fromTarget: controls.target.clone(),
      toPosition: HOME_POSITION.clone(),
      toTarget: HOME_TARGET.clone(),
    };
  },
});

const clock = new THREE.Clock();
let simTime = 0;
let visualTime = 0;

const resize = () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);
  dust.setPixelRatio(pixelRatio);
  starfieldMaterial.uniforms.uPixelRatio.value = pixelRatio;
  for (const body of bodies) body.trail?.setPixelRatio(pixelRatio);
};

window.addEventListener("resize", resize);

/* ------------------------------------------------------------- pointer UX */

let pointerDown = null;
let hoverRaf = 0;
let pendingHover = null;

renderer.domElement.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  cameraTween = null;

  if (pickArrowAt(event.clientX, event.clientY)) {
    event.preventDefault();
    controls.enabled = false;
    renderer.domElement.classList.add("is-dragging");
    renderer.domElement.classList.remove("is-over-arrow");
    setDragPlane(selected.position);
    dragState = {
      mode: "velocity",
      body: selected,
      startX: event.clientX,
      startY: event.clientY,
      pointerId: event.pointerId,
    };
    renderer.domElement.setPointerCapture?.(event.pointerId);
    return;
  }

  const body = pickAt(event.clientX, event.clientY);
  if (body) {
    if (selected !== body) {
      selectBody(body);
      return;
    }
    event.preventDefault();
    selectBody(body);
    controls.enabled = false;
    renderer.domElement.classList.add("is-dragging");
    setDragPlane(body.position);
    const hit = dragPointAt(event.clientX, event.clientY);
    dragOffset.copy(hit ? hit : body.position).sub(body.position);
    dragState = {
      mode: "body",
      body,
      offset: dragOffset.clone(),
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      trailCleared: false,
      pointerId: event.pointerId,
    };
    renderer.domElement.setPointerCapture?.(event.pointerId);
    return;
  }

  pointerDown = { x: event.clientX, y: event.clientY, time: performance.now() };
});

renderer.domElement.addEventListener("pointerup", (event) => {
  if (event.button !== 0) return;
  if (dragState) {
    if (dragState.pointerId === event.pointerId) {
      renderer.domElement.releasePointerCapture?.(event.pointerId);
    }
    controls.enabled = true;
    dragState = null;
    pointerDown = null;
    renderer.domElement.classList.remove("is-dragging");
    return;
  }
  if (!pointerDown) return;
  const distance = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
  const elapsed = performance.now() - pointerDown.time;
  pointerDown = null;
  if (distance > 5 || elapsed > 700) return;
  selectBody(pickAt(event.clientX, event.clientY));
});

renderer.domElement.addEventListener("pointercancel", () => {
  controls.enabled = true;
  dragState = null;
  pointerDown = null;
  renderer.domElement.classList.remove("is-dragging");
});

renderer.domElement.addEventListener("pointermove", (event) => {
  if (dragState) {
    const travelled = Math.hypot(event.clientX - dragState.startX, event.clientY - dragState.startY);
    if (travelled <= 3) return;
    event.preventDefault();

    const point = dragPointAt(event.clientX, event.clientY);
    if (!point) return;

    if (dragState.mode === "body") {
      const body = dragState.body;
      if (!body.alive) return;
      body.position.copy(point).sub(dragState.offset);
      body.velocity.set(0, 0, 0);
      if (body.accel) body.accel.set(0, 0, 0);
      if (!dragState.trailCleared) {
        body.trail?.clear();
        if (body.trail) body.trailTimer = 0;
        dragState.trailCleared = true;
      }
      updateVelocityArrow();
    } else {
      const body = dragState.body;
      if (!body.alive) return;
      scratchB.subVectors(point, body.position);
      const distance = scratchB.length();
      if (distance > 0.0001) {
        scratchB.normalize();
        lastArrowDirection.copy(scratchB);
        const edge = body.radius * 1.05;
        const worldDistance = distance / Math.max(0.001, velocityArrow.scale.x) - edge;
        const speed = THREE.MathUtils.clamp(
          (worldDistance - arrowBaseLength(body)) / ARROW_SPEED_SCALE,
          0,
          SPEED_LIMIT
        );
        body.velocity.copy(scratchB).multiplyScalar(speed);
        updateVelocityArrow();
        ui.updateSelectedSpeed(body, true);
      }
    }
    return;
  }

  if (pointerDown) return;
  pendingHover = { x: event.clientX, y: event.clientY };
  if (hoverRaf) return;
  hoverRaf = requestAnimationFrame(() => {
    hoverRaf = 0;
    if (!pendingHover) return;
    const overArrow = pickArrowAt(pendingHover.x, pendingHover.y);
    const overBody = overArrow ? false : Boolean(pickAt(pendingHover.x, pendingHover.y));
    renderer.domElement.classList.toggle("is-over-arrow", overArrow);
    renderer.domElement.classList.toggle("is-over-body", overBody);
    pendingHover = null;
  });
});

renderer.domElement.addEventListener("pointerleave", () => {
  pendingHover = null;
  renderer.domElement.classList.remove("is-over-body");
  renderer.domElement.classList.remove("is-over-arrow");
});

/* --------------------------------------------------------------- updates */

const updateLights = (body) => {
  const material = body.mesh?.material;
  if (!material?.uniforms || !material.uniforms.uLightCount) return;

  const candidates = [];
  for (const light of bodies) {
    if (!light.alive || light.lightPower <= 0.01 || light === body) continue;
    const distanceSq = light.position.distanceToSquared(body.position);
    candidates.push({
      light,
      score: light.lightPower / (distanceSq + 3),
      distanceSq,
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const count = Math.min(2, candidates.length);
  material.uniforms.uLightCount.value = count;

  for (let i = 0; i < 2; i += 1) {
    if (i < count) {
      const light = candidates[i].light;
      material.uniforms.uLightPos.value[i].copy(light.position);
      material.uniforms.uLightColor.value[i].copy(light.lightColor);
      material.uniforms.uLightPower.value[i] = light.lightPower;
    } else {
      material.uniforms.uLightPos.value[i].copy(body.position).add(scratch.set(1, 1, 1));
      material.uniforms.uLightColor.value[i].setRGB(0, 0, 0);
      material.uniforms.uLightPower.value[i] = 0;
    }
  }
};

const updatePlanetLights = () => {
  for (const body of bodies) {
    if (body.kind === "planet" || body.type === "terrestrial" || body.type === "gas") {
      updateLights(body);
    }
  }
};

const updateTrails = (delta) => {
  const enabled = ui.trailEnabled;
  const duration = enabled ? ui.getTrailSeconds() : 0;

  for (const body of bodies) {
    const trail = body.trail;
    if (!trail) continue;

    if (duration <= 0) {
      if (trail.count > 0) trail.clear();
      trail.line.visible = false;
      body.trailTimer = 0;
      continue;
    }

    trail.line.visible = true;
    if (delta > 0) {
      const interval = Number.isFinite(duration)
        ? THREE.MathUtils.clamp(duration / 1200, 0.014, 0.24)
        : 0.2;
      body.trailTimer += delta;
      if (body.trailTimer >= interval) {
        body.trailTimer %= interval;
        trail.push(body.position, simTime);
      }
    }
    trail.prune(simTime, duration);
  }
};

const updateSelection = () => {
  if (!selected || !selected.alive) {
    selectionSprite.visible = false;
    return;
  }
  selectionSprite.visible = true;
  selectionSprite.position.copy(selected.position);
  const size = Math.max(selected.radius * 4.1, 1.15);
  const pulse = 1 + Math.sin(visualTime * 2.4) * 0.025;
  selectionSprite.scale.setScalar(size * pulse);
  selectionMaterial.rotation = visualTime * 0.28;
};

const handleCollisions = (events) => {
  for (const event of events) {
    effects.spawn(event);
    dust.addImpact(event);

    for (const body of event.destroyed) {
      ui.notifyBodyDestroyed(body);
      if (selected === body) {
        selected = null;
        selectionSprite.visible = false;
      }
      removeBody(body);
    }

    if (event.survivor) {
      ui.refreshIfSelected(event.survivor);
      if (selected === event.survivor) {
        selectionMaterial.color.set(event.survivor.accent);
      }
    }
  }
};

const animate = () => {
  requestAnimationFrame(animate);

  const rawDelta = clock.getDelta();
  const realDelta = Math.min(rawDelta, 0.06);
  visualTime += realDelta;

  const playing = ui.playing;
  const speed = ui.speed;
  const delta = playing ? realDelta * speed : 0;
  const heldBody = dragState?.mode === "body" ? dragState.body : null;
  if (heldBody?.alive) dragHold.copy(heldBody.position);

  if (delta > 0) {
    simTime += delta;
    const events = stepPhysics(bodies, delta);
    if (events.length) handleCollisions(events);
    dust.update(delta, bodies, simTime);
  }

  if (heldBody?.alive) {
    heldBody.position.copy(dragHold);
    heldBody.velocity.set(0, 0, 0);
  }

  for (const body of bodies) {
    updateBodyVisual(body, delta, simTime);
    if (body.mask) {
      body.mask.position.copy(body.position);
      body.mask.quaternion.copy(camera.quaternion);
      body.mask.scale.setScalar(body.radius * 1.05);
    }
    if (body.maskOverlay) {
      body.maskOverlay.material.uniforms.uCenter.value.copy(body.position);
    }
  }

  updatePlanetLights();
  updateTrails(delta);
  updateSelection();
  updateVelocityArrow();
  if (selected?.alive) ui.updateSelectedSpeed(selected, false);

  if (cameraTween) {
    cameraTween.elapsed += rawDelta;
    const t = Math.min(1, cameraTween.elapsed / cameraTween.duration);
    const eased = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(cameraTween.fromPosition, cameraTween.toPosition, eased);
    controls.target.lerpVectors(cameraTween.fromTarget, cameraTween.toTarget, eased);
    if (t >= 1) cameraTween = null;
  }

  controls.update();
  sky.rotation.y += realDelta * 0.002;
  starfieldMaterial.uniforms.uTime.value = visualTime;
  effects.update(realDelta);
  composer.render();
  for (const body of bodies) {
    if (body.maskOverlay && body.disk) {
      body.maskOverlay.matrix.copy(body.disk.matrixWorld);
      body.maskOverlay.matrixWorldNeedsUpdate = true;
    }
  }
  renderer.clearStencil();
  renderer.autoClear = false;
  renderer.render(blackHoleMaskScene, camera);
  renderer.autoClear = true;
};

resize();
requestAnimationFrame(animate);

