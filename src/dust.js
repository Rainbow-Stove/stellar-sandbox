import * as THREE from "three";
import { DUST_PALETTES } from "./config.js";
import { makeDustMaterial } from "./shaders.js";
import { escapeDustCount } from "./physics.js";

const TAU = Math.PI * 2;

const randomDirection = (out) => {
  const z = Math.random() * 2 - 1;
  const angle = Math.random() * TAU;
  const radius = Math.sqrt(1 - z * z);
  out.set(Math.cos(angle) * radius, z, Math.sin(angle) * radius);
  return out;
};

export class DustSystem {
  constructor(scene, pixelRatio = 1) {
    this.scene = scene;
    this.max = 7000;
    this.count = 0;
    this.cursor = 0;

    this.positions = new Float32Array(this.max * 3);
    this.colors = new Float32Array(this.max * 3);
    this.sizes = new Float32Array(this.max);
    this.baseSizes = new Float32Array(this.max);
    this.seeds = new Float32Array(this.max);
    this.velocities = new Float32Array(this.max * 3);
    this.lives = new Float32Array(this.max);
    this.maxLives = new Float32Array(this.max);

    this.geometry = new THREE.BufferGeometry();
    this.positionAttribute = new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage);
    this.colorAttribute = new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage);
    this.sizeAttribute = new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage);
    this.seedAttribute = new THREE.BufferAttribute(this.seeds, 1).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("position", this.positionAttribute);
    this.geometry.setAttribute("aColor", this.colorAttribute);
    this.geometry.setAttribute("aSize", this.sizeAttribute);
    this.geometry.setAttribute("aSeed", this.seedAttribute);
    this.geometry.setDrawRange(0, 0);

    this.material = makeDustMaterial(pixelRatio);
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 1;
    this.points.name = "interstellar-dust";
    scene.add(this.points);

    this.tmpDirection = new THREE.Vector3();
    this.tmpColor = new THREE.Color();
  }

  setPixelRatio(pixelRatio) {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  copyParticle(from, to) {
    const p3 = to * 3;
    const f3 = from * 3;
    this.positions[p3] = this.positions[f3];
    this.positions[p3 + 1] = this.positions[f3 + 1];
    this.positions[p3 + 2] = this.positions[f3 + 2];
    this.velocities[p3] = this.velocities[f3];
    this.velocities[p3 + 1] = this.velocities[f3 + 1];
    this.velocities[p3 + 2] = this.velocities[f3 + 2];
    this.colors[p3] = this.colors[f3];
    this.colors[p3 + 1] = this.colors[f3 + 1];
    this.colors[p3 + 2] = this.colors[f3 + 2];
    this.sizes[to] = this.sizes[from];
    this.baseSizes[to] = this.baseSizes[from];
    this.seeds[to] = this.seeds[from];
    this.lives[to] = this.lives[from];
    this.maxLives[to] = this.maxLives[from];
  }

  paletteFor(types, accent) {
    const type = types?.[0] ?? "dust";
    const palette = DUST_PALETTES[type] ?? DUST_PALETTES.dust;
    if (accent && Math.random() < 0.28) return accent;
    return palette[Math.floor(Math.random() * palette.length)];
  }

  writeParticle(index, x, y, z, vx, vy, vz, colorHex, size, life, phase) {
    const p3 = index * 3;
    this.positions[p3] = x;
    this.positions[p3 + 1] = y;
    this.positions[p3 + 2] = z;
    this.velocities[p3] = vx;
    this.velocities[p3 + 1] = vy;
    this.velocities[p3 + 2] = vz;
    this.tmpColor.set(colorHex);
    this.colors[p3] = this.tmpColor.r;
    this.colors[p3 + 1] = this.tmpColor.g;
    this.colors[p3 + 2] = this.tmpColor.b;
    this.sizes[index] = size;
    this.baseSizes[index] = size;
    this.seeds[index] = phase ?? Math.random();
    this.lives[index] = life;
    this.maxLives[index] = life;
  }

  acquire() {
    if (this.count < this.max) {
      const index = this.count;
      this.count += 1;
      return index;
    }
    this.cursor = (this.cursor + 1) % this.max;
    return this.cursor;
  }

  seedAmbient(center, total = 3400) {
    const direction = new THREE.Vector3();
    for (let i = 0; i < total; i += 1) {
      const inner = i < total * 0.3;
      const diffuse = !inner && i > total * 0.7;
      const r = inner
        ? 5.2 + Math.pow(Math.random(), 0.7) * 15
        : diffuse
          ? 12 + Math.pow(Math.random(), 0.65) * 58
          : 7 + Math.pow(Math.random(), 0.58) * 48;
      const arm = i % 3;
      const angle = diffuse
        ? Math.random() * TAU
        : arm * (TAU / 3) + r * 0.052 + (Math.random() - 0.5) * 0.9;
      const thickness = inner ? 0.8 : diffuse ? 5.2 : 0.4 + r * 0.014;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = (Math.random() + Math.random() + Math.random() - 1.5) * thickness;
      const tangentLength = Math.hypot(x, z);
      const orbital = Math.sqrt(center.mass / Math.max(tangentLength, 1));
      const speed = orbital * (0.94 + Math.random() * 0.12);
      const vx = (z / tangentLength) * speed + center.velocity.x;
      const vz = (-x / tangentLength) * speed + center.velocity.z;
      const palette = inner
        ? ["#b49bff", "#74c8ff", "#ffc27d", "#9cf4e2", "#d79bff"]
        : ["#9c82ff", "#62b5ff", "#ffb266", "#7ee4d2", "#c277ff"];
      this.writeParticle(
        this.acquire(),
        center.position.x + x,
        center.position.y + y,
        center.position.z + z,
        vx,
        center.velocity.y * 0.3 + (Math.random() - 0.5) * 0.08,
        vz,
        palette[Math.floor(Math.random() * palette.length)],
        inner
          ? Math.random() < 0.08
            ? 0.9 + Math.random() * 0.7
            : 0.36 + Math.random() * 0.5
          : 0.18 + Math.random() * 0.38,
        0,
        Math.random()
      );
    }
    this.flushGeometry();
  }

  addImpact(event) {
    if (!event || !event.dust || event.dust <= 0) return;
    const amount = Math.min(escapeDustCount(event.mass), 580);
    const blast = Math.min(7.5, 0.55 + (event.relativeSpeed ?? 0) * 0.16 + Math.sqrt(event.mass) * 0.26);
    const spread = Math.max(0.12, event.radius * 0.6);
    for (let i = 0; i < amount; i += 1) {
      randomDirection(this.tmpDirection).multiplyScalar(spread * Math.cbrt(Math.random()));
      const direction = randomDirection(new THREE.Vector3());
      const speed = blast * (0.35 + Math.random() * 1.05);
      const color = this.paletteFor(event.types, event.color);
      this.writeParticle(
        this.acquire(),
        event.position.x + this.tmpDirection.x,
        event.position.y + this.tmpDirection.y,
        event.position.z + this.tmpDirection.z,
        event.velocity.x + direction.x * speed,
        event.velocity.y + direction.y * speed,
        event.velocity.z + direction.z * speed,
        color,
        0.38 + Math.random() * 0.95,
        4.5 + Math.random() * 9.5,
        Math.random()
      );
    }
    this.flushGeometry();
  }

  addCloud(position, velocity, amount = 850) {
    const palette = DUST_PALETTES.dust;
    for (let i = 0; i < amount; i += 1) {
      const direction = randomDirection(new THREE.Vector3());
      const radius = 4.5 * Math.cbrt(Math.random());
      const swirl = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), direction).multiplyScalar(0.28);
      this.writeParticle(
        this.acquire(),
        position.x + direction.x * radius,
        position.y + direction.y * radius * 0.55,
        position.z + direction.z * radius,
        velocity.x + direction.x * (0.2 + Math.random() * 0.45) + swirl.x,
        velocity.y + direction.y * 0.22,
        velocity.z + direction.z * (0.2 + Math.random() * 0.45) + swirl.z,
        palette[Math.floor(Math.random() * palette.length)],
        0.3 + Math.random() * 0.8,
        0,
        Math.random()
      );
    }
    this.flushGeometry();
  }

  removeParticle(index) {
    const last = this.count - 1;
    if (index !== last) this.copyParticle(last, index);
    this.count = last;
  }

  update(delta, bodies, simTime) {
    this.material.uniforms.uTime.value = simTime;
    if (delta <= 0 || this.count === 0) return;

    const substeps = Math.min(6, Math.max(1, Math.ceil(delta / 0.035)));
    const h = delta / substeps;

    for (let step = 0; step < substeps; step += 1) {
      for (let i = 0; i < this.count; i += 1) {
        const p3 = i * 3;
        let x = this.positions[p3];
        let y = this.positions[p3 + 1];
        let z = this.positions[p3 + 2];
        let vx = this.velocities[p3];
        let vy = this.velocities[p3 + 1];
        let vz = this.velocities[p3 + 2];
        let consumed = false;

        for (const body of bodies) {
          if (!body.alive) continue;
          const dx = body.position.x - x;
          const dy = body.position.y - y;
          const dz = body.position.z - z;
          const distanceSq = dx * dx + dy * dy + dz * dz;
          const surface = body.radius * (body.type === "blackHole" ? 1.04 : 1.0);
          if (distanceSq < surface * surface) {
            consumed = true;
            break;
          }
          const softened = distanceSq + 0.018;
          const inverse = 1 / Math.sqrt(softened);
          const factor = body.mass * inverse * inverse * inverse;
          vx += dx * factor * h;
          vy += dy * factor * h;
          vz += dz * factor * h;
        }

        if (consumed) {
          this.removeParticle(i);
          i -= 1;
          continue;
        }

        const speedSq = vx * vx + vy * vy + vz * vz;
        if (speedSq > 900) {
          const scale = 30 / Math.sqrt(speedSq);
          vx *= scale;
          vy *= scale;
          vz *= scale;
        }

        x += vx * h;
        y += vy * h;
        z += vz * h;
        this.positions[p3] = x;
        this.positions[p3 + 1] = y;
        this.positions[p3 + 2] = z;
        this.velocities[p3] = vx;
        this.velocities[p3 + 1] = vy;
        this.velocities[p3 + 2] = vz;

        for (const body of bodies) {
          if (!body.alive) continue;
          const dx = body.position.x - x;
          const dy = body.position.y - y;
          const dz = body.position.z - z;
          const surface = body.radius * 1.01;
          if (dx * dx + dy * dy + dz * dz < surface * surface) {
            this.removeParticle(i);
            i -= 1;
            break;
          }
        }

        if (i >= this.count) break;

        if (this.lives[i] > 0) {
          this.lives[i] -= h;
          if (this.lives[i] <= 0) {
            this.removeParticle(i);
            i -= 1;
            continue;
          }
          const fade = Math.min(1, this.lives[i] / Math.min(2.4, this.maxLives[i] * 0.55));
          this.sizes[i] = this.baseSizes[i] * (0.25 + fade * 0.75);
        }
      }
    }

    this.positionAttribute.needsUpdate = true;
    this.colorAttribute.needsUpdate = true;
    this.sizeAttribute.needsUpdate = true;
    this.geometry.setDrawRange(0, this.count);
  }

  flushGeometry() {
    this.geometry.setDrawRange(0, this.count);
    this.positionAttribute.needsUpdate = true;
    this.colorAttribute.needsUpdate = true;
    this.sizeAttribute.needsUpdate = true;
    this.seedAttribute.needsUpdate = true;
  }

  clear() {
    this.count = 0;
    this.cursor = 0;
    this.geometry.setDrawRange(0, 0);
    this.positionAttribute.needsUpdate = true;
    this.colorAttribute.needsUpdate = true;
    this.sizeAttribute.needsUpdate = true;
    this.seedAttribute.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.scene.remove(this.points);
  }
}
