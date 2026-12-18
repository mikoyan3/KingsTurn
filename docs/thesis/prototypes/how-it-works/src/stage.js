// PROTOTYPE. The space the pieces float in: renderer, light, atmosphere, post-processing, and the two
// quality modes (full on a discrete graphics card, lighter on integrated graphics).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { THEMES } from './themes.js';

/**
 * Renders the scene into its own multisampled target and copies it into the composer's buffer.
 * The composer's own targets stay single-sampled: three.js invalidates a multisampled buffer after
 * resolving it, so the bloom pass, which adds onto the read buffer, would otherwise add onto nothing.
 */
class MsaaRenderPass extends Pass {
  constructor(scene, camera, samples) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = false;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms),
      vertexShader: CopyShader.vertexShader,
      fragmentShader: CopyShader.fragmentShader,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    }));
  }

  setSamples(samples) {
    this.target.dispose();
    this.target.samples = samples;
  }

  setSize(width, height) {
    this.target.setSize(width, height);
  }

  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    this.copy.material.uniforms.tDiffuse.value = this.target.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.copy.render(renderer);
  }
}

export const QUALITY = {
  full: { name: 'full', dpr: 2, samples: 4, shadows: true, shadowSize: 2048, bloomScale: 1, dust: 360, segments: 180, sheen: true },
  light: { name: 'light', dpr: 1, samples: 0, shadows: false, shadowSize: 0, bloomScale: 0.5, dust: 110, segments: 72, sheen: false },
};

const INTEGRATED = /intel|iris|uhd|hd graphics|mesa|llvmpipe|swiftshader|software|basic render|adreno|mali|powervr|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics/i;

/** The graphics adapter's name and whether it looks integrated. */
export function detectGpu() {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') || probe.getContext('webgl');
  if (!gl) return { name: 'none', integrated: true };
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { name: String(name), integrated: INTEGRATED.test(String(name)) };
}

const linear = (hex) => new THREE.Color(hex);

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const skyFragment = /* glsl */ `
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBottom;
uniform vec3 uGlowA; uniform vec3 uGlowB; uniform vec3 uDirA; uniform vec3 uDirB;
uniform float uGlowAStr; uniform float uGlowBStr;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.85, h)) : mix(uMid, uBottom, smoothstep(0.0, 0.55, -h));
  float a = max(dot(d, normalize(uDirA)), 0.0);
  float b = max(dot(d, normalize(uDirB)), 0.0);
  col = mix(col, uGlowA, clamp(pow(a, 2.6) * uGlowAStr, 0.0, 1.0));
  col = mix(col, uGlowB, clamp(pow(b, 2.6) * uGlowBStr, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}`;

const groundFragment = /* glsl */ `
uniform vec3 uColour; uniform float uOpacity; uniform vec3 uPool; uniform float uPoolStr;
uniform float uShadow; uniform vec2 uShadowAt; uniform float uShadowSize;
varying vec2 vPos;
void main() {
  float d = length(vPos);
  float fade = 1.0 - smoothstep(6.0, 46.0, d);
  float contact = exp(-pow(length(vPos - uShadowAt) / uShadowSize, 2.0));
  float pool = exp(-pow(d / 7.0, 2.0));
  vec3 col = uColour + uPool * pool * uPoolStr;
  float alpha = fade * uOpacity;
  col = mix(col, col * 0.25, contact * uShadow);
  alpha = max(alpha, contact * uShadow * 0.9);
  gl_FragColor = vec4(col, alpha);
}`;

const groundVertex = /* glsl */ `
varying vec2 vPos;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPos = w.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const shaftFragment = /* glsl */ `
uniform vec3 uColour; uniform float uOpacity;
varying float vV; varying float vFacing;
void main() {
  float edge = pow(clamp(vFacing, 0.0, 1.0), 2.5);
  float along = smoothstep(0.0, 0.35, vV) * (1.0 - smoothstep(0.55, 1.0, vV));
  gl_FragColor = vec4(uColour, uOpacity * edge * along);
}`;

const shaftVertex = /* glsl */ `
varying float vV; varying float vFacing;
void main() {
  vV = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vFacing = abs(dot(n, normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`;

const dustVertex = /* glsl */ `
attribute float aSize; attribute float aSeed;
uniform float uTime; uniform float uPixelRatio; uniform float uMotion;
varying float vAlpha;
void main() {
  vec3 p = position;
  float t = uTime * uMotion;
  p.y += mod(t * (0.05 + aSeed * 0.08) + aSeed * 30.0, 22.0) - 11.0;
  p.x += sin(t * 0.13 + aSeed * 40.0) * 0.6;
  p.z += cos(t * 0.11 + aSeed * 17.0) * 0.6;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = -mv.z;
  gl_PointSize = aSize * uPixelRatio * (34.0 / dist);
  vAlpha = (1.0 - smoothstep(12.0, 60.0, dist)) * smoothstep(1.5, 4.0, dist);
}`;

const dustFragment = /* glsl */ `
uniform vec3 uColour; uniform float uOpacity;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  float a = 1.0 - smoothstep(0.0, 0.5, r);
  gl_FragColor = vec4(uColour, a * a * vAlpha * uOpacity);
}`;

// Film look: a little chromatic aberration at the edges, vignette, grain, and letterbox bars.
const CinematicShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.04 },
    uVignette: { value: 0.6 },
    uVignetteColour: { value: new THREE.Color('#000000') },
    uAberration: { value: 0.003 },
    uLetterbox: { value: 0 },
    uLetterboxColour: { value: new THREE.Color('#000000') },
    uFade: { value: 0 },
    uFadeColour: { value: new THREE.Color('#000000') },
    uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform float uTime; uniform float uGrain; uniform float uVignette;
uniform vec3 uVignetteColour; uniform float uAberration; uniform float uLetterbox; uniform vec3 uLetterboxColour;
uniform float uFade; uniform vec3 uFadeColour; uniform vec2 uRes;
varying vec2 vUv;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 c = vUv - 0.5;
  float r2 = dot(c, c);
  vec2 off = c * r2 * uAberration * 4.0;
  vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
  float v = 1.0 - smoothstep(0.28, 0.92, length(c * vec2(1.0, 1.12)));
  col = mix(uVignetteColour, col, mix(1.0, v, uVignette));
  float g = hash(vUv * uRes + floor(uTime * 24.0) * 7.13) - 0.5;
  col += g * uGrain;
  float bar = step(vUv.y, uLetterbox) + step(1.0 - uLetterbox, vUv.y);
  col = mix(col, uLetterboxColour, clamp(bar, 0.0, 1.0));
  col = mix(col, uFadeColour, uFade);
  gl_FragColor = vec4(col, 1.0);
}`,
};

export class Stage {
  constructor(canvas, { quality, themeName, reducedMotion }) {
    this.canvas = canvas;
    this.quality = quality;
    this.reducedMotion = reducedMotion;
    this.time = 0;
    this.tickers = new Set();
    this.frameTimes = [];
    this.lastFrame = performance.now();

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.dpr));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = quality.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;
    const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 400);
    camera.position.set(-6, 2, 13);
    this.camera = camera;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();

    this.buildSky();
    this.buildLights();
    this.buildGround();
    this.buildShaft();
    this.buildDust();
    this.buildComposer();
    this.setTheme(themeName);

    window.addEventListener('resize', () => this.resize());
  }

  buildSky() {
    this.skyUniforms = {
      uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uBottom: { value: new THREE.Color() },
      uGlowA: { value: new THREE.Color() }, uGlowB: { value: new THREE.Color() },
      uDirA: { value: new THREE.Vector3(-0.75, 0.45, -0.5) }, uDirB: { value: new THREE.Vector3(0.8, -0.25, -0.45) },
      uGlowAStr: { value: 0.5 }, uGlowBStr: { value: 0.4 },
    };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(300, 48, 24),
      new THREE.ShaderMaterial({ uniforms: this.skyUniforms, vertexShader: skyVertex, fragmentShader: skyFragment, side: THREE.BackSide, depthWrite: false, fog: false }),
    );
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.sky = sky;
    this.scene.add(sky);
    this.scene.fog = new THREE.FogExp2(0x000000, 0.015);
  }

  /** A studio rig that turns with the camera: key light front-left above, two rims behind. */
  buildLights() {
    const rigGroup = new THREE.Group();
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(-5.5, 17, 7.5);
    key.target.position.set(0, 3, 0);
    if (this.quality.shadows) {
      key.castShadow = true;
      key.shadow.mapSize.set(this.quality.shadowSize, this.quality.shadowSize);
      const s = key.shadow.camera;
      s.left = -10; s.right = 10; s.top = 16; s.bottom = -8; s.near = 2; s.far = 50;
      key.shadow.radius = 5;
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.02;
    }
    const rimA = new THREE.DirectionalLight(0x5d7dff, 3);
    rimA.position.set(-11, 5, -9);
    const rimB = new THREE.DirectionalLight(0xff8a3d, 2);
    rimB.position.set(11, 7, -8);
    const hemi = new THREE.HemisphereLight(0x3a4580, 0x0a0b16, 0.4);
    rigGroup.add(key, key.target, rimA, rimB);
    this.lightRig = rigGroup;
    this.lights = { key, rimA, rimB, hemi };
    this.scene.add(rigGroup, hemi);
  }

  /** Turns the light rig with the camera, so the piece is lit the same way from every side. */
  setLightAzimuth(az) {
    this.lightRig.rotation.y = az;
  }

  buildGround() {
    this.groundUniforms = {
      uColour: { value: new THREE.Color() }, uOpacity: { value: 0.5 }, uPool: { value: new THREE.Color() }, uPoolStr: { value: 0.5 },
      uShadow: { value: 0.5 }, uShadowAt: { value: new THREE.Vector2(0.1, -0.15) }, uShadowSize: { value: 2.0 },
    };
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(48, 96),
      new THREE.ShaderMaterial({ uniforms: this.groundUniforms, vertexShader: groundVertex, fragmentShader: groundFragment, transparent: true, depthWrite: false }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.75;
    ground.renderOrder = -5;
    this.ground = ground;
    this.scene.add(ground);
    // The floor gets only the soft contact shadow; real shadows fall between the slices.
  }

  buildShaft() {
    this.shaftUniforms = { uColour: { value: new THREE.Color() }, uOpacity: { value: 0.05 } };
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 5.2, 26, 64, 1, true),
      new THREE.ShaderMaterial({ uniforms: this.shaftUniforms, vertexShader: shaftVertex, fragmentShader: shaftFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
    );
    shaft.position.set(-1.2, 9.5, -1.5);
    shaft.rotation.z = -0.12;
    shaft.renderOrder = 5;
    this.shaft = shaft;
    this.scene.add(shaft);
  }

  /** Fine dust near the piece, catching the light: small, soft and slow, never a field of stars. */
  buildDust() {
    const count = 420;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = 2.5 + Math.pow(Math.random(), 1.6) * 13;
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = Math.random() * 22 - 4;
      positions[i * 3 + 2] = Math.sin(a) * r - 1;
      sizes[i] = Math.random() < 0.04 ? 5 + Math.random() * 5 : 1.2 + Math.random() * 1.8;
      seeds[i] = Math.random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setDrawRange(0, this.quality.dust);
    this.dustUniforms = {
      uTime: { value: 0 }, uPixelRatio: { value: this.renderer.getPixelRatio() }, uMotion: { value: this.reducedMotion ? 0 : 1 },
      uColour: { value: new THREE.Color() }, uOpacity: { value: 0.5 },
    };
    const dust = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms: this.dustUniforms, vertexShader: dustVertex, fragmentShader: dustFragment, transparent: true, depthWrite: false, fog: false }));
    dust.frustumCulled = false;
    dust.renderOrder = 6;
    this.dust = dust;
    this.scene.add(dust);
  }

  buildComposer() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
    const composer = new EffectComposer(this.renderer, target);
    composer.setPixelRatio(this.renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
    this.scenePass = new MsaaRenderPass(this.scene, this.camera, this.quality.samples);
    composer.addPass(this.scenePass);
    this.scenePass.setSize(size.x, size.y);
    const bloom = new UnrealBloomPass(new THREE.Vector2(size.x * this.quality.bloomScale, size.y * this.quality.bloomScale), 0.9, 0.6, 0.85);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    const cinematic = new ShaderPass(CinematicShader);
    composer.addPass(cinematic);
    this.composer = composer;
    this.bloom = bloom;
    this.cinematic = cinematic;
    cinematic.uniforms.uRes.value.set(size.x, size.y);
  }

  setTheme(name) {
    const t = THEMES[name];
    this.theme = t;
    const sky = t.sky;
    const u = this.skyUniforms;
    u.uTop.value.set(sky.top); u.uMid.value.set(sky.mid); u.uBottom.value.set(sky.bottom);
    u.uGlowA.value.set(sky.glowA); u.uGlowB.value.set(sky.glowB);
    u.uGlowAStr.value = sky.glowAStrength; u.uGlowBStr.value = sky.glowBStrength;
    this.scene.fog.color.set(t.fog.colour);
    this.scene.fog.density = t.fog.density;
    this.renderer.toneMappingExposure = t.exposure;
    this.scene.environmentIntensity = t.environment;
    const { key, rimA, rimB, hemi } = this.lights;
    key.color.set(t.key.colour); key.intensity = t.key.intensity;
    rimA.color.set(t.rimA.colour); rimA.intensity = t.rimA.intensity;
    rimB.color.set(t.rimB.colour); rimB.intensity = t.rimB.intensity;
    hemi.color.set(t.hemi.sky); hemi.groundColor.set(t.hemi.ground); hemi.intensity = t.hemi.intensity;
    const g = this.groundUniforms;
    g.uColour.value.set(t.ground.colour); g.uOpacity.value = t.ground.opacity; g.uPoolStr.value = t.ground.pool;
    g.uPool.value.set(t.seam.colour); g.uShadow.value = t.ground.shadow;
    if (this.shadowCatcher) this.shadowCatcher.material.opacity = name === 'dark' ? 0.45 : 0.22;
    this.shaftUniforms.uColour.value.set(t.shaft.colour);
    this.shaftUniforms.uOpacity.value = t.shaft.opacity;
    this.shaft.visible = t.shaft.opacity > 0;
    this.dustUniforms.uColour.value.set(t.dust.colour);
    this.dustUniforms.uOpacity.value = t.dust.opacity;
    this.dust.material.blending = t.dust.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.dust.material.needsUpdate = true;
    this.bloom.enabled = t.bloom.enabled;
    this.bloom.strength = t.bloom.strength;
    this.bloom.radius = t.bloom.radius;
    this.bloom.threshold = t.bloom.threshold;
    const c = this.cinematic.uniforms;
    c.uGrain.value = t.grain;
    c.uVignette.value = t.vignette.strength;
    c.uVignetteColour.value.set(t.vignette.colour);
    c.uAberration.value = t.aberration;
    c.uLetterboxColour.value.set(t.letterbox);
    c.uFadeColour.value.set(name === 'dark' ? '#05060f' : '#f6f5f1');
  }

  /** Changes the quality mode while running: pixel ratio, anti-aliasing, shadows, bloom, dust. */
  setQuality(quality) {
    this.quality = quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.dpr));
    this.dust.geometry.setDrawRange(0, quality.dust);
    this.dustUniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    if (!quality.shadows && this.lights.key.castShadow) {
      this.lights.key.castShadow = false;
      this.renderer.shadowMap.enabled = false;
      if (this.shadowCatcher) this.shadowCatcher.visible = false;
    }
    this.scenePass.setSamples(quality.samples);
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.bloom.setSize(size.x * this.quality.bloomScale, size.y * this.quality.bloomScale);
    this.cinematic.uniforms.uRes.value.set(size.x, size.y);
  }

  onTick(fn) { this.tickers.add(fn); return () => this.tickers.delete(fn); }

  start() {
    const loop = () => {
      const now = performance.now();
      const dt = Math.min((now - this.lastFrame) / 1000, 0.1);
      this.frameTimes.push(now - this.lastFrame);
      if (this.frameTimes.length > 240) this.frameTimes.shift();
      this.lastFrame = now;
      this.time += dt;
      this.dustUniforms.uTime.value = this.time;
      this.cinematic.uniforms.uTime.value = this.time;
      for (const fn of this.tickers) fn(dt, this.time);
      this.composer.render(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** Frames per second over the last ``n`` frames. */
  fps(n = 120) {
    const recent = this.frameTimes.slice(-n);
    if (!recent.length) return 0;
    const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
    return 1000 / mean;
  }
}
