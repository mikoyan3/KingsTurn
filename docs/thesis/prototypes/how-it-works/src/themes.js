// PROTOTYPE. The two themes, each designed on its own (research design 34.1): dark is light on deep
// purple-blue, light is ink on off-white. The pieces are the black set, matte, in both (owner, 34.2).
// Colours are the app's tokens (frontend/src/index.css) where the app has one.

export const DATA_COLOURS = {
  dark: { toModel: '#6f8cff', byModel: '#ff7a1f', referee: '#3fcf8e', idle: '#c9d4ff' },
  light: { toModel: '#2f55d4', byModel: '#c4540f', referee: '#1f8a5b', idle: '#5a6cc8' },
};

export const THEMES = {
  dark: {
    name: 'dark',
    css: 'dark',
    // Background: the app's #141833 with its blue glow top-left and orange glow bottom-right.
    sky: { top: '#090b1e', mid: '#11142c', bottom: '#0a0c20', glowA: '#27307c', glowB: '#7a3c17', glowAStrength: 0.45, glowBStrength: 0.2 },
    fog: { colour: '#10132a', density: 0.012 },
    exposure: 1.0,
    // Only light sources bloom (seams, the point, the sockets, the channels' pulses): never text.
    bloom: { enabled: true, strength: 0.6, radius: 0.42, threshold: 1.1 },
    environment: 0.12,
    key: { colour: '#fff3e6', intensity: 2.8 },
    rimA: { colour: '#7d95ff', intensity: 3.4 },
    rimB: { colour: '#ff9450', intensity: 2.6 },
    hemi: { sky: '#232a52', ground: '#07080d', intensity: 0.18 },
    piece: { colour: '#1d1e24', roughness: 0.9, sheen: 0.3, sheenColour: '#5d6273', sheenRoughness: 0.75 },
    cap: { colour: '#0b0c11', roughness: 0.5 },
    seam: { colour: '#d7e0ff', intensity: 2.3 },
    ground: { colour: '#161a3a', opacity: 0.5, pool: 0.35, shadow: 0.6 },
    shaft: { colour: '#9fb2ff', opacity: 0 },
    dust: { colour: '#cfd8ff', opacity: 0.22, additive: true },
    grain: 0.045,
    vignette: { strength: 0.62, colour: '#04050d' },
    aberration: 0.0035,
    letterbox: '#05060f',
    // Chips as the app's badge: a solid pill, a thin coloured edge, plain white text (owner, 34.4).
    chip: { toModelFill: '#1b2350', toModelEdge: '#6f8cff', toModelText: '#ffffff',
            byModelFill: '#3a1d1f', byModelEdge: '#f97316', byModelText: '#ffffff' },
    weights: { plate: '#161b3d', edge: 'rgba(255,255,255,0.22)', title: '#ffffff', muted: '#c3c8e6',
               cellLo: '#1f2550', cellHi: '#8ea4ff', mark: '#ffffff' },
  },
  light: {
    name: 'light',
    css: 'light',
    // Background: the app's #fafaf7 with the same glows, as ink on paper rather than light.
    sky: { top: '#eef0f7', mid: '#f6f5f1', bottom: '#efe9e1', glowA: '#9fb3f5', glowB: '#f6c39a', glowAStrength: 0.42, glowBStrength: 0.38 },
    fog: { colour: '#efeee9', density: 0.006 },
    exposure: 1.0,
    bloom: { enabled: false, strength: 0.0, radius: 0.4, threshold: 2.0 },
    environment: 0.3,
    key: { colour: '#ffffff', intensity: 2.5 },
    rimA: { colour: '#dfe5ff', intensity: 2.2 },
    rimB: { colour: '#ffe2cc', intensity: 1.8 },
    hemi: { sky: '#ffffff', ground: '#b9b4aa', intensity: 0.4 },
    piece: { colour: '#121317', roughness: 0.9, sheen: 0.32, sheenColour: '#6c7080', sheenRoughness: 0.7 },
    cap: { colour: '#0e0f13', roughness: 0.48 },
    seam: { colour: '#4a74ff', intensity: 1.15 },
    ground: { colour: '#e7e5df', opacity: 0.75, pool: 0.0, shadow: 0.55 },
    shaft: { colour: '#ffffff', opacity: 0.0 },
    dust: { colour: '#3b3d4a', opacity: 0.22, additive: false },
    grain: 0.028,
    vignette: { strength: 0.28, colour: '#c9c6bd' },
    aberration: 0.0018,
    letterbox: '#111114',
    chip: { toModelFill: '#ffffff', toModelEdge: '#3a5fdc', toModelText: '#111114',
            byModelFill: '#ffffff', byModelEdge: '#c4540f', byModelText: '#111114' },
    weights: { plate: '#ffffff', edge: 'rgba(0,0,0,0.14)', title: '#111114', muted: '#4a4d5e',
               cellLo: '#e9ecf6', cellHi: '#2f55d4', mark: '#111114' },
  },
};
