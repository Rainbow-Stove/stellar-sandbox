import * as THREE from "three";
import { TYPES, BH_RADIUS_PER_MASS } from "./config.js";
import { applyBodyMass, applyBodyRadius } from "./bodies.js";

export const G = 1;
const SOFTENING = 0.08;
const SOFTENING_SQ = SOFTENING * SOFTENING;
const MAX_SUBSTEPS = 48;
const MAX_STEP = 0.01;

const isPlanetLike = (type) => type === "terrestrial" || type === "gas" || type === "asteroid";
const isStellarCore = (type) => type === "star" || type === "whiteDwarf";

const scratchA = new THREE.Vector3();
const scratchB = new THREE.Vector3();

const computeAccelerations = (bodies) => {
  for (const body of bodies) body.accel.set(0, 0, 0);

  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j];
      const dx = b.position.x - a.position.x;
      const dy = b.position.y - a.position.y;
      const dz = b.position.z - a.position.z;
      const distanceSq = dx * dx + dy * dy + dz * dz;
      if (distanceSq < 0.0000001) continue;
      const inverse = 1 / Math.sqrt(distanceSq + SOFTENING_SQ);
      const inverseCubed = inverse * inverse * inverse;
      const factor = G * inverseCubed;
      a.accel.x += dx * b.mass * factor;
      a.accel.y += dy * b.mass * factor;
      a.accel.z += dz * b.mass * factor;
      b.accel.x -= dx * a.mass * factor;
      b.accel.y -= dy * a.mass * factor;
      b.accel.z -= dz * a.mass * factor;
    }
  }
};

const destroyedSummary = (destroyed) => {
  let mass = 0;
  let radius = 0;
  for (const body of destroyed) {
    mass += body.mass;
    radius += body.radius;
  }
  return { mass, radius };
};

const mergeBlackHoles = (a, b) => {
  const totalMass = a.mass + b.mass;
  const survivor = a.mass >= b.mass ? a : b;
  const other = survivor === a ? b : a;
  scratchA
    .copy(survivor.position)
    .multiplyScalar(survivor.mass)
    .addScaledVector(other.position, other.mass)
    .multiplyScalar(1 / totalMass);
  scratchB
    .copy(survivor.velocity)
    .multiplyScalar(survivor.mass)
    .addScaledVector(other.velocity, other.mass)
    .multiplyScalar(1 / totalMass);

  survivor.position.copy(scratchA);
  survivor.velocity.copy(scratchB);
  applyBodyMass(survivor, totalMass);
  survivor.radius = totalMass * BH_RADIUS_PER_MASS;
  applyBodyRadius(survivor, survivor.radius);

  other.alive = false;
  return {
    kind: "merge-black-hole",
    position: scratchA.clone(),
    velocity: scratchB.clone(),
    mass: totalMass,
    radius: survivor.radius,
    survivor,
    destroyed: [other],
    types: ["blackHole", "blackHole"],
    color: "#ffab6a",
    dust: 0,
  };
};

const mergeNeutronStars = (a, b) => {
  const totalMass = a.mass + b.mass;
  const survivor = a.mass >= b.mass ? a : b;
  const other = survivor === a ? b : a;
  scratchA
    .copy(survivor.position)
    .multiplyScalar(survivor.mass)
    .addScaledVector(other.position, other.mass)
    .multiplyScalar(1 / totalMass);
  scratchB
    .copy(survivor.velocity)
    .multiplyScalar(survivor.mass)
    .addScaledVector(other.velocity, other.mass)
    .multiplyScalar(1 / totalMass);

  const newRadius = THREE.MathUtils.clamp(
    survivor.radius * Math.cbrt(totalMass / survivor.mass),
    TYPES.neutron.radius[0],
    TYPES.neutron.radius[1]
  );

  survivor.position.copy(scratchA);
  survivor.velocity.copy(scratchB);
  applyBodyMass(survivor, totalMass);
  applyBodyRadius(survivor, newRadius);

  other.alive = false;
  return {
    kind: "merge-neutron",
    position: scratchA.clone(),
    velocity: scratchB.clone(),
    mass: totalMass,
    radius: survivor.radius,
    survivor,
    destroyed: [other],
    types: ["neutron", "neutron"],
    color: "#d7f5ff",
    dust: 0,
  };
};

const resolveCollision = (a, b) => {
  const contact = new THREE.Vector3()
    .copy(a.position)
    .addScaledVector(scratchA.copy(b.position).sub(a.position), a.radius / Math.max(a.radius + b.radius, 0.0001));
  const relativeSpeed = scratchB.copy(a.velocity).sub(b.velocity).length();

  if (a.type === "blackHole" && b.type === "blackHole") {
    return mergeBlackHoles(a, b);
  }

  if (a.type === "blackHole" || b.type === "blackHole") {
    const hole = a.type === "blackHole" ? a : b;
    const other = hole === a ? b : a;
    if (other.type === "neutron") {
      const totalMass = hole.mass + other.mass;
      applyBodyMass(hole, totalMass);
      other.alive = false;
      return {
        kind: "swallow-neutron",
        position: contact,
        velocity: hole.velocity.clone(),
        mass: other.mass,
        radius: hole.radius,
        survivor: hole,
        destroyed: [other],
        types: ["neutron", "blackHole"],
        color: "#bfe6ff",
        dust: 0,
      };
    }

    other.alive = false;
    return {
      kind: "destroy",
      position: contact,
      velocity: other.velocity.clone(),
      mass: other.mass,
      radius: other.radius,
      survivor: hole,
      destroyed: [other],
      types: [other.type, "blackHole"],
      color: other.type === "star" ? "#ffc27a" : "#b8ddff",
      dust: other.mass,
      relativeSpeed,
    };
  }

  if (a.type === "neutron" && b.type === "neutron") {
    return mergeNeutronStars(a, b);
  }

  if (a.type === "neutron" || b.type === "neutron") {
    const neutron = a.type === "neutron" ? a : b;
    const other = neutron === a ? b : a;

    if (isStellarCore(other.type)) {
      other.alive = false;
      return {
        kind: "destroy",
        position: contact,
        velocity: other.velocity.clone(),
        mass: other.mass,
        radius: other.radius,
        survivor: neutron,
        destroyed: [other],
        types: [other.type, "neutron"],
        color: other.type === "star" ? "#ffc27a" : "#d6ecff",
        dust: other.mass,
        relativeSpeed,
      };
    }

    other.alive = false;
    return {
      kind: "destroy",
      position: contact,
      velocity: other.velocity.clone(),
      mass: other.mass,
      radius: other.radius,
      survivor: neutron,
      destroyed: [other],
      types: [other.type, "neutron"],
      color: "#9fdcff",
      dust: other.mass,
      relativeSpeed,
    };
  }

  if (isStellarCore(a.type) && isStellarCore(b.type)) {
    const summary = destroyedSummary([a, b]);
    a.alive = false;
    b.alive = false;
    return {
      kind: "destroy",
      position: contact,
      velocity: scratchB.copy(a.velocity).multiplyScalar(a.mass).addScaledVector(b.velocity, b.mass).multiplyScalar(1 / summary.mass).clone(),
      mass: summary.mass,
      radius: summary.radius,
      survivor: null,
      destroyed: [a, b],
      types: [a.type, b.type],
      color: a.type === "star" || b.type === "star" ? "#ffd09a" : "#d8eeff",
      dust: summary.mass,
      relativeSpeed,
    };
  }

  if (isStellarCore(a.type) || isStellarCore(b.type)) {
    const core = isStellarCore(a.type) ? a : b;
    const other = core === a ? b : a;
    other.alive = false;
    return {
      kind: "destroy",
      position: contact,
      velocity: other.velocity.clone(),
      mass: other.mass,
      radius: other.radius,
      survivor: core,
      destroyed: [other],
      types: [other.type, core.type],
      color: core.type === "star" ? "#ffc27a" : "#d8eeff",
      dust: other.mass,
      relativeSpeed,
    };
  }

  if (isPlanetLike(a.type) && isPlanetLike(b.type)) {
    const summary = destroyedSummary([a, b]);
    a.alive = false;
    b.alive = false;
    return {
      kind: "destroy",
      position: contact,
      velocity: scratchB.copy(a.velocity).multiplyScalar(a.mass).addScaledVector(b.velocity, b.mass).multiplyScalar(1 / summary.mass).clone(),
      mass: summary.mass,
      radius: summary.radius,
      survivor: null,
      destroyed: [a, b],
      types: [a.type, b.type],
      color: "#b9dcff",
      dust: summary.mass,
      relativeSpeed,
    };
  }

  return null;
};

const detectCollisions = (bodies) => {
  const events = [];
  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j];
      if (!b.alive) continue;
      const dx = b.position.x - a.position.x;
      const dy = b.position.y - a.position.y;
      const dz = b.position.z - a.position.z;
      const limit = (a.radius + b.radius) * 0.985;
      if (dx * dx + dy * dy + dz * dz <= limit * limit) {
        const event = resolveCollision(a, b);
        if (event) events.push(event);
        if (!a.alive) break;
      }
    }
  }
  return events;
};

export const stepPhysics = (bodies, delta) => {
  const events = [];
  if (delta <= 0 || bodies.length === 0) return events;
  const substeps = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(delta / MAX_STEP)));
  const h = delta / substeps;
  const half = h * 0.5;

  for (let step = 0; step < substeps; step += 1) {
    computeAccelerations(bodies);

    for (const body of bodies) {
      if (!body.alive) continue;
      body.velocity.addScaledVector(body.accel, half);
      body.position.addScaledVector(body.velocity, h);
    }

    computeAccelerations(bodies);

    for (const body of bodies) {
      if (!body.alive) continue;
      body.velocity.addScaledVector(body.accel, half);
    }

    events.push(...detectCollisions(bodies));

    if (bodies.some((body) => !body.alive)) {
      for (let i = bodies.length - 1; i >= 0; i -= 1) {
        if (!bodies[i].alive) bodies.splice(i, 1);
      }
    }
  }

  return events;
};

export const orbitVelocity = (center, position, clockwise = true) => {
  const offset = new THREE.Vector3().subVectors(position, center.position);
  const distance = offset.length();
  if (distance < 0.0001) return new THREE.Vector3();
  const speed = Math.sqrt((G * center.mass) / distance);
  const normal = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3().crossVectors(normal, offset).normalize();
  if (!clockwise) tangent.negate();
  return tangent.multiplyScalar(speed).add(center.velocity);
};

export const escapeDustCount = (mass) => {
  return Math.round(THREE.MathUtils.clamp(70 + mass * 1.45, 80, 560));
};
