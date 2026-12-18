// PROTOTYPE. The work shown in the Queen's gaps: the text cut into tokens, what a layer's weights
// do, and the answer written token by token. Token boundaries are GPT-4.1 mini's real ones
// (o200k_base). Everything here is drawn as plain, solid labels: no glow (owner, 34.4).
import * as THREE from 'three';
import { THEMES } from './themes.js';

const PI = Math.PI;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => v * v * (3 - 2 * v);

/** How a token is shown on a chip: a leading space as a dot, a line break as ↵. */
export function shownToken(text) {
  return text.replace(/\n/g, '↵').replace(/ /g, '·');
}

const SANS = "'Hanken Grotesk Variable', system-ui, sans-serif";
const HEADING = "'Bricolage Grotesque Variable', system-ui, sans-serif";
const CHIP_FONT = `600 38px ${SANS}`;
const CHIP_H = 72;

/**
 * Draws every chip once into one texture, in the style of the app's badge: a solid pill, a thin
 * coloured edge, plain text. The ``ghost`` chip (the stop sequence) is dashed and hollow.
 */
function chipAtlas(tokens, style, ghostIndex = -1) {
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = CHIP_FONT;
  const widths = tokens.map((t) => Math.ceil(measure.measureText(shownToken(t)).width) + 44);
  const W = 2048;
  let x = 0, y = 0;
  const places = widths.map((w) => {
    if (x + w > W) { x = 0; y += CHIP_H + 6; }
    const place = { x, y, w };
    x += w + 6;
    return place;
  });
  const H = THREE.MathUtils.ceilPowerOfTwo(y + CHIP_H + 6);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.font = CHIP_FONT;
  g.textBaseline = 'middle';
  tokens.forEach((t, i) => {
    const { x: px, y: py, w } = places[i];
    const ghost = i === ghostIndex;
    g.beginPath();
    g.roundRect(px + 3, py + 5, w - 6, CHIP_H - 10, (CHIP_H - 10) / 2);
    if (!ghost) {
      g.fillStyle = style.fill;
      g.fill();
    }
    g.lineWidth = 3;
    g.setLineDash(ghost ? [9, 7] : []);
    g.strokeStyle = style.edge;
    g.stroke();
    g.fillStyle = ghost ? style.edge : style.text;
    g.fillText(shownToken(t), px + 22, py + CHIP_H / 2 + 1);
  });
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, places, W, H };
}

/**
 * A ribbon of token chips on an arc around the piece's axis, in reading order, wrapped into rows.
 * ``setProgress(p)`` brings the chips in one after another from the axis (the point).
 */
export class TokenRibbon {
  constructor({ tokens, styleKey, themeName, radius = 1.75, front = radius, rowLength = 4.2, chipHeight = 0.2, rowGap = 0.075, ghost = null }) {
    this.group = new THREE.Group();
    this.tokens = tokens;
    this.styleKey = styleKey;
    this.radius = radius;
    this.front = front; // how far in front of the piece's axis the middle of the ribbon stands
    this.chipHeight = chipHeight;
    this.progress = 0;
    this.ghostText = ghost;
    this.rowLength = rowLength;
    this.rowGap = rowGap;
    this.build(themeName, rowLength, rowGap);
  }

  build(themeName, rowLength, rowGap) {
    const t = THEMES[themeName];
    const style = this.styleKey === 'byModel'
      ? { fill: t.chip.byModelFill, edge: t.chip.byModelEdge, text: t.chip.byModelText }
      : { fill: t.chip.toModelFill, edge: t.chip.toModelEdge, text: t.chip.toModelText };
    const all = this.ghostText ? [...this.tokens, this.ghostText] : this.tokens;
    const atlas = chipAtlas(all, style, this.ghostText ? all.length - 1 : -1);
    this.atlas = atlas;
    const scale = this.chipHeight / CHIP_H;
    const items = all.map((tok, i) => ({ tok, w: atlas.places[i].w * scale }));
    // Wrap into rows of at most rowLength (arc length).
    const rows = [[]];
    let len = 0;
    for (const it of items) {
      if (len + it.w > rowLength && rows[rows.length - 1].length) { rows.push([]); len = 0; }
      rows[rows.length - 1].push(it);
      len += it.w + 0.02;
    }
    this.height = rows.length * (this.chipHeight + rowGap);
    // One instanced mesh for every chip: one draw call instead of one per token.
    this.chips = [];
    rows.forEach((row, r) => {
      const rowWidth = row.reduce((a, it) => a + it.w + 0.02, -0.02);
      let x = -rowWidth / 2;
      const y = this.height / 2 - (r + 0.5) * (this.chipHeight + rowGap);
      for (const it of row) {
        const index = this.chips.length;
        const place = atlas.places[index];
        const angle = (x + it.w / 2) / this.radius;
        this.chips.push({
          home: new THREE.Vector3(Math.sin(angle) * this.radius, y, this.front - this.radius + Math.cos(angle) * this.radius),
          angle,
          width: it.w,
          uv: [place.x / atlas.W, 1 - (place.y + CHIP_H) / atlas.H, (place.x + place.w) / atlas.W, 1 - place.y / atlas.H],
          ghost: Boolean(this.ghostText) && index === all.length - 1,
        });
        x += it.w + 0.02;
      }
    });
    const count = this.chips.length;
    const geometry = new THREE.PlaneGeometry(1, 1);
    const rects = new Float32Array(count * 4);
    this.chips.forEach((c, i) => rects.set(c.uv, i * 4));
    geometry.setAttribute('aRect', new THREE.InstancedBufferAttribute(rects, 4));
    this.fade = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
    this.fade.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aFade', this.fade);
    const material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: atlas.texture }, uGlow: { value: 1 }, uPresence: { value: this.presence ?? 1 } },
      vertexShader: /* glsl */ `
        attribute vec4 aRect; attribute vec2 aFade;
        varying vec2 vUv; varying vec2 vFade;
        void main() {
          vUv = vec2(mix(aRect.x, aRect.z, uv.x), mix(aRect.y, aRect.w, uv.y));
          vFade = aFade;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uGlow; uniform float uPresence;
        varying vec2 vUv; varying vec2 vFade;
        void main() {
          vec4 c = texture2D(uMap, vUv);
          gl_FragColor = vec4(c.rgb * uGlow * vFade.y, c.a * vFade.x * uPresence);
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.userData.part = this.part;
    this.group.add(this.mesh);
    this.applyTheme(themeName);
    this.setProgress(this.progress, this.ghost ?? 0, false);
  }

  applyTheme() {
    // Plain text, never brighter than white: nothing on a chip reaches the bloom threshold.
    this.mesh.material.uniforms.uGlow.value = 1;
  }

  rebuild(themeName) {
    this.group.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.atlas.texture.dispose();
    this.build(themeName, this.rowLength, this.rowGap);
  }

  setPart(part) {
    this.part = part;
    this.mesh.userData.part = part;
  }

  /** How present the whole ribbon is (1 in focus, 0 hidden), apart from how far it has got. */
  setPresence(v) {
    this.presence = v;
    this.mesh.material.uniforms.uPresence.value = v;
    this.group.visible = v > 0.01;
  }

  /** ``p`` from 0 (none) to 1 (all chips in place). ``ghost`` (0..1) shows the stop chip. */
  setProgress(p, ghost = 0, cursor = true) {
    this.progress = p;
    this.ghost = ghost;
    const n = this.chips.length - (this.ghostText ? 1 : 0);
    const spread = Math.max(3, n * 0.08);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    let any = false;
    this.chips.forEach((chip, k) => {
      let opacity, scale;
      const bright = 1;
      if (chip.ghost) {
        opacity = ghost;
        scale = 0.92 + 0.08 * ghost + 0.06 * Math.sin(ghost * PI);
        pos.copy(chip.home);
      } else {
        const local = clamp01((p * (n + spread) - k) / spread);
        const e = smooth(local);
        opacity = e;
        // The newest chip lands with a small overshoot instead of lighting up.
        scale = (0.6 + 0.4 * e) * (cursor && local > 0 && local < 1 ? 1 + 0.12 * Math.sin(local * PI) : 1);
        pos.set(chip.home.x * (0.55 + 0.45 * e), chip.home.y * (0.6 + 0.4 * e), chip.home.z * (0.55 + 0.45 * e));
      }
      any ||= opacity > 0.001;
      q.setFromAxisAngle(up, chip.angle);
      s.set(chip.width * scale, this.chipHeight * scale, 1);
      m.compose(pos, q, s);
      this.mesh.setMatrixAt(k, m);
      this.fade.setXY(k, opacity, bright);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.fade.needsUpdate = true;
    this.mesh.visible = any;
  }
}
