import { TYPES, TYPE_ORDER, STAR_COLORS, BH_RADIUS_PER_MASS } from "./config.js";

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];
const SLIDER_DIVISIONS = 1000;
export const SPEED_LIMIT = 50;

const TYPE_CLASS = {
  star: "type-star",
  terrestrial: "type-terrestrial",
  gas: "type-gas",
  asteroid: "type-asteroid",
  whiteDwarf: "type-white-dwarf",
  neutron: "type-neutron",
  blackHole: "type-black-hole",
  dust: "type-dust",
};

const MINUS_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="10.6" cy="10.6" r="5.7" fill="none" stroke="currentColor" stroke-width="1.6"></circle>
    <path d="M14.9 14.9 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"></path>
    <path d="M8 10.6h5.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"></path>
  </svg>`;

const PLUS_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="10.6" cy="10.6" r="5.7" fill="none" stroke="currentColor" stroke-width="1.6"></circle>
    <path d="M14.9 14.9 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"></path>
    <path d="M8 10.6h5.2M10.6 8v5.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"></path>
  </svg>`;

const RESET_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5.2 9.4A7.2 7.2 0 1 1 5 14.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"></path>
    <path d="M4.6 4.8v4.9h4.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"></path>
    <circle cx="12" cy="12" r="1.5" fill="currentColor"></circle>
  </svg>`;

const LOCATE_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" stroke-width="1.5"></circle>
    <path d="M12 2.6v4.1M12 17.3v4.1M2.6 12h4.1M17.3 12h4.1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"></path>
    <circle cx="12" cy="12" r="1.25" fill="currentColor"></circle>
  </svg>`;

const TRASH_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4.8 7.1h14.4M9.2 7.1V4.6h5.6v2.5M6.8 7.1l.8 12.1h8.8l.8-12.1M10.2 10.4v5.6M13.8 10.4v5.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path>
  </svg>`;

const DUST_CLEAR_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3.4 13.8 9l5.6 1.8-5.6 1.8L12 18.2l-1.8-5.6L4.6 10.8 10.2 9Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"></path>
    <path d="M4 20 20 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"></path>
    <circle cx="19.2" cy="18.7" r="1" fill="currentColor"></circle>
    <circle cx="5.2" cy="4.6" r="0.9" fill="currentColor"></circle>
  </svg>`;

const CLEAR_ALL_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="8.1" cy="9.2" r="2.7" fill="none" stroke="currentColor" stroke-width="1.4"></circle>
    <circle cx="15.9" cy="7.2" r="1.9" fill="none" stroke="currentColor" stroke-width="1.3"></circle>
    <circle cx="14.7" cy="14.8" r="2.4" fill="none" stroke="currentColor" stroke-width="1.4"></circle>
    <path d="M4 20 20 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"></path>
  </svg>`;

const PLAY_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8.2 5.1 19 12 8.2 18.9Z" fill="currentColor"></path>
  </svg>`;

const PAUSE_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="6.8" y="5.2" width="3.6" height="13.6" rx="1.3" fill="currentColor"></rect>
    <rect x="13.6" y="5.2" width="3.6" height="13.6" rx="1.3" fill="currentColor"></rect>
  </svg>`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const formatNumber = (value) => {
  if (!Number.isFinite(value)) return "0";
  const magnitude = Math.abs(value);
  if (magnitude >= 1000) return Math.round(value).toString();
  if (magnitude >= 100) return value.toFixed(1);
  if (magnitude >= 10) return value.toFixed(2);
  if (magnitude >= 1) return value.toFixed(2);
  if (magnitude >= 0.1) return value.toFixed(3);
  if (magnitude >= 0.01) return value.toFixed(4);
  if (magnitude === 0) return "0";
  return value.toFixed(5);
};

export const trailSecondsFromSlider = (value) => {
  if (value <= 0) return 0;
  if (value >= 100) return Infinity;
  return 1 + Math.pow(value / 100, 2.1) * 230;
};

const formatTrail = (value) => {
  if (value <= 0) return "0";
  if (value >= 100) return "∞";
  const seconds = trailSecondsFromSlider(value);
  if (seconds < 10) return seconds.toFixed(1);
  return Math.round(seconds).toString();
};

export class UI {
  constructor(handlers) {
    this.handlers = handlers;
    this.selected = null;
    this.playing = true;
    this.speed = 1;
    this.trailEnabled = true;
    this.trailRaw = 14;
    this.drag = null;
    this.speedEditing = false;

    this.app = document.querySelector("#app");
    this.scene = document.querySelector("#scene");
    this.palette = document.querySelector("#palette");
    this.playButton = document.querySelector("#play");
    this.speedGroup = document.querySelector("#speed-group");
    this.trailCard = document.querySelector("#trailcard");
    this.trailSlider = document.querySelector("#trail-slider");
    this.trailValue = document.querySelector("#trail-value");
    this.trailToggle = document.querySelector("#trail-toggle");
    this.inspector = document.querySelector("#inspector");
    this.inspectClose = document.querySelector("#inspect-close");
    this.inspectLocate = document.querySelector("#inspect-locate");
    this.inspectDelete = document.querySelector("#inspect-delete");
    this.inspectIcon = document.querySelector("#inspect-icon");
    this.inspectName = document.querySelector("#inspect-name");
    this.inspectIndex = document.querySelector("#inspect-index");
    this.radiusSlider = document.querySelector("#radius-slider");
    this.radiusValue = document.querySelector("#radius-value");
    this.massSlider = document.querySelector("#mass-slider");
    this.massValue = document.querySelector("#mass-value");
    this.speedSlider = document.querySelector("#speed-slider");
    this.speedValue = document.querySelector("#speed-value");
    this.colorField = document.querySelector("#color-field");
    this.swatches = document.querySelector("#swatches");
    this.dragGhost = document.querySelector("#drag-ghost");
    this.zoomIn = document.querySelector("#zoom-in");
    this.zoomOut = document.querySelector("#zoom-out");
    this.resetView = document.querySelector("#view-reset");
    this.clearDust = document.querySelector("#clear-dust");
    this.clearAll = document.querySelector("#clear-all");

    this.radiusSlider.min = "0";
    this.radiusSlider.max = String(SLIDER_DIVISIONS);
    this.radiusSlider.step = "1";
    this.massSlider.min = "0";
    this.massSlider.max = String(SLIDER_DIVISIONS);
    this.massSlider.step = "1";
    this.speedSlider.min = "0";
    this.speedSlider.max = String(SLIDER_DIVISIONS);
    this.speedSlider.step = "1";

    this.buildPalette();
    this.buildSpeeds();
    this.buildSwatches();
    this.bindTimebar();
    this.bindTrail();
    this.bindInspector();
    this.bindZoom();
    this.bindKeyboard();

    this.inspectName.style.display = "none";
    this.inspectIndex.style.display = "none";
    this.setPlaying(true);
    this.setSpeed(1);
    this.syncTrail();
    this.updateTrailFill();

    this.zoomIn.innerHTML = PLUS_ICON;
    this.zoomOut.innerHTML = MINUS_ICON;
    this.resetView.innerHTML = RESET_ICON;
    this.inspectLocate.innerHTML = LOCATE_ICON;
    this.inspectDelete.innerHTML = TRASH_ICON;
    this.clearDust.innerHTML = DUST_CLEAR_ICON;
    this.clearAll.innerHTML = CLEAR_ALL_ICON;

    window.requestAnimationFrame(() => {
      this.app.classList.add("is-ready");
    });
  }

  buildPalette() {
    const fragment = document.createDocumentFragment();
    for (const type of TYPE_ORDER) {
      const preset = TYPES[type];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "palette-item";
      button.dataset.type = type;
      button.style.setProperty("--item-accent", preset.accent);
      button.style.setProperty("--item-rgb", preset.rgb);
      button.setAttribute("aria-label", preset.name);

      const icon = document.createElement("span");
      icon.className = "type-icon";
      const orb = document.createElement("span");
      orb.className = `type-orb ${TYPE_CLASS[type]}`;
      icon.appendChild(orb);

      const label = document.createElement("span");
      label.className = "palette-label";
      label.textContent = preset.name;

      button.appendChild(icon);
      button.appendChild(label);
      this.bindPaletteDrag(button, type);
      fragment.appendChild(button);
    }
    this.palette.appendChild(fragment);
  }

  bindPaletteDrag(button, type) {
    const startDrag = (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      if (this.drag) return;
      event.preventDefault();
      const preset = TYPES[type];
      const drag = {
        type,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX,
        y: event.clientY,
        moved: false,
        button,
      };
      this.drag = drag;
      button.classList.add("is-lifting");
      this.scene.classList.add("is-dragging");
      this.dragGhost.style.setProperty("--ghost-rgb", preset.rgb);
      this.dragGhost.innerHTML = `<span class="type-orb ${TYPE_CLASS[type]}"></span>`;
      this.dragGhost.classList.add("is-visible");
      this.positionGhost(event.clientX, event.clientY);

      const onMove = (moveEvent) => {
        if (!this.drag || moveEvent.pointerId !== drag.pointerId) return;
        drag.x = moveEvent.clientX;
        drag.y = moveEvent.clientY;
        if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > 4) drag.moved = true;
        this.positionGhost(drag.x, drag.y);
      };

      const onUp = (upEvent) => {
        if (!this.drag || upEvent.pointerId !== drag.pointerId) return;
        const wasMoved = this.drag.moved;
        const x = this.drag.x;
        const y = this.drag.y;
        this.endDrag();
        if (!wasMoved) return;
        if (this.isOverCanvas(x, y)) {
          this.handlers.onSpawn(type, x, y);
        }
      };

      const onCancel = () => this.endDrag();

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp, { once: true });
      window.addEventListener("pointercancel", onCancel, { once: true });
    };

    button.addEventListener("pointerdown", startDrag);
  }

  positionGhost(x, y) {
    this.dragGhost.style.left = `${x}px`;
    this.dragGhost.style.top = `${y}px`;
  }

  endDrag() {
    if (!this.drag) return;
    this.drag.button.classList.remove("is-lifting");
    this.drag = null;
    this.scene.classList.remove("is-dragging");
    this.dragGhost.classList.remove("is-visible");
  }

  isOverCanvas(x, y) {
    const rect = this.scene.getBoundingClientRect();
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return false;
    const element = document.elementFromPoint(x, y);
    if (!element) return false;
    if (element.closest("#palette, #timebar, #trailcard, #viewcontrols, #inspector")) return false;
    return true;
  }

  speedIcon(level) {
    let bars = "";
    for (let i = 0; i < 6; i += 1) {
      const height = 6 + i * 2.2;
      const x = 1 + i * 3.8;
      const opacity = i < level ? 1 : 0.22;
      bars += `<rect x="${x}" y="${19 - height}" width="3.2" height="${height}" rx="1.1" fill="currentColor" fill-opacity="${opacity}"></rect>`;
    }
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${bars}</svg>`;
  }

  buildSpeeds() {
    const fragment = document.createDocumentFragment();
    SPEEDS.forEach((speed, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "speed-button";
      button.dataset.speed = String(speed);
      button.innerHTML = this.speedIcon(index + 1);
      button.setAttribute("aria-label", speed < 1 ? "慢速" : speed === 1 ? "常速" : "快速");
      button.addEventListener("click", () => this.setSpeed(speed, true));
      fragment.appendChild(button);
    });
    this.speedGroup.appendChild(fragment);
  }

  buildSwatches() {
    const colorNames = { red: "红", orange: "橙", yellow: "黄", blue: "蓝", white: "白" };
    for (const key of Object.keys(STAR_COLORS)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "swatch";
      button.dataset.color = key;
      button.setAttribute("aria-label", colorNames[key]);
      button.addEventListener("click", () => {
        if (!this.selected || this.selected.type !== "star") return;
        this.handlers.onColorChange(this.selected, key);
        this.refreshSelected();
      });
      this.swatches.appendChild(button);
    }
  }

  bindTimebar() {
    this.playButton.addEventListener("click", () => {
      this.setPlaying(!this.playing, true);
    });
  }

  setPlaying(playing, notify = false) {
    this.playing = Boolean(playing);
    this.playButton.innerHTML = this.playing ? PAUSE_ICON : PLAY_ICON;
    this.playButton.setAttribute("aria-label", this.playing ? "暂停" : "播放");
    if (notify) this.handlers.onPlayChange(this.playing);
  }

  setSpeed(speed, notify = false) {
    this.speed = speed;
    for (const button of this.speedGroup.children) {
      button.classList.toggle("is-active", Number(button.dataset.speed) === speed);
    }
    if (notify) this.handlers.onSpeedChange(speed);
  }

  bindTrail() {
    this.trailSlider.addEventListener("input", () => {
      this.trailRaw = Number(this.trailSlider.value);
      this.updateTrailFill();
      this.syncTrail();
      this.emitTrailChange();
    });

    this.trailToggle.addEventListener("click", () => {
      this.trailEnabled = !this.trailEnabled;
      this.trailToggle.classList.toggle("is-on", this.trailEnabled);
      this.trailToggle.setAttribute("aria-checked", this.trailEnabled ? "true" : "false");
      this.trailCard.classList.toggle("is-off", !this.trailEnabled);
      this.emitTrailChange();
    });
  }

  updateTrailFill() {
    const fill = clamp(this.trailRaw, 0, 100);
    this.trailSlider.style.setProperty("--fill", `${fill}%`);
    this.trailValue.textContent = formatTrail(fill);
  }

  syncTrail() {
    this.trailCard.classList.toggle("is-off", !this.trailEnabled);
    this.trailToggle.classList.toggle("is-on", this.trailEnabled);
    this.trailToggle.setAttribute("aria-checked", this.trailEnabled ? "true" : "false");
  }

  emitTrailChange() {
    const value = this.trailEnabled ? this.getTrailSeconds() : 0;
    this.handlers.onTrailChange(value, this.trailRaw, this.trailEnabled);
  }

  getTrailSeconds() {
    return trailSecondsFromSlider(this.trailRaw);
  }

  bindInspector() {
    this.inspectClose.addEventListener("click", () => {
      this.handlers.onDeselect();
    });
    this.inspectLocate.addEventListener("click", () => {
      this.handlers.onLocateSelected();
    });
    this.inspectDelete.addEventListener("click", () => {
      this.handlers.onDeleteSelected();
    });

    this.radiusSlider.addEventListener("input", () => {
      const body = this.selected;
      if (!body || !body.alive) return;
      const preset = TYPES[body.type];
      const t = Number(this.radiusSlider.value) / SLIDER_DIVISIONS;
      const radius = preset.radius[0] + (preset.radius[1] - preset.radius[0]) * t;
      const applied = this.handlers.onRadiusChange(body, radius);
      if (typeof applied === "number") body.radius = applied;
      if (body.type === "blackHole") body.mass = body.radius / BH_RADIUS_PER_MASS;
      this.refreshSelected();
    });

    this.massSlider.addEventListener("input", () => {
      const body = this.selected;
      if (!body || !body.alive) return;
      const preset = TYPES[body.type];
      const t = Number(this.massSlider.value) / SLIDER_DIVISIONS;
      const mass = this.massFromSlider(preset, t);
      const applied = this.handlers.onMassChange(body, mass);
      if (typeof applied === "number") body.mass = applied;
      this.refreshSelected();
    });

    this.speedSlider.addEventListener("input", () => {
      const body = this.selected;
      if (!body || !body.alive) return;
      const speed = (Number(this.speedSlider.value) / SLIDER_DIVISIONS) * SPEED_LIMIT;
      this.handlers.onVelocityChange(body, speed);
      this.setSpeedDisplay(speed, true);
    });
    this.speedSlider.addEventListener("pointerdown", () => {
      this.speedEditing = true;
    });
    window.addEventListener("pointerup", () => {
      if (!this.speedEditing) return;
      this.speedEditing = false;
      if (this.selected?.alive) this.updateSelectedSpeed(this.selected, true);
    });
  }

  bindZoom() {
    this.zoomIn.addEventListener("click", () => this.handlers.onZoom(1));
    this.zoomOut.addEventListener("click", () => this.handlers.onZoom(-1));
    this.resetView.addEventListener("click", () => this.handlers.onResetView());
    this.clearDust.addEventListener("click", () => this.handlers.onClearDust());
    this.clearAll.addEventListener("click", () => this.handlers.onClearAll());
  }

  bindKeyboard() {
    window.addEventListener("keydown", (event) => {
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.code === "Space") {
        event.preventDefault();
        this.setPlaying(!this.playing, true);
      } else if (event.code === "Escape") {
        this.handlers.onDeselect();
      } else if (event.code === "Equal" || event.code === "NumpadAdd") {
        this.handlers.onZoom(1);
      } else if (event.code === "Minus" || event.code === "NumpadSubtract") {
        this.handlers.onZoom(-1);
      }
    });
  }

  massFromSlider(preset, t) {
    const [min, max] = preset.mass;
    if (min <= 0) return min + (max - min) * t;
    return Math.exp(Math.log(min) + (Math.log(max) - Math.log(min)) * t);
  }

  massToSlider(preset, mass) {
    const [min, max] = preset.mass;
    if (min <= 0) return ((mass - min) / (max - min)) * SLIDER_DIVISIONS;
    return ((Math.log(mass) - Math.log(min)) / (Math.log(max) - Math.log(min))) * SLIDER_DIVISIONS;
  }

  setSliderFill(slider, ratio) {
    slider.style.setProperty("--fill", `${clamp(ratio, 0, 1) * 100}%`);
  }

  setSelected(body) {
    this.selected = body ?? null;
    this.speedEditing = false;
    if (!this.selected || !this.selected.alive) {
      this.closeInspector();
      return;
    }
    const selected = this.selected;
    this.inspector.classList.add("is-open");
    this.inspector.setAttribute("aria-hidden", "false");
    this.inspector.style.setProperty("--accent", selected.accent);
    this.inspector.style.setProperty("--accent-rgb", selected.accentRgb);

    this.inspectIcon.innerHTML = "";
    const orb = document.createElement("span");
    orb.className = `type-orb ${TYPE_CLASS[selected.type]}`;
    this.inspectIcon.appendChild(orb);

    this.inspectName.textContent = "";
    this.inspectIndex.textContent = "";
    this.inspectName.style.display = "none";
    this.inspectIndex.style.display = "none";

    this.colorField.classList.toggle("is-hidden", selected.type !== "star");
    this.refreshSelected();
  }

  refreshSelected() {
    const body = this.selected;
    if (!body || !body.alive) {
      this.closeInspector();
      return;
    }
    const preset = TYPES[body.type];

    const radiusRatio = (body.radius - preset.radius[0]) / (preset.radius[1] - preset.radius[0]);
    this.radiusSlider.value = String(Math.round(clamp(radiusRatio, 0, 1) * SLIDER_DIVISIONS));
    this.setSliderFill(this.radiusSlider, radiusRatio);
    this.radiusValue.textContent = formatNumber(body.radius);

    const massRatio = clamp(this.massToSlider(preset, body.mass) / SLIDER_DIVISIONS, 0, 1);
    this.massSlider.value = String(Math.round(massRatio * SLIDER_DIVISIONS));
    this.setSliderFill(this.massSlider, massRatio);
    this.massValue.textContent = formatNumber(body.mass);

    if (body.type === "star") {
      for (const swatch of this.swatches.children) {
        swatch.classList.toggle("is-active", swatch.dataset.color === body.starColor);
      }
    }
    this.inspector.style.setProperty("--accent", body.accent);
    this.inspector.style.setProperty("--accent-rgb", body.accentRgb);
    this.colorField.classList.toggle("is-hidden", body.type !== "star");
    this.updateSelectedSpeed(body, false);
  }

  setSpeedDisplay(speed, force = false) {
    const safe = Number.isFinite(speed) ? Math.max(0, speed) : 0;
    this.speedValue.textContent = formatNumber(safe);
    if (!this.speedEditing || force) {
      const ratio = clamp(safe / SPEED_LIMIT, 0, 1);
      this.speedSlider.value = String(Math.round(ratio * SLIDER_DIVISIONS));
      this.setSliderFill(this.speedSlider, ratio);
    }
  }

  updateSelectedSpeed(body, force = false) {
    if (!body || body !== this.selected) return;
    const speed = body.velocity ? body.velocity.length() : 0;
    this.setSpeedDisplay(speed, force);
  }

  closeInspector() {
    this.selected = null;
    this.speedEditing = false;
    this.inspector.classList.remove("is-open");
    this.inspector.setAttribute("aria-hidden", "true");
  }

  notifyBodyDestroyed(body) {
    if (this.selected === body) this.closeInspector();
  }

  refreshIfSelected(body) {
    if (this.selected === body) this.refreshSelected();
  }
}
