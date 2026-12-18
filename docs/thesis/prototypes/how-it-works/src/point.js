// PROTOTYPE. The one shiny point of light the reader follows, and the channels it travels through.
// Blue: text on its way to the Model. Orange: text the Model wrote (research design 34.2).
import * as THREE from 'three';
import { DATA_COLOURS } from './themes.js';

function haloTexture() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const trailVertex = /* glsl */ `
attribute float aAge;
uniform float uPixelRatio; uniform float uSize;
varying float vAge;
void main() {
  vAge = aAge;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uPixelRatio * (1.0 - aAge * 0.85) * (10.0 / -mv.z);
}`;
const trailFragment = /* glsl */ `
uniform vec3 uColour; uniform float uOpacity;
varying float vAge;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = 1.0 - smoothstep(0.0, 0.5, r);
  gl_FragColor = vec4(uColour, a * (1.0 - vAge) * uOpacity);
}`;

export class LightPoint {
  constructor({ themeName, pixelRatio }) {
    this.group = new THREE.Group();
    this.colourMix = 0; // 0 blue (to the Model), 1 orange (by the Model)
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.core.userData.part = 'point';
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), transparent: true, depthWrite: false }));
    this.halo.scale.setScalar(1.1);
    this.halo.renderOrder = 30;
    this.light = new THREE.PointLight(0xffffff, 6, 5, 1.6);
    this.group.add(this.core, this.halo, this.light);

    const n = 48;
    this.history = Array.from({ length: n }, () => new THREE.Vector3());
    const positions = new Float32Array(n * 3);
    const ages = new Float32Array(n).map((_, i) => i / (n - 1));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aAge', new THREE.BufferAttribute(ages, 1));
    this.trailUniforms = { uColour: { value: new THREE.Color() }, uOpacity: { value: 0.8 }, uPixelRatio: { value: pixelRatio }, uSize: { value: 14 } };
    this.trail = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms: this.trailUniforms, vertexShader: trailVertex, fragmentShader: trailFragment, transparent: true, depthWrite: false }));
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 29;
    this.setTheme(themeName);
  }

  setTheme(themeName) {
    this.themeName = themeName;
    this.dark = themeName === 'dark';
    const blend = this.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.halo.material.blending = blend;
    this.trail.material.blending = blend;
    this.halo.material.needsUpdate = true;
    this.trail.material.needsUpdate = true;
    this.applyColour();
  }

  setColourMix(m) {
    this.colourMix = m;
    this.applyColour();
  }

  applyColour() {
    const c = DATA_COLOURS[this.themeName];
    const colour = new THREE.Color(c.toModel).lerp(new THREE.Color(c.byModel), this.colourMix);
    this.colour = colour;
    this.core.material.color.copy(colour).lerp(new THREE.Color('#ffffff'), this.dark ? 0.55 : 0.0).multiplyScalar(this.dark ? 7 : 1);
    this.halo.material.color.copy(colour).multiplyScalar(this.dark ? 2.2 : 1);
    this.halo.material.opacity = this.dark ? 0.95 : 0.6;
    this.haloSize = this.dark ? 1.1 : 1.35;
    this.coreSize = this.dark ? 1 : 1.3;
    this.light.color.copy(colour);
    this.light.intensity = (this.dark ? 3.2 : 2.2) * (this.visibleFactor ?? 1);
    this.trailUniforms.uColour.value.copy(colour).multiplyScalar(this.dark ? 2.5 : 1);
    this.trailUniforms.uOpacity.value = this.dark ? 0.75 : 0.5;
  }

  /** Fades the point (and its light and trail) in or out; 0 hides it. */
  setVisible(v) {
    this.visibleFactor = v;
    this.group.visible = v > 0.01;
    this.trail.visible = v > 0.01;
    this.light.intensity = (this.dark ? 3.2 : 2.2) * v;
    this.core.material.transparent = true;
    this.core.material.opacity = v;
    this.halo.material.opacity = (this.dark ? 0.95 : 0.6) * v;
    this.trailUniforms.uOpacity.value = (this.dark ? 0.75 : 0.5) * v;
  }

  /** Moves the point to ``position`` (world) and records the trail. */
  place(position, time) {
    this.group.position.copy(position);
    const pulse = 1 + 0.08 * Math.sin(time * 5.2);
    this.core.scale.setScalar(this.coreSize * pulse);
    this.halo.scale.setScalar(this.haloSize * pulse);
    this.history.pop();
    this.history.unshift(position.clone());
    const pos = this.trail.geometry.attributes.position;
    this.history.forEach((p, i) => pos.setXYZ(i, p.x, p.y, p.z));
    pos.needsUpdate = true;
  }

  /** Puts the whole trail at one place (after a jump), so no streak is drawn. */
  resetTrail(position) {
    this.history.forEach((p) => p.copy(position));
  }
}

const channelVertex = /* glsl */ `
varying float vU; varying float vFacing;
void main() {
  vU = uv.x;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vFacing = abs(dot(n, normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`;
const channelFragment = /* glsl */ `
uniform vec3 uColour; uniform float uOpacity; uniform float uTime; uniform float uFlow; uniform float uDark;
uniform float uFadeStart; uniform float uFadeEnd;
varying float vU; varying float vFacing;
void main() {
  float startFade = uFadeStart <= 0.0 ? 1.0 : smoothstep(0.0, uFadeStart, vU);
  float endFade = uFadeEnd >= 1.0 ? 1.0 : 1.0 - smoothstep(uFadeEnd, 1.0, vU);
  float ends = startFade * endFade;
  float pulse = smoothstep(0.86, 1.0, fract(vU * 14.0 - uTime * 0.6 * uFlow));
  float rim = mix(pow(clamp(1.0 - vFacing, 0.0, 1.0), 1.5), 1.0, 1.0 - uDark);
  float core = 0.28 + 0.72 * pulse;
  float alpha = ends * uOpacity * mix(core * (0.35 + 0.65 * rim), 0.85, 1.0 - uDark);
  vec3 col = uColour * mix(0.6 + 1.6 * pulse, 1.0, 1.0 - uDark);
  gl_FragColor = vec4(col, alpha);
}`;

/** A visible channel between two wholes: a thin tube with light flowing along it. */
export class Channel {
  constructor({ points, radius = 0.035, colourKey = 'toModel', themeName, fadeStart = 0.25, fadeEnd = 0.92 }) {
    this.curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    this.colourKey = colourKey;
    this.uniforms = {
      uColour: { value: new THREE.Color() }, uOpacity: { value: 0.9 }, uTime: { value: 0 }, uFlow: { value: 1 }, uDark: { value: 1 },
      uFadeStart: { value: fadeStart }, uFadeEnd: { value: fadeEnd },
    };
    this.mesh = new THREE.Mesh(
      new THREE.TubeGeometry(this.curve, 260, radius, 10, false),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: channelVertex, fragmentShader: channelFragment, transparent: true, depthWrite: false }),
    );
    this.mesh.renderOrder = 10;
    this.mesh.userData.part = 'channel';
    this.setTheme(themeName);
  }

  setTheme(themeName) {
    const dark = themeName === 'dark';
    this.uniforms.uColour.value.set(DATA_COLOURS[themeName][this.colourKey]);
    this.uniforms.uDark.value = dark ? 1 : 0;
    this.baseOpacity = dark ? 0.95 : 0.55;
    this.uniforms.uOpacity.value = this.baseOpacity;
    this.mesh.material.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.mesh.material.needsUpdate = true;
  }

  tick(time) {
    this.uniforms.uTime.value = time;
  }

  /** How present the channel is (1 normal, lower while the camera is inside a whole). */
  setPresence(p) {
    this.uniforms.uOpacity.value = this.baseOpacity * p;
    this.mesh.visible = p > 0.01;
  }
}
