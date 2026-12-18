// PROTOTYPE. What "weighed in layers" means (owner, research design 34.4): a layer multiplies each
// token's numbers by its table of weights and adds them up, which gives new numbers; the next layer
// does the same with its own weights. A schematic of how such Models work in general: the values
// are shades, never digits, because KingsTurn cannot see GPT-4.1 mini's (34.1: no invented numbers).
import * as THREE from 'three';
import { THEMES } from './themes.js';
import { shownToken } from './stations.js';

const ROWS = 6; // tokens shown
const COLS = 8; // numbers shown per token
const CELLS = ROWS * COLS;
const SANS = "'Hanken Grotesk Variable', system-ui, sans-serif";
const HEADING = "'Bricolage Grotesque Variable', system-ui, sans-serif";
const CYCLE = 4.6; // seconds per layer once the first one is done

const vertex = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const fragment = /* glsl */ `
uniform sampler2D uTex; uniform vec4 uGrid; uniform vec2 uSize; uniform float uKind;
uniform float uSeed; uniform float uFill; uniform float uActive; uniform float uShow; uniform float uOpacity;
uniform vec3 uCellLo; uniform vec3 uCellHi; uniform vec3 uMark;
varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec4 base = texture2D(uTex, vUv);
  vec3 col = base.rgb;
  vec2 g = (vUv - uGrid.xy) / (uGrid.zw - uGrid.xy);
  if (uShow > 0.0 && g.x >= 0.0 && g.x <= 1.0 && g.y >= 0.0 && g.y <= 1.0) {
    vec2 cells = g * uSize;
    vec2 cell = floor(cells);
    cell.y = uSize.y - 1.0 - cell.y;
    vec2 f = fract(cells);
    float inner = step(0.1, f.x) * step(f.x, 0.9) * step(0.12, f.y) * step(f.y, 0.88);
    float ring = (1.0 - step(0.04, f.x) * step(f.x, 0.96) * step(0.05, f.y) * step(f.y, 0.95)) * (1.0 - inner);
    float v = hash(cell + uSeed * 17.0);
    float index = cell.y * uSize.x + cell.x;
    float current = floor(uFill);
    float shown = uShow;
    if (uKind > 1.5) {
      shown *= step(index + 0.5, uFill + 0.001);
      // A cell not yet written is an empty place for its number.
      col = mix(col, uCellLo, inner * uShow * (1.0 - shown) * 0.55);
    }
    col = mix(col, mix(uCellLo, uCellHi, 0.1 + 0.9 * v), inner * shown);
    float mark = 0.0;
    if (uKind < 0.5) mark = step(abs(cell.y - floor(current / 8.0)), 0.5);
    else if (uKind < 1.5) mark = step(abs(cell.x - mod(current, 8.0)), 0.5);
    else mark = step(abs(index - current), 0.5);
    col = mix(col, uMark, mark * uActive * uShow * (ring * 0.95 + inner * 0.22));
  }
  gl_FragColor = vec4(col, base.a * uOpacity);
}`;

function canvasTexture(width, height, draw) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  draw(c.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.userData.canvas = c;
  t.userData.draw = draw;
  return t;
}

export class WeightsStation {
  /** @param {{ tokens: string[], themeName: string, words: object, reducedMotion: () => boolean }} o */
  constructor({ tokens, themeName, words, reducedMotion }) {
    this.group = new THREE.Group();
    this.tokens = tokens.slice(-ROWS);
    this.words = words;
    this.reducedMotion = reducedMotion;
    this.progress = 0;
    this.loopStart = null;
    this.layer = 1;
    this.build(themeName);
  }

  build(themeName) {
    const t = THEMES[themeName].weights;
    this.theme = t;
    const W = this.words;
    const R = 3.1, front = 2.15, y = 0.14;
    const place = (mesh, x, yy, depth = 0) => {
      const a = x / R;
      mesh.position.set(Math.sin(a) * (R + depth), yy, front - R + Math.cos(a) * (R + depth));
      mesh.rotation.y = a;
      mesh.renderOrder = 18;
      mesh.userData.part = 'layers';
      this.group.add(mesh);
      return mesh;
    };
    this.panels = {
      numbers: this.panel({ width: 1.24, kind: 0, title: W.numbersTitle, note: W.numbersNote, rows: this.tokens, cols: COLS }),
      weights: this.panel({ width: 1.08, kind: 1, title: W.weightsTitle(1), note: W.weightsNote, rows: null, cols: COLS }),
      result: this.panel({ width: 1.24, kind: 2, title: W.resultTitle, note: W.resultNote, rows: this.tokens, cols: COLS }),
    };
    place(this.panels.numbers.mesh, -1.53, y);
    place(this.panels.weights.mesh, 0, y);
    place(this.panels.result.mesh, 1.53, y);
    // The weights of later layers, stacked behind this one: plain plates, no text.
    const plate = canvasTexture(320, 320, (g, w, h) => {
      g.beginPath();
      g.roundRect(3, 3, w - 6, h - 6, 18);
      g.fillStyle = t.plate;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = t.edge;
      g.stroke();
    });
    const { width: pw, height: ph } = this.panels.weights.mesh.geometry.parameters;
    this.stack = [1, 2].map((k) => {
      const ghost = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: plate, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      place(ghost, 0.08 * k, y + 0.08 * k, -0.18 * k);
      ghost.renderOrder = 17 - k;
      return ghost;
    });
    this.symbols = [
      place(this.symbol('×'), -0.76, y + 0.02),
      place(this.symbol('='), 0.76, y + 0.02),
    ];
    this.footer = place(this.caption(W.footer, W.footerNote, 3.3, 0.32), 0, -0.74);
    this.setProgress(this.progress, this.presence ?? 0, 0);
  }

  panel({ width, kind, title, note, rows, cols }) {
    const t = this.theme;
    const height = 1.16;
    const px = 640, py = Math.round((px * height) / width);
    const labelW = rows ? 132 : 0;
    const grid = { x0: 28 + labelW, y0: 150, x1: px - 28, y1: py - 24 };
    const draw = (g, w, h, titleText = title) => {
      g.clearRect(0, 0, w, h);
      g.beginPath();
      g.roundRect(3, 3, w - 6, h - 6, 34);
      g.fillStyle = t.plate;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = t.edge;
      g.stroke();
      g.fillStyle = t.title;
      g.font = `700 54px ${HEADING}`;
      g.textBaseline = 'alphabetic';
      g.fillText(titleText, 28, 70);
      g.fillStyle = t.muted;
      g.font = `500 34px ${SANS}`;
      g.fillText(note, 28, 118);
      if (rows) {
        g.font = `600 40px ${SANS}`;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.fillStyle = t.title;
        const rowH = (grid.y1 - grid.y0) / rows.length;
        rows.forEach((tok, i) => g.fillText(shownToken(tok), grid.x0 - 14, grid.y0 + rowH * (i + 0.5)));
        g.textAlign = 'left';
      }
    };
    const texture = canvasTexture(px, py, draw);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: texture },
        uGrid: { value: new THREE.Vector4(grid.x0 / px, 1 - grid.y1 / py, grid.x1 / px, 1 - grid.y0 / py) },
        uSize: { value: new THREE.Vector2(cols, rows ? rows.length : COLS) },
        uKind: { value: kind },
        uSeed: { value: 0 },
        uFill: { value: 0 },
        uActive: { value: 0 },
        uShow: { value: 1 },
        uOpacity: { value: 1 },
        uCellLo: { value: new THREE.Color(t.cellLo) },
        uCellHi: { value: new THREE.Color(t.cellHi) },
        uMark: { value: new THREE.Color(t.mark) },
      },
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    return { mesh, texture, draw };
  }

  symbol(glyph) {
    const t = this.theme;
    const texture = canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = t.title;
      g.font = `700 104px ${HEADING}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(glyph, w / 2, h / 2 + 4);
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  }

  caption(line, note, width, height) {
    const t = this.theme;
    const px = 1600, py = Math.round((px * height) / width);
    const texture = canvasTexture(px, py, (g, w, h) => {
      g.beginPath();
      g.roundRect(3, 3, w - 6, h - 6, h / 2 - 3);
      g.fillStyle = t.plate;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = t.edge;
      g.stroke();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = t.title;
      g.font = `600 44px ${SANS}`;
      g.fillText(line, w / 2, h * 0.3, w - 20);
      g.fillStyle = t.muted;
      g.font = `500 38px ${SANS}`;
      g.fillText(note, w / 2, h * 0.76, w - 20);
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  }

  rebuild(themeName) {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      child.material.uniforms?.uTex?.value.dispose();
      child.material.map?.dispose();
      child.material.dispose();
    }
    this.build(themeName);
  }

  setLayer(layer) {
    if (layer === this.layer) return;
    this.layer = layer;
    const p = this.panels.weights;
    const c = p.texture.userData.canvas;
    p.draw(c.getContext('2d'), c.width, c.height, this.words.weightsTitle(layer));
    p.texture.needsUpdate = true;
  }

  /**
   * ``p``: how far the first layer has got (0..1); ``presence``: how visible the station is.
   * Once the first layer is done the next ones follow by themselves, unless motion is reduced.
   */
  setProgress(p, presence, time) {
    this.progress = p;
    this.presence = presence;
    let fill = Math.min(1, Math.max(0, (p - 0.06) / 0.88)) * CELLS;
    let layer = 1;
    if (p >= 1 && !this.reducedMotion()) {
      this.loopStart ??= time;
      const elapsed = time - this.loopStart;
      const cycle = Math.floor(elapsed / CYCLE);
      const local = elapsed - cycle * CYCLE;
      layer = 1 + ((cycle + (local > 1.2 ? 1 : 0)) % 12);
      // Hold the finished layer for a moment, then the new numbers become the next layer's input.
      if (local > 1.2) fill = Math.min(1, (local - 1.2) / (CYCLE - 2.2)) * CELLS;
    } else if (p < 1) {
      this.loopStart = null;
    }
    this.setLayer(layer);
    const active = fill > 0 && fill < CELLS ? 1 : 0;
    const seeds = { numbers: layer === 1 ? 0 : 10 + layer - 1, weights: 100 + layer, result: 10 + layer };
    for (const [name, panel] of Object.entries(this.panels)) {
      const u = panel.mesh.material.uniforms;
      u.uSeed.value = seeds[name];
      u.uFill.value = Math.min(fill, CELLS - 0.001);
      u.uActive.value = active;
      u.uOpacity.value = presence;
      if (name === 'result') u.uShow.value = 1;
    }
    this.panels.result.mesh.material.uniforms.uFill.value = fill;
    this.stack.forEach((ghost, k) => { ghost.material.opacity = presence * (k === 0 ? 0.6 : 0.32); });
    for (const s of this.symbols) s.material.opacity = presence;
    this.footer.material.opacity = presence;
    this.group.visible = presence > 0.01;
  }
}
