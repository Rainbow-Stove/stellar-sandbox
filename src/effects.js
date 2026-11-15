import * as THREE from "three";
import { createGlowTexture, createShockwaveTexture } from "./textures.js";

const clamp = THREE.MathUtils.clamp;

export class ImpactEffects {
  constructor(scene) {
    this.scene = scene;
    this.glowTexture = createGlowTexture();
    this.ringTexture = createShockwaveTexture();
    this.effects = [];
  }

  addSprite(texture, color, opacity, startScale, endScale, life, delay, spin = 0) {
    const material = new THREE.SpriteMaterial({
      map: texture,
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.setScalar(Math.max(0.001, startScale));
    sprite.renderOrder = 8;
    sprite.material.rotation = spin;
    this.scene.add(sprite);
    this.effects.push({
      sprite,
      material,
      age: -delay,
      life,
      startScale,
      endScale,
      opacity,
      spin,
    });
  }

  spawn(event) {
    if (!event) return;
    const massScale = Math.pow(Math.max(event.mass, 0.01), 0.26);
    const impactScale = clamp(Math.max(event.radius ?? 0.5, massScale) * 2.4, 1.1, 30);
    const big = event.kind === "merge-black-hole" || event.kind === "merge-neutron";

    this.addSprite(
      this.glowTexture,
      event.color ?? "#ffffff",
      big ? 1.0 : 0.78,
      impactScale * 0.55,
      impactScale * (big ? 2.6 : 1.8),
      big ? 1.05 : 0.6,
      0,
      Math.random() * Math.PI
    );

    this.addSprite(
      this.ringTexture,
      event.color ?? "#b9dcff",
      big ? 0.9 : 0.55,
      impactScale * 0.9,
      impactScale * (big ? 5.2 : 3.2),
      big ? 1.15 : 0.78,
      0.035,
      Math.random() * Math.PI
    );

    if (big) {
      this.addSprite(
        this.ringTexture,
        "#ffd9a8",
        0.6,
        impactScale * 1.2,
        impactScale * 7.4,
        1.5,
        0.12,
        Math.random() * Math.PI
      );
    }
  }

  update(dt) {
    if (dt <= 0) return;
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      const effect = this.effects[i];
      effect.age += dt;
      if (effect.age < 0) continue;
      const progress = Math.min(1, effect.age / effect.life);
      if (progress >= 1) {
        this.scene.remove(effect.sprite);
        effect.material.dispose();
        this.effects.splice(i, 1);
        continue;
      }
      const eased = 1 - Math.pow(1 - progress, 2.4);
      const scale = effect.startScale + (effect.endScale - effect.startScale) * eased;
      effect.sprite.scale.setScalar(scale);
      effect.material.opacity = effect.opacity * Math.pow(1 - progress, 1.65);
      effect.material.rotation = effect.spin + progress * 0.35;
    }
  }

  clear() {
    for (const effect of this.effects) {
      this.scene.remove(effect.sprite);
      effect.material.dispose();
    }
    this.effects.length = 0;
  }
}
