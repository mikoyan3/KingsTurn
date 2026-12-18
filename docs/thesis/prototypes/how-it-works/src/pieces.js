// PROTOTYPE. A giant chess piece: a lathe of a Staunton profile, cut into slices that slide apart
// like an exploded product view (research design 34.2). Matte black in both themes.
import * as THREE from 'three';
import { THEMES } from './themes.js';

// --- Profile helpers: [radius, height] points, bottom to top --------------------------------------
const arc = (cx, cy, r, a0, a1, n = 10) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
const cubic = (p0, p1, p2, p3, n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ];
  });
const PI = Math.PI;

/** The Queen's profile (radius, height), 5.83 high, 1.6 wide at the foot. */
export function queenProfile() {
  const pts = [
    [0, 0], [1.5, 0],
    ...arc(1.5, 0.1, 0.1, -PI / 2, 0, 6),
    [1.6, 0.2],
    ...arc(1.5, 0.2, 0.1, 0, PI / 2, 6),
    [1.38, 0.3],
    ...arc(1.38, 0.4, 0.1, 1.5 * PI, 0.5 * PI, 10),
    ...arc(1.38, 0.6, 0.1, -PI / 2, PI / 2, 12),
    [1.2, 0.71],
    ...arc(1.12, 0.79, 0.08, -PI / 2, PI / 2, 10),
    ...cubic([1.06, 0.89], [0.78, 1.05], [0.52, 1.8], [0.46, 3.28], 40),
    [0.47, 3.42],
    ...cubic([0.47, 3.42], [0.5, 3.58], [0.7, 3.64], [0.86, 3.68], 12),
    ...arc(0.86, 3.74, 0.06, -PI / 2, PI / 2, 10),
    [0.68, 3.83],
    ...arc(0.64, 3.9, 0.07, -PI / 2, PI / 2, 10),
    [0.54, 4.02], [0.5, 4.1],
    ...cubic([0.5, 4.12], [0.5, 4.42], [0.8, 4.82], [1.02, 5.16], 28),
    [1.05, 5.21], [1.05, 5.26], [1.01, 5.3],
    [0.8, 5.29], [0.52, 5.255], [0.3, 5.245], [0.19, 5.26], [0.14, 5.31], [0.13, 5.34],
    ...arc(0, 5.58, 0.245, -1.08, PI / 2, 18),
  ];
  return dedupe(pts).map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
}

function dedupe(pts) {
  const out = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-4) out.push(p);
  }
  return out;
}

/** The radius where the profile first reaches height ``y`` (the profile rises there). */
export function radiusAt(profile, y) {
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1], b = profile[i];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) {
      const t = (y - a.y) / (b.y - a.y);
      return a.x + (b.x - a.x) * t;
    }
  }
  return 0;
}

/** The part of the profile between two heights, with the crossing points added. */
function clip(profile, y0, y1) {
  const out = [];
  for (let i = 0; i < profile.length; i++) {
    const p = profile[i];
    const prev = profile[i - 1];
    if (prev) {
      for (const cut of [y0, y1]) {
        if ((prev.y - cut) * (p.y - cut) < 0) {
          const t = (cut - prev.y) / (p.y - prev.y);
          out.push(new THREE.Vector2(prev.x + (p.x - prev.x) * t, cut));
        }
      }
    }
    if (p.y >= y0 - 1e-6 && p.y <= y1 + 1e-6) out.push(p.clone());
  }
  return out;
}

// --- Procedural textures -------------------------------------------------------------------------
let grainTexture;
function grain() {
  if (grainTexture) return grainTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 150 + Math.random() * 70;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  grainTexture = new THREE.CanvasTexture(c);
  grainTexture.wrapS = grainTexture.wrapT = THREE.RepeatWrapping;
  grainTexture.repeat.set(10, 6);
  return grainTexture;
}

let ringsTexture;
/** A machined cut face: fine concentric grooves, a few of them lit. */
function rings() {
  if (ringsTexture) return ringsTexture;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, s, s);
  for (let r = 6; r < s / 2; r += 5) {
    const lit = r > s * 0.36 ? 0.9 : r % 35 < 5 ? 0.55 : 0.07;
    g.strokeStyle = `rgba(255,255,255,${lit * (0.35 + 0.65 * (r / (s / 2)))})`;
    g.lineWidth = r > s * 0.47 ? 3 : 1;
    g.beginPath();
    g.arc(s / 2, s / 2, r, 0, PI * 2);
    g.stroke();
  }
  const fade = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  fade.addColorStop(0, 'rgba(0,0,0,0.85)');
  fade.addColorStop(0.75, 'rgba(0,0,0,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, s, s);
  ringsTexture = new THREE.CanvasTexture(c);
  ringsTexture.colorSpace = THREE.SRGBColorSpace;
  return ringsTexture;
}

// --- The piece ---------------------------------------------------------------------------------
const SEAM = 0.026;

export class Piece {
  /**
   * @param {object} o
   * @param {string} o.id
   * @param {THREE.Vector2[]} o.profile
   * @param {number[]} o.cuts heights where the piece is cut, bottom to top
   * @param {number} o.gap how far the slices move apart when the piece is open
   * @param {(slice: number, piece: Piece) => THREE.Object3D[]} [o.extras] meshes riding on a slice
   */
  constructor({ id, profile, cuts, gap, extras, quality, themeName }) {
    this.id = id;
    this.profile = profile;
    this.cuts = cuts;
    this.gap = gap;
    this.open = 0;
    this.group = new THREE.Group();
    this.group.name = id;
    this.top = profile[profile.length - 1].y;
    const t = THEMES[themeName];

    this.slices = [];
    const bounds = [0, ...cuts, this.top];
    const segments = quality.segments;
    for (let i = 0; i < bounds.length - 1; i++) {
      const y0 = bounds[i], y1 = bounds[i + 1];
      const slice = new THREE.Group();
      slice.name = `${id}-slice-${i}`;
      const material = this.pieceMaterial(t, quality);
      const side = new THREE.Mesh(new THREE.LatheGeometry(clip(profile, y0, y1), segments), material);
      side.castShadow = true;
      side.receiveShadow = true;
      side.userData.part = `${id}`;
      slice.add(side);
      const capMaterial = this.capMaterial(t);
      if (i > 0) slice.add(this.cap(radiusAt(profile, y0), y0, false, capMaterial, segments));
      if (i < bounds.length - 2) slice.add(this.cap(radiusAt(profile, y1), y1, true, capMaterial, segments));
      for (const extra of extras?.(i, this) ?? []) {
        extra.traverse?.((o) => {
          if (o.isMesh) {
            o.material = material;
            o.castShadow = true;
            o.userData.part = id;
          }
        });
        slice.add(extra);
      }
      this.group.add(slice);
      this.slices.push({ group: slice, material, capMaterial, y0, y1 });
    }

    // Light in the seams: a thin ring of light inside each cut.
    this.seams = cuts.map((y) => {
      const r = radiusAt(profile, y);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(Math.max(0.05, r - 0.006), 0.0105, 8, Math.max(64, segments)),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(t.seam.colour).multiplyScalar(t.seam.intensity), transparent: true, toneMapped: true }),
      );
      ring.rotation.x = PI / 2;
      ring.userData.part = id;
      this.group.add(ring);
      return { ring, y, r };
    });

    // Gap lights: lit when the piece is open, so the cut faces and inner surfaces catch light.
    this.gapLights = cuts.map(() => {
      const light = new THREE.PointLight(0x88aaff, 0, 5.5, 1.6);
      this.group.add(light);
      return light;
    });
    this.seamGlow = 1;
    this.applyOpen();
  }

  pieceMaterial(t, quality) {
    const params = {
      color: new THREE.Color(t.piece.colour),
      roughness: t.piece.roughness,
      metalness: 0,
      roughnessMap: grain(),
      bumpMap: grain(),
      bumpScale: 0.35,
    };
    if (quality.sheen) {
      return new THREE.MeshPhysicalMaterial({ ...params, specularIntensity: 0.4, sheen: t.piece.sheen, sheenRoughness: t.piece.sheenRoughness, sheenColor: new THREE.Color(t.piece.sheenColour) });
    }
    return new THREE.MeshStandardMaterial(params);
  }

  capMaterial(t) {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(t.cap.colour),
      roughness: t.cap.roughness,
      metalness: 0.35,
      emissive: new THREE.Color(t.seam.colour),
      emissiveMap: rings(),
      emissiveIntensity: 0.4,
    });
  }

  cap(radius, y, facingUp, material, segments) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(radius, segments), material);
    cap.rotation.x = facingUp ? -PI / 2 : PI / 2;
    cap.position.y = y;
    cap.receiveShadow = true;
    cap.userData.part = this.id;
    return cap;
  }

  setTheme(name, quality) {
    const t = THEMES[name];
    for (const s of this.slices) {
      s.material.color.set(t.piece.colour);
      s.material.roughness = t.piece.roughness;
      if (s.material.isMeshPhysicalMaterial && quality.sheen) {
        s.material.sheen = t.piece.sheen;
        s.material.sheenRoughness = t.piece.sheenRoughness;
        s.material.sheenColor.set(t.piece.sheenColour);
      }
      s.capMaterial.color.set(t.cap.colour);
      s.capMaterial.roughness = t.cap.roughness;
    }
    this.seamColour = new THREE.Color(t.seam.colour);
    this.seamIntensity = t.seam.intensity;
    this.applyOpen();
  }

  /** How far slice ``i`` has moved up at openness ``o`` (0 closed, 1 open). */
  offset(i, o = this.open) {
    return i * (SEAM + (this.gap - SEAM) * o);
  }

  /** The middle of gap ``i`` (between slice i and i + 1), in the piece's own coordinates. */
  gapCentre(i, o = this.open) {
    return this.cuts[i] + (this.offset(i, o) + this.offset(i + 1, o)) / 2;
  }

  /** The top of the piece in its own coordinates. */
  topAt(o = this.open) {
    return this.top + this.offset(this.slices.length - 1, o);
  }

  setOpen(o) {
    this.open = o;
    this.applyOpen();
  }

  applyOpen() {
    const o = this.open;
    this.slices.forEach((s, i) => {
      s.group.position.y = this.offset(i, o);
      s.group.rotation.y = i * 0.16 * o;
      s.capMaterial.emissiveIntensity = (0.2 + 0.5 * o) * (this.capBoost ?? 1);
    });
    const colour = this.seamColour ?? new THREE.Color('#bcd0ff');
    const intensity = this.seamIntensity ?? 3;
    this.seams.forEach((s, i) => {
      s.ring.position.y = s.y + (this.offset(i, o) + this.offset(i + 1, o)) / 2;
      s.ring.material.opacity = Math.max(0, 1 - o * 3) * this.seamGlow;
      s.ring.visible = s.ring.material.opacity > 0.01;
      s.ring.material.color.copy(colour).multiplyScalar(intensity);
      s.ring.scale.setScalar(1);
    });
    this.gapLights.forEach((light, i) => {
      light.position.set(0, this.gapCentre(i, o), 0.2);
      light.intensity = 3.2 * o * o;
    });
  }

  /** Every mesh that can be clicked, for the raycaster. */
  pickables() {
    const out = [];
    this.group.traverse((o) => {
      if (o.isMesh && o.userData.part) out.push(o);
    });
    return out;
  }

  setHover(on) {
    for (const s of this.slices) s.material.emissive?.set(on ? '#1b2040' : '#000000');
  }
}

/** The Queen's crown: eight small balls on the rim, riding on the top slice. */
export function queenExtras(sliceIndex, cutsCount) {
  if (sliceIndex !== cutsCount) return [];
  const crown = new THREE.Group();
  const ball = new THREE.SphereGeometry(0.105, 20, 14);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * PI * 2 + PI / 8;
    const m = new THREE.Mesh(ball);
    m.position.set(Math.cos(a) * 0.97, 5.36, Math.sin(a) * 0.97);
    crown.add(m);
  }
  return [crown];
}
