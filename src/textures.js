import * as THREE from "three";

const makeCanvas = (size) => {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
};

const finishTexture = (canvas) => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
};

export const createBlackDiscTexture = () => {
  const size = 256;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext("2d");
  const center = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.arc(center, center, center - 2, 0, Math.PI * 2);
  ctx.fill();
  return finishTexture(canvas);
};

export const createGlowTexture = () => {
  const size = 256;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext("2d");
  const center = size / 2;
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);

  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.08, "rgba(255,255,255,0.98)");
  gradient.addColorStop(0.18, "rgba(255,255,255,0.72)");
  gradient.addColorStop(0.32, "rgba(255,255,255,0.27)");
  gradient.addColorStop(0.52, "rgba(255,255,255,0.07)");
  gradient.addColorStop(0.76, "rgba(255,255,255,0.012)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return finishTexture(canvas);
};

export const createFlareTexture = () => {
  const size = 256;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext("2d");
  const center = size / 2;

  const core = ctx.createRadialGradient(center, center, 0, center, center, center * 0.32);
  core.addColorStop(0, "rgba(255,255,255,1)");
  core.addColorStop(0.18, "rgba(255,255,255,0.9)");
  core.addColorStop(0.5, "rgba(255,255,255,0.2)");
  core.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  const spike = (angle, length, width, alpha) => {
    ctx.save();
    ctx.translate(center, center);
    ctx.rotate(angle);
    const horizontal = ctx.createLinearGradient(0, 0, length, 0);
    horizontal.addColorStop(0, `rgba(255,255,255,${alpha})`);
    horizontal.addColorStop(0.2, `rgba(255,255,255,${alpha * 0.45})`);
    horizontal.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = horizontal;
    ctx.beginPath();
    ctx.moveTo(0, -width);
    ctx.lineTo(length, 0);
    ctx.lineTo(0, width);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  spike(0, center * 0.95, 1.4, 0.5);
  spike(Math.PI, center * 0.95, 1.4, 0.5);
  spike(Math.PI / 2, center * 0.95, 1.2, 0.38);
  spike(-Math.PI / 2, center * 0.95, 1.2, 0.38);
  spike(Math.PI / 4, center * 0.55, 0.8, 0.12);
  spike(-Math.PI / 4, center * 0.55, 0.8, 0.12);

  return finishTexture(canvas);
};

export const createSelectionTexture = () => {
  const size = 256;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext("2d");
  const center = size / 2;
  const radius = size * 0.39;

  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 2.2;
  ctx.setLineDash([9, 8]);
  ctx.shadowColor = "rgba(255,255,255,0.85)";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.beginPath();
  ctx.arc(center, center, radius + 9, 0, Math.PI * 2);
  ctx.stroke();

  return finishTexture(canvas);
};

export const createRingTexture = () => {
  const size = 256;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext("2d");
  const center = size / 2;
  const gradient = ctx.createRadialGradient(center, center, center * 0.18, center, center, center);

  gradient.addColorStop(0, "rgba(255,255,255,0)");
  gradient.addColorStop(0.44, "rgba(255,255,255,0)");
  gradient.addColorStop(0.54, "rgba(255,255,255,0.16)");
  gradient.addColorStop(0.62, "rgba(255,255,255,0.62)");
  gradient.addColorStop(0.68, "rgba(255,255,255,0.9)");
  gradient.addColorStop(0.73, "rgba(255,255,255,0.34)");
  gradient.addColorStop(0.82, "rgba(255,255,255,0.06)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(center, center, center * 0.65, 0, Math.PI * 2);
  ctx.stroke();

  return finishTexture(canvas);
};

export const createShockwaveTexture = () => {
  const size = 256;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext("2d");
  const center = size / 2;
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);

  gradient.addColorStop(0, "rgba(255,255,255,0)");
  gradient.addColorStop(0.48, "rgba(255,255,255,0)");
  gradient.addColorStop(0.61, "rgba(255,255,255,0.08)");
  gradient.addColorStop(0.71, "rgba(255,255,255,0.55)");
  gradient.addColorStop(0.76, "rgba(255,255,255,0.95)");
  gradient.addColorStop(0.82, "rgba(255,255,255,0.22)");
  gradient.addColorStop(0.9, "rgba(255,255,255,0.03)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(center, center, center * 0.76, 0, Math.PI * 2);
  ctx.stroke();

  return finishTexture(canvas);
};

export const createStarfieldTexture = () => {
  const size = 64;
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext("2d");
  const center = size / 2;
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.22, "rgba(255,255,255,1)");
  gradient.addColorStop(0.5, "rgba(255,255,255,0.28)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return finishTexture(canvas);
};
