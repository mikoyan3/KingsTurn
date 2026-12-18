// PROTOTYPE (throwaway): the "How it works" page, research design 34.2. One whole built so far: the
// Queen (the Model), closed and opened, with the point of light moving through it.
import * as THREE from 'three';
import { Stage, QUALITY, detectGpu } from './stage.js';
import { Piece, queenProfile, queenExtras } from './pieces.js';
import { TokenRibbon, shownToken } from './stations.js';
import { WeightsStation } from './weights.js';
import { LightPoint, Channel } from './point.js';
import { TEXT } from './text.js';
import { DATA_COLOURS } from './themes.js';
import REAL from '../data/real-turn.json';
import TOKENS from '../data/tokens.json';

// ---------------------------------------------------------------- settings
const params = new URLSearchParams(location.search);
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const gpu = detectGpu();
const forcedQuality = params.get('quality');
const state = {
  theme: params.get('theme') === 'light' ? 'light' : 'dark',
  reducedMotion: params.has('motion') ? params.get('motion') === 'reduced' : motionQuery.matches,
  qualityAuto: !forcedQuality,
  step: 0,
  card: null,
  overview: false,
  lookInside: false,
};
let quality = forcedQuality === 'light' ? QUALITY.light : forcedQuality === 'full' ? QUALITY.full : gpu.integrated ? QUALITY.light : QUALITY.full;

const htmlClass = () => { document.documentElement.className = `${state.theme}${quality.name === 'light' ? ' lite' : ''}`; };
htmlClass();
const canvas = document.getElementById('scene');
const stage = new Stage(canvas, { quality, themeName: state.theme, reducedMotion: state.reducedMotion });
const { scene, camera } = stage;

// ---------------------------------------------------------------- the Queen
const CUTS = [0.92, 3.5, 4.12];
const queen = new Piece({
  id: 'queen',
  profile: queenProfile(),
  cuts: CUTS,
  gap: 1.9,
  quality,
  themeName: state.theme,
  extras: (i) => queenExtras(i, CUTS.length),
});
queen.setTheme(state.theme, quality);
scene.add(queen.group);

// Entry socket on the foot, facing the incoming channel; exit socket on top of the crown.
const socketMaterial = () => new THREE.MeshBasicMaterial({ color: 0xffffff });
const GATE_DIR = new THREE.Vector3(-0.93, 0.0, -0.36).normalize();
const gateIn = new THREE.Group();
{
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 12, 40), socketMaterial());
  const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 32), new THREE.MeshStandardMaterial({ color: 0x0b0c12, roughness: 0.4, metalness: 0.6 }));
  plug.rotation.x = Math.PI / 2;
  gateIn.add(ring, plug);
  gateIn.position.copy(GATE_DIR.clone().multiplyScalar(1.605)).setY(0.155);
  gateIn.lookAt(gateIn.position.clone().add(GATE_DIR));
  ring.userData.part = 'gateIn';
  plug.userData.part = 'gateIn';
  scene.add(gateIn);
}
const gateOut = new THREE.Group();
{
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 12, 40), socketMaterial());
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.01;
  ring.userData.part = 'gateOut';
  gateOut.add(ring);
  queen.slices[queen.slices.length - 1].group.add(gateOut);
  gateOut.position.y = queen.top - 0.005;
}

// ---------------------------------------------------------------- channels
// The channel in comes from far behind (where the AI setup's Bishop will stand) down to the foot.
const inPoints = [
  new THREE.Vector3(-16, 13, -52), new THREE.Vector3(-11, 8.5, -27), new THREE.Vector3(-6.8, 3.4, -10),
  new THREE.Vector3(-3.7, 0.7, -2.8), GATE_DIR.clone().multiplyScalar(2.4).setY(0.17), GATE_DIR.clone().multiplyScalar(1.66).setY(0.155),
];
const channelIn = new Channel({ points: inPoints, colourKey: 'toModel', themeName: state.theme, fadeStart: 0.3, fadeEnd: 1.01, radius: 0.04 });
scene.add(channelIn.mesh);
// The channel out rises from the crown and goes back to the right (where the Tools' Knight will stand).
const outPoints = [
  new THREE.Vector3(0, queen.top + 0.02, 0), new THREE.Vector3(0, queen.top + 0.75, 0), new THREE.Vector3(1.4, queen.top + 1.6, -0.3),
  new THREE.Vector3(6, queen.top + 1.9, -1.8), new THREE.Vector3(15, queen.top + 1.2, -5.5), new THREE.Vector3(30, queen.top - 0.6, -12),
];
const channelOut = new Channel({ points: outPoints, colourKey: 'byModel', themeName: state.theme, fadeStart: -0.01, fadeEnd: 0.7, radius: 0.04 });
scene.add(channelOut.mesh);

// ---------------------------------------------------------------- stations inside the gaps
const turnTokens = TOKENS.turnMessage.map((t) => t.text);
const replyTokens = TOKENS.replies.list.map((t) => t.text);
// The ribbons stand in front of the piece on a flat arc, so every chip faces the reader.
const tokenRibbon = new TokenRibbon({ tokens: turnTokens, styleKey: 'toModel', themeName: state.theme, radius: 3.4, front: 2.0, rowLength: 3.9, chipHeight: 0.2, rowGap: 0.07 });
const weights = new WeightsStation({ tokens: turnTokens, themeName: state.theme, words: TEXT.weights, reducedMotion: () => state.reducedMotion });
const writingRibbon = new TokenRibbon({ tokens: replyTokens, styleKey: 'byModel', themeName: state.theme, radius: 3.4, front: 2.0, rowLength: 3.7, chipHeight: 0.21, rowGap: 0.08, ghost: '</tool_call>' });
tokenRibbon.setPart('tokens');
writingRibbon.setPart('writing');
scene.add(tokenRibbon.group, weights.group, writingRibbon.group);
// Chips and plates are drawn with the app's fonts: draw them again once the fonts are ready.
document.fonts.ready.then(() => {
  tokenRibbon.rebuild(state.theme);
  writingRibbon.rebuild(state.theme);
  weights.rebuild(state.theme);
});

// ---------------------------------------------------------------- the point
const point = new LightPoint({ themeName: state.theme, pixelRatio: stage.renderer.getPixelRatio() });
scene.add(point.group, point.trail);

// Animated values the frame reads.
const vals = { open: 0, s: 0, colour: 0, tokens: 0, layers: 0, writing: 0, ghost: 0, pointOn: 1, seamIgnite: 1, light: 1 };

/** The route of the point through this whole, in world coordinates at the current openness. */
function route() {
  const o = vals.open;
  const outLift = queen.offset(queen.slices.length - 1, o);
  const sample = (u) => channelOut.curve.getPoint(u).add(new THREE.Vector3(0, outLift, 0));
  return [
    gateIn.position.clone().add(GATE_DIR.clone().multiplyScalar(0.12)),
    new THREE.Vector3(-0.55, 0.55, 0.12),
    new THREE.Vector3(0, queen.gapCentre(0, o), 0),
    new THREE.Vector3(0, queen.gapCentre(1, o), 0),
    new THREE.Vector3(0, queen.gapCentre(2, o), 0),
    new THREE.Vector3(0, queen.topAt(o) + 0.12, 0),
    sample(0.06), sample(0.14), sample(0.3), sample(0.45),
  ];
}
const routeCurve = new THREE.CatmullRomCurve3(route(), false, 'centripetal');
function pointAt(s) {
  routeCurve.points = route();
  const n = routeCurve.points.length - 1;
  return routeCurve.getPoint(THREE.MathUtils.clamp(s / n, 0, 1));
}

// ---------------------------------------------------------------- steps
const STEPS = [
  { id: 'queen.gate', open: 0, s: 0, colour: 0, tokens: 0, layers: 0, writing: 0, ghost: 0, camera: 'closedHero' },
  { id: 'queen.tokens', open: 1, s: 2, colour: 0, tokens: 1, layers: 0, writing: 0, ghost: 0, camera: 'tokens' },
  { id: 'queen.layers', open: 1, s: 3, colour: 0, tokens: 1, layers: 1, writing: 0, ghost: 0, camera: 'layers' },
  { id: 'queen.writing', open: 1, s: 4, colour: 1, tokens: 1, layers: 1, writing: 1, ghost: 0, camera: 'writing' },
  { id: 'queen.request', open: 1, s: 5, colour: 1, tokens: 1, layers: 1, writing: 1, ghost: 1, camera: 'request' },
  { id: 'queen.exit', open: 0, s: 8.6, colour: 1, tokens: 0, layers: 0, writing: 0, ghost: 0, camera: 'exit' },
];

// ---------------------------------------------------------------- camera rig
const rig = { target: new THREE.Vector3(0, 2.75, 0), az: -0.52, polar: 1.6, radius: 15.5 };
const userOffset = { az: 0, polar: 0, zoom: 1 };
function framing(key) {
  const g = (i) => queen.gapCentre(i, 1);
  switch (key) {
    case 'closedHero': return { target: new THREE.Vector3(0, 2.7, 0), az: -0.5, polar: 1.62, radius: 19.5 };
    case 'tokens': return { target: new THREE.Vector3(Math.sin(-0.18) * 1.2, g(0) - 0.05, Math.cos(-0.18) * 1.2), az: -0.18, polar: 1.47, radius: 9.4 };
    case 'layers': return { target: new THREE.Vector3(0, g(1) - 0.12, 1.6), az: 0.0, polar: 1.5, radius: 7.5 };
    case 'writing': return { target: new THREE.Vector3(Math.sin(0.24) * 1.2, g(2) - 0.05, Math.cos(0.24) * 1.2), az: 0.24, polar: 1.47, radius: 9.0 };
    case 'request': return { target: new THREE.Vector3(0, g(2) + 1.1, 0), az: 0.42, polar: 1.45, radius: 12.5 };
    case 'exit': return { target: new THREE.Vector3(3.5, 5.2, -1.5), az: 0.2, polar: 1.52, radius: 26 };
    case 'wide': return { target: new THREE.Vector3(0, 5.6, 0), az: -0.38, polar: 1.36, radius: 31 };
    case 'overview': return { target: new THREE.Vector3(2, 4, -3), az: -0.25, polar: 1.36, radius: 58 };
    case 'intro': return { target: new THREE.Vector3(0, 0.9, 0), az: -0.95, polar: 1.72, radius: 6.2 };
    default: return framing('closedHero');
  }
}
function setRig(f) {
  rig.target.copy(f.target); rig.az = f.az; rig.polar = f.polar; rig.radius = f.radius;
}
function flyTo(key, duration = 2.4, delay = 0) {
  const from = { target: rig.target.clone(), az: rig.az, polar: rig.polar, radius: rig.radius };
  const to = framing(key);
  let daz = to.az - from.az;
  daz = Math.atan2(Math.sin(daz), Math.cos(daz));
  return animate('camera', 0, 1, duration, (k) => {
    rig.target.lerpVectors(from.target, to.target, k);
    rig.az = from.az + daz * k;
    rig.polar = from.polar + (to.polar - from.polar) * k;
    // A crane move: the camera rises a little away from the subject mid-flight.
    rig.radius = from.radius + (to.radius - from.radius) * k + Math.sin(k * Math.PI) * Math.min(from.radius, to.radius) * 0.12;
  }, { delay, ease: easeFilm });
}

// ---------------------------------------------------------------- tweens
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeFilm = (t) => { const a = t * t * (3 - 2 * t); return a * a * (3 - 2 * a); };
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const linear = (t) => t;
const tweens = new Map();
function animate(key, from, to, duration, onUpdate, { ease = easeInOutCubic, delay = 0 } = {}) {
  const old = tweens.get(key);
  if (old) old.resolve();
  return new Promise((resolve) => {
    if (state.reducedMotion || duration <= 0) {
      tweens.delete(key);
      onUpdate(to, 1);
      resolve();
      return;
    }
    tweens.set(key, { from, to, duration, t: -delay, onUpdate, ease, resolve });
  });
}
function tweenVal(name, to, duration, opts = {}) {
  return animate(`v.${name}`, vals[name], to, duration, (v) => { vals[name] = v; }, opts);
}

// ---------------------------------------------------------------- UI
const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function buildUi() {
  $('#brand').innerHTML = `<span class="brand-name">${TEXT.brand}</span><span class="brand-sep"></span><span class="brand-page">${TEXT.page}</span><span class="badge">${TEXT.badge}</span>`;
  $('#prev').textContent = `← ${TEXT.controls.previous}`;
  $('#next').textContent = `${TEXT.controls.next} →`;
  $('#reset').textContent = TEXT.controls.reset;
  $('#overview').textContent = TEXT.controls.overview;
  $('#inside').textContent = TEXT.controls.lookInside;
  $('#keys').textContent = TEXT.controls.keys;
  $('#illustrative').textContent = TEXT.illustrative;
  const dots = $('#dots');
  STEPS.forEach((s, i) => {
    const b = el('button', 'dot');
    b.type = 'button';
    b.setAttribute('aria-label', `${TEXT.steps[s.id].number} ${TEXT.steps[s.id].title}`);
    b.title = `${TEXT.steps[s.id].number} ${TEXT.steps[s.id].title}`;
    b.addEventListener('click', () => goTo(i));
    dots.append(b);
  });
  updateSettingsUi();
}

function updateSettingsUi() {
  $('#theme').textContent = state.theme === 'dark' ? `☾ ${TEXT.controls.themeDark}` : `☀ ${TEXT.controls.themeLight}`;
  $('#theme').setAttribute('aria-label', `Theme: ${state.theme}`);
  $('#quality').textContent = TEXT.controls.quality[quality.name];
  $('#quality').title = `${state.qualityAuto ? TEXT.controls.qualityAuto + ': ' : ''}${gpu.name}`;
  $('#motion').setAttribute('aria-pressed', String(state.reducedMotion));
  $('#motion').textContent = `${TEXT.controls.motion}: ${state.reducedMotion ? 'on' : 'off'}`;
}

function chips(tokens, cls, count = tokens.length) {
  return tokens.slice(0, count).map((t) => `<span class="chip ${cls}">${esc(shownToken(t))}</span>`).join('');
}

function messageBox(role, cls, body) {
  return `<div class="msg ${cls}"><div class="role">${role}</div><div class="body">${body}</div></div>`;
}

const SYSTEM_SENT = REAL.harness.system_prompt_sent;
const TURN_MESSAGE = REAL.harness.turn_message;
const REPLY = REAL.harness.steps.list.reply;
const TOTAL_TOKENS = TOKENS.systemPromptCount + TOKENS.turnMessageCount;

function carryHtml(stepId, writingCount = replyTokens.length) {
  const sysPreview = `${esc(SYSTEM_SENT.split('\n\n')[0])}<span class="more">… then the rules for calling a Tool and the ${REAL.harness.tools.length} Tools on offer: ${TOKENS.systemPromptCount} tokens in all.</span>`;
  switch (stepId) {
    case 'queen.gate':
      return messageBox(TEXT.carry.system, 'to', `<pre>${sysPreview}</pre>`) + messageBox(TEXT.carry.user, 'to', `<pre>${esc(TURN_MESSAGE)}</pre>`);
    case 'queen.tokens':
      return `<div class="more-line">${TEXT.carry.tokensMore(TOKENS.systemPromptCount)}</div><div class="chips">${chips(turnTokens, 'to')}</div>`;
    case 'queen.layers':
      return `<div class="more-line">${TEXT.carry.tokensMore(TOKENS.systemPromptCount)}</div><div class="chips dim">${chips(turnTokens, 'to')}</div>`;
    case 'queen.writing':
      return messageBox(TEXT.carry.assistant, 'by', `<div class="chips">${chips(replyTokens, 'by', writingCount)}<span class="caret"></span></div>`);
    case 'queen.request':
      return messageBox(TEXT.carry.assistant, 'by', `<div class="chips">${chips(replyTokens, 'by')}<span class="chip ghost">${esc('</tool_call>')}</span><span class="stopped">${TEXT.carry.stopped}</span></div>`);
    case 'queen.exit':
      return messageBox(TEXT.carry.assistant, 'by', `<pre>${esc(REPLY)}</pre>`);
    default:
      return '';
  }
}

function changedText(stepId) {
  const c = TEXT.steps[stepId].changed;
  if (stepId === 'queen.tokens') return c(TOTAL_TOKENS, TOKENS.systemPromptCount, TOKENS.turnMessageCount);
  if (stepId === 'queen.writing') return c(replyTokens.length);
  return c;
}

let lastWritingShown = -1;
function renderStep() {
  const st = STEPS[state.step];
  const t = TEXT.steps[st.id];
  $('#step-number').textContent = t.number;
  $('#step-title').textContent = t.title;
  $('#step-caption').textContent = t.caption;
  $('#carry-heading').textContent = TEXT.carry.heading;
  $('#carry-body').innerHTML = carryHtml(st.id, 0);
  $('#step-panel').dataset.colour = st.colour ? 'by' : 'to';
  $('#changed-heading').textContent = TEXT.carry.changed;
  $('#changed').textContent = changedText(st.id);
  lastWritingShown = -1;
  document.querySelectorAll('.dot').forEach((d, i) => {
    d.classList.toggle('on', i === state.step);
    d.classList.toggle('done', i < state.step);
    d.setAttribute('aria-current', i === state.step ? 'step' : 'false');
  });
  $('#prev').disabled = state.step === 0;
  $('#next').disabled = state.step === STEPS.length - 1;
  $('#step-panel').classList.remove('enter');
  void $('#step-panel').offsetWidth;
  $('#step-panel').classList.add('enter');
}

function syncWritingPanel() {
  if (STEPS[state.step].id !== 'queen.writing') return;
  const shown = Math.round(vals.writing * replyTokens.length);
  if (shown === lastWritingShown) return;
  lastWritingShown = shown;
  $('#carry-body').innerHTML = carryHtml('queen.writing', shown);
}

// ---------------------------------------------------------------- part cards
function technical(part) {
  const h = REAL.harness;
  const pre = (s) => `<pre>${esc(s)}</pre>`;
  switch (part) {
    case 'queen': {
      const body = {
        model: 'gpt-4.1-mini',
        messages: [
          { role: 'system', content: `… ${SYSTEM_SENT.length.toLocaleString('en')} characters, ${TOKENS.systemPromptCount} tokens …` },
          { role: 'user', content: TURN_MESSAGE },
        ],
        max_completion_tokens: h.budget.max_output_tokens,
        stop: h.stop,
        seed: '<the Game’s seed>',
      };
      return `<p>The request KingsTurn sends (<code>adapters/providers/foundry.py</code>, endpoint <code>…/openai/v1/chat/completions</code>):</p>${pre(JSON.stringify(body, null, 2))}
        <p>No <code>temperature</code> is sent: this AI setup leaves it to the Provider’s default. Turn budget: at most ${h.budget.max_model_calls} model calls per Turn and ${h.budget.max_output_tokens.toLocaleString('en')} output tokens per call.</p>`;
    }
    case 'tokens':
      return `<p>Tokenizer <code>o200k_base</code> (GPT-4.1 mini), counted with the <code>gpt-tokenizer</code> package. System prompt as sent: <b>${TOKENS.systemPromptCount}</b> tokens. Turn message: <b>${TOKENS.turnMessageCount}</b> tokens. The Provider adds a few more for the chat format.</p><div class="chips">${chips(turnTokens, 'to')}</div>`;
    case 'layers':
      return `<p>In general: token embeddings → many blocks of self-attention and feed-forward layers → a score for every token in the list. GPT-4.1 mini is in Tier 1: it writes no Reasoning before its answer. Its size and number of layers are not published.</p>`;
    case 'writing':
      return `<p>What came back (the words are invented for this page; the format and the token boundaries are real):</p>${pre(REPLY)}<p>Generation stops at the stop sequence <code>${esc(h.stop[0])}</code>, which the Provider leaves out. KingsTurn’s parser (<code>domain/text_tool_calls.py</code>) adds it back because the reply stopped there.</p>`;
    case 'gateIn':
      return `<p>The system message exactly as sent (the AI setup’s neutral starting prompt with the <code>text</code> protocol and the <code>${esc(h.tool_set)}</code> Tools):</p>${pre(SYSTEM_SENT)}<p>The user message (the Turn message):</p>${pre(TURN_MESSAGE)}`;
    case 'gateOut':
      return `<p>Read from the reply’s one tool call block: name <code>${esc(h.steps.list.name)}</code>, arguments <code>${esc(JSON.stringify(h.steps.list.arguments))}</code>. A block that is not valid JSON would come back as:</p>${pre(h.steps.broken.result)}<p>Three Malformed tool calls in one Turn are a Forfeit (Turn budget).</p>`;
    case 'channel':
      return `<p><span class="swatch to"></span> text on its way to the Model &nbsp; <span class="swatch by"></span> text the Model wrote &nbsp; <span class="swatch ref"></span> the Referee</p>`;
    case 'point':
      return `<p>What it carries right now is shown in the panel on the left, as real text.</p>`;
    default:
      return '';
  }
}

function openCard(part) {
  const p = TEXT.parts[part];
  if (!p) return;
  state.card = part;
  const L = TEXT.partLabels;
  $('#card').innerHTML = `
    <button class="close" type="button" aria-label="${L.close}">✕</button>
    <div class="eyebrow">${esc(p.eyebrow)}</div>
    <h2 id="card-title">${esc(p.title)}</h2>
    <dl>
      <dt>${L.runsInHeading}</dt><dd>${esc(p.runsIn)}</dd>
      <dt>${L.whatHeading}</dt><dd>${esc(p.what)}</dd>
      <dt>${L.whyHeading}</dt><dd>${esc(p.why)}</dd>
      <dt>${L.howHeading}</dt><dd>${esc(p.how)}</dd>
    </dl>
    <details><summary>${L.technical}</summary><div class="tech">${technical(part)}</div></details>`;
  $('#card').classList.add('open');
  $('#card').setAttribute('aria-hidden', 'false');
  $('#card .close').addEventListener('click', closeCard);
  $('#card .close').focus({ preventScroll: true });
  viewShift.to = -1;
}
function closeCard() {
  state.card = null;
  $('#card').classList.remove('open');
  $('#card').setAttribute('aria-hidden', 'true');
  viewShift.to = 0;
}

// ---------------------------------------------------------------- labels anchored in space
const labels = [];
function label(html, anchor, cls, part) {
  const node = el(part ? 'button' : 'div', `label ${cls}`, html);
  if (part) { node.type = 'button'; node.addEventListener('click', () => openCard(part)); }
  $('#labels').append(node);
  const l = { node, anchor, opacity: 1 };
  labels.push(l);
  return l;
}
// Labels sit beside the piece as the camera sees it: the whole's name on its left, the stations on
// its right.
const cameraRight = new THREE.Vector3();
const beside = (y, side) => () => {
  cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
  return new THREE.Vector3(0, y, 0).addScaledVector(cameraRight, side);
};
const W = TEXT.wholes.queen;
const wholeLabel = label(`<span class="kicker">${W.piece}</span><span class="name">${W.name}</span><span class="runs">${W.runsIn}</span><span class="runs">${W.runsInDetail}</span>`,
  () => beside(0.55 - 1.4 * vals.open, 2.05 + 0.25 * vals.open)(), 'whole', 'queen');
const stationLabels = ['tokens', 'layers', 'writing'].map((part, i) =>
  label(`<span class="num">${TEXT.steps[STEPS[i + 1].id].number}</span>${TEXT.parts[part].title}`, () => beside(queen.gapCentre(i) + 0.75, 3.0)(), 'station', part));
const _v = new THREE.Vector3();
function updateLabels() {
  const w = window.innerWidth, h = window.innerHeight;
  for (const l of labels) {
    _v.copy(l.anchor()).project(camera);
    const behind = _v.z > 1;
    const width = l.width ?? (l.width = l.node.offsetWidth);
    const x = Math.min((_v.x * 0.5 + 0.5) * w, w - width - 18), y = (-_v.y * 0.5 + 0.5) * h;
    l.node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    l.node.style.opacity = behind ? 0 : l.opacity;
    l.node.style.pointerEvents = behind || l.opacity < 0.2 ? 'none' : 'auto';
  }
}

// ---------------------------------------------------------------- navigation
function goTo(i, { instant = false } = {}) {
  i = THREE.MathUtils.clamp(i, 0, STEPS.length - 1);
  const from = state.step;
  state.step = i;
  state.overview = false;
  state.lookInside = false;
  const st = STEPS[i];
  const forward = i > from;
  const d = instant ? 0 : 1;
  if (!forward || instant) {
    tweenVal('open', st.open, 1.4 * d);
    tweenVal('s', st.s, 1.4 * d);
    tweenVal('colour', st.colour, 0.6 * d);
    tweenVal('tokens', st.tokens, 0.7 * d);
    tweenVal('layers', st.layers, 0.7 * d);
    tweenVal('writing', st.writing, 0.7 * d);
    tweenVal('ghost', st.ghost, 0.5 * d);
    if (i === 0) point.resetTrail(pointAt(0));
    flyTo(st.camera, 2.0 * d);
  } else {
    switch (st.id) {
      case 'queen.tokens':
        tweenVal('open', 1, 2.0, { ease: easeFilm });
        tweenVal('s', 2, 2.1, { delay: 0.5 });
        tweenVal('tokens', 1, 1.8, { delay: 2.0, ease: linear });
        flyTo('tokens', 2.8);
        break;
      case 'queen.layers':
        tweenVal('s', 3, 1.5, { delay: 0.2 });
        tweenVal('layers', 1, 2.8, { delay: 1.1, ease: linear });
        flyTo('layers', 2.3);
        break;
      case 'queen.writing':
        tweenVal('s', 4, 1.4, { delay: 0.2 });
        tweenVal('colour', 1, 0.9, { delay: 1.2 });
        tweenVal('writing', 1, 3.4, { delay: 1.3, ease: linear });
        flyTo('writing', 2.3);
        break;
      case 'queen.request':
        tweenVal('ghost', 1, 1.0, { delay: 0.2 });
        tweenVal('s', 5, 1.8, { delay: 0.9 });
        flyTo('request', 2.4);
        break;
      case 'queen.exit':
        tweenVal('s', st.s, 3.6, { delay: 0.2, ease: easeInOutCubic });
        tweenVal('tokens', 0, 0.9, { delay: 0.8 });
        tweenVal('layers', 0, 0.9, { delay: 0.8 });
        tweenVal('writing', 0, 0.9, { delay: 0.8 });
        tweenVal('ghost', 0, 0.6, { delay: 0.8 });
        tweenVal('open', 0, 2.2, { delay: 1.2, ease: easeFilm });
        flyTo('exit', 3.4);
        break;
      default:
        flyTo(st.camera, 2.4);
    }
  }
  renderStep();
}

function next() { if (state.overview) return enterWhole(); goTo(state.step + 1); }
function prev() { goTo(state.step - 1); }
function reset() {
  closeCard();
  userOffset.az = userOffset.polar = 0; userOffset.zoom = 1;
  state.step = 0;
  tweenVal('open', 0, 1.6); tweenVal('s', 0, 1.6); tweenVal('colour', 0, 0.6);
  for (const k of ['tokens', 'layers', 'writing', 'ghost']) tweenVal(k, 0, 0.6);
  flyTo('closedHero', 2.4);
  state.overview = false; state.lookInside = false;
  renderStep();
}
function toggleInside() {
  state.lookInside = !state.lookInside;
  state.overview = false;
  $('#inside').textContent = state.lookInside ? TEXT.controls.close : TEXT.controls.lookInside;
  if (state.lookInside) { tweenVal('open', 1, 2.0, { ease: easeFilm }); flyTo('wide', 2.6); }
  else { tweenVal('open', STEPS[state.step].open, 1.8, { ease: easeFilm }); flyTo(STEPS[state.step].camera, 2.4); }
}
function showOverview() {
  state.overview = true;
  closeCard();
  tweenVal('open', 0, 1.6, { ease: easeFilm });
  flyTo('overview', 3.0);
  toast(TEXT.controls.overviewSoon);
}
/** Entering a whole from the overview: the point waits at its entry gate (34.2). */
function enterWhole() {
  state.overview = false;
  vals.s = 0; vals.colour = 0;
  for (const k of ['tokens', 'layers', 'writing', 'ghost']) vals[k] = 0;
  point.resetTrail(pointAt(0));
  state.step = 0;
  flyTo('closedHero', 2.6);
  renderStep();
}

let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 4200);
}

function setTheme(name) {
  state.theme = name;
  htmlClass();
  stage.setTheme(name);
  queen.setTheme(name, quality);
  point.setTheme(name);
  channelIn.setTheme(name);
  channelOut.setTheme(name);
  tokenRibbon.rebuild(name);
  writingRibbon.rebuild(name);
  tokenRibbon.setPart('tokens');
  writingRibbon.setPart('writing');
  weights.rebuild(name);
  applyGateColours();
  updateSettingsUi();
}

function applyGateColours() {
  const c = DATA_COLOURS[state.theme];
  const k = state.theme === 'dark' ? 4 : 1;
  gateIn.children[0].material.color.set(c.toModel).multiplyScalar(k);
  gateOut.children[0].material.color.set(c.byModel).multiplyScalar(k);
}

// ---------------------------------------------------------------- input
window.addEventListener('keydown', (e) => {
  if (introRunning) { skipIntro(); e.preventDefault(); return; }
  if (e.target.closest?.('input, textarea, [contenteditable]')) return;
  if (e.key === 'ArrowRight') { next(); e.preventDefault(); }
  else if (e.key === 'ArrowLeft') { prev(); e.preventDefault(); }
  else if (e.key === 'Escape') { if (state.card) closeCard(); else if (state.lookInside) toggleInside(); }
  else if (e.key === 'o' || e.key === 'O') toggleInside();
  else if (e.key === 'r' || e.key === 'R') reset();
  else if (e.key === 'a' || e.key === 'A') showOverview();
  else if (e.key === 't' || e.key === 'T') setTheme(state.theme === 'dark' ? 'light' : 'dark');
  else if (e.key === 'f' || e.key === 'F') $('#fps').classList.toggle('show');
});
$('#next').addEventListener('click', next);
$('#prev').addEventListener('click', prev);
$('#reset').addEventListener('click', reset);
$('#overview').addEventListener('click', showOverview);
$('#inside').addEventListener('click', toggleInside);
$('#theme').addEventListener('click', () => setTheme(state.theme === 'dark' ? 'light' : 'dark'));
$('#quality').addEventListener('click', () => { state.qualityAuto = false; setQuality(quality.name === 'full' ? QUALITY.light : QUALITY.full); });
$('#motion').addEventListener('click', () => { state.reducedMotion = !state.reducedMotion; stage.dustUniforms.uMotion.value = state.reducedMotion ? 0 : 1; updateSettingsUi(); });
motionQuery.addEventListener('change', (e) => { state.reducedMotion = e.matches; stage.dustUniforms.uMotion.value = e.matches ? 0 : 1; updateSettingsUi(); });

function setQuality(q) {
  quality = q;
  htmlClass();
  stage.setQuality(q);
  point.trailUniforms.uPixelRatio.value = stage.renderer.getPixelRatio();
  updateSettingsUi();
}

// Drag to turn around the piece, wheel to come closer; clicks open explanations.
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let drag = null;
let hovered = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX; drag.y = e.clientY;
    userOffset.az -= dx * 0.005;
    userOffset.polar = THREE.MathUtils.clamp(userOffset.polar - dy * 0.004, -0.75, 0.45);
  }
  pointerDirty = true;
});
canvas.addEventListener('pointerup', (e) => {
  if (drag && drag.moved < 6) click();
  drag = null;
  canvas.releasePointerCapture(e.pointerId);
});
canvas.addEventListener('wheel', (e) => {
  userOffset.zoom = THREE.MathUtils.clamp(userOffset.zoom * Math.exp(e.deltaY * 0.0012), 0.55, 1.8);
  e.preventDefault();
}, { passive: false });
let pointerDirty = false;
function pickables() {
  return [...queen.pickables(), ...gateIn.children, ...gateOut.children, ...(weights.group.visible ? weights.group.children : []),
    ...[tokenRibbon.mesh, writingRibbon.mesh].filter((m) => m.visible), channelIn.mesh, channelOut.mesh, ...(point.group.visible ? [point.core] : [])];
}
function pick() {
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(pickables(), false)[0];
  return hit?.object.userData.part ?? null;
}
function click() {
  const part = pick();
  if (part) openCard(part);
  else if (state.card) closeCard();
}
function updateHover() {
  if (!pointerDirty || drag) return;
  pointerDirty = false;
  const part = pick();
  if (part === hovered) return;
  hovered = part;
  canvas.style.cursor = part ? 'pointer' : 'grab';
  queen.setHover(part === 'queen');
  const tip = $('#tip');
  if (part && TEXT.parts[part]) { tip.textContent = TEXT.parts[part].title; tip.classList.add('show'); }
  else tip.classList.remove('show');
}
canvas.addEventListener('pointermove', (e) => { $('#tip').style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 14}px)`; });

// ---------------------------------------------------------------- frame
const viewShift = { now: 0, to: 0 };
const focusPresence = [1, 1, 1]; // tokens, weights, writing
function applyCamera(time) {
  const drift = state.reducedMotion ? 0 : 1;
  const az = rig.az + userOffset.az + Math.sin(time * 0.11) * 0.012 * drift;
  const polar = THREE.MathUtils.clamp(rig.polar + userOffset.polar + Math.sin(time * 0.17) * 0.006 * drift, 0.35, 2.0);
  const r = rig.radius * userOffset.zoom;
  camera.position.set(
    rig.target.x + r * Math.sin(polar) * Math.sin(az),
    rig.target.y + r * Math.cos(polar),
    rig.target.z + r * Math.sin(polar) * Math.cos(az),
  );
  camera.lookAt(rig.target);
  stage.setLightAzimuth(az);
  // Keep the subject centred in the space the panels leave free.
  viewShift.now += (viewShift.to - viewShift.now) * 0.08;
  const w = window.innerWidth, h = window.innerHeight;
  const left = w >= 1100 ? Math.min(440, w * 0.32) : 0;
  const right = viewShift.now * -Math.min(460, w * 0.34);
  const offset = -(left - right) / 2;
  camera.setViewOffset(w, h, offset, 0, w, h);
}

stage.onTick((dt, time) => {
  for (const [key, tw] of tweens) {
    tw.t += dt;
    if (tw.t < 0) continue;
    const k = Math.min(1, tw.t / tw.duration);
    tw.onUpdate(tw.from + (tw.to - tw.from) * tw.ease(k), k);
    if (k >= 1) { tweens.delete(key); tw.resolve(); }
  }
  queen.setOpen(vals.open);
  queen.seamGlow = vals.seamIgnite;
  const o = vals.open;
  // Stations ride in their gaps.
  tokenRibbon.group.position.y = queen.gapCentre(0);
  weights.group.position.y = queen.gapCentre(1);
  writingRibbon.group.position.y = queen.gapCentre(2);
  tokenRibbon.group.rotation.y = -0.18;
  writingRibbon.group.rotation.y = 0.24;
  // In a close-up only the station being explained is shown; looking inside shows all three.
  const focus = { 'queen.tokens': 0, 'queen.layers': 1, 'queen.writing': 2, 'queen.request': 2 }[STEPS[state.step].id] ?? -1;
  focusPresence.forEach((v, i) => {
    const target = state.lookInside || focus === -1 || focus === i ? 1 : 0;
    focusPresence[i] = state.reducedMotion ? target : v + (target - v) * Math.min(1, dt * 3);
  });
  tokenRibbon.setProgress(vals.tokens * Math.min(1, o * 1.4));
  tokenRibbon.setPresence(focusPresence[0]);
  weights.setProgress(vals.layers, Math.min(1, Math.max(0, o * 1.6 - 0.4)) * focusPresence[1], time);
  writingRibbon.setProgress(vals.writing * Math.min(1, o * 1.4), vals.ghost * Math.min(1, o * 1.4), vals.writing < 1);
  writingRibbon.setPresence(focusPresence[2]);
  queen.gapLights.forEach((light, i) => {
    const c = DATA_COLOURS[state.theme];
    light.color.set(i === 2 && vals.colour > 0.5 ? c.byModel : c.toModel);
  });
  // While a station shows its work the point is that work: it hides at a station and comes back
  // between them (owner, 34.4: nothing glows over the text).
  const atStation = [2, 3, 4].reduce((m, k) => Math.max(m, 1 - Math.min(1, Math.abs(vals.s - k) * 2.5)), 0) * Math.min(1, o * 1.5);
  point.setColourMix(vals.colour);
  point.place(pointAt(vals.s), time);
  point.setVisible(vals.pointOn * (1 - atStation));
  channelIn.tick(time);
  channelOut.tick(time);
  channelOut.mesh.position.y = queen.offset(queen.slices.length - 1, o);
  // Inside the piece the channels step back, so the work in the gaps has the stage.
  const inside = state.lookInside || state.overview ? 0 : o;
  channelIn.setPresence(1 - 0.85 * inside);
  channelOut.setPresence(1 - 0.85 * inside * (vals.s < 5 ? 1 : 0));
  // Labels: the whole's name when it is closed or seen whole, the stations when it is open.
  const wide = state.lookInside || state.overview;
  wholeLabel.opacity = introRunning ? 0 : wide ? 0.95 : 1 - Math.min(1, o * 1.6);
  stationLabels.forEach((l, i) => {
    const current = state.step === i + 1 || (state.step === 4 && i === 2);
    // In a close-up the step panel already names the station; the labels name them in the wide view.
    l.opacity = Math.max(0, o * 1.6 - 0.6) * (state.lookInside ? (current ? 1 : 0.6) : 0);
    l.node.classList.toggle('current', current);
  });
  applyCamera(time);
  updateLabels();
  updateHover();
  syncWritingPanel();
  if (fpsNode.classList.contains('show')) fpsNode.textContent = `${stage.fps(60).toFixed(0)} fps · ${quality.name} · ${gpu.name}`;
});
const fpsNode = $('#fps');

// ---------------------------------------------------------------- opening sequence
let introRunning = false;
function playIntro() {
  if (state.reducedMotion || params.get('intro') === '0') return finishIntro(true);
  introRunning = true;
  document.body.classList.add('intro');
  $('#intro-kicker').textContent = TEXT.intro.kicker;
  $('#intro-title').textContent = TEXT.intro.title;
  $('#intro-sub').textContent = TEXT.intro.sub;
  $('#intro-skip').textContent = TEXT.intro.skip;
  setRig(framing('intro'));
  vals.seamIgnite = 0;
  vals.pointOn = 0;
  stage.cinematic.uniforms.uLetterbox.value = 0.12;
  stage.cinematic.uniforms.uFade.value = 1;
  const c = stage.cinematic.uniforms;
  animate('fade', 1, 0, 2.2, (v) => { c.uFade.value = v; }, { delay: 2.4, ease: easeOut });
  animate('ignite', 0, 1, 1.4, (v) => { vals.seamIgnite = v * (0.85 + 0.15 * Math.sin(v * 40)); }, { delay: 3.4, ease: linear });
  animate('pointOn', 0, 1, 0.8, (v) => { vals.pointOn = v; }, { delay: 5.4 });
  flyTo('closedHero', 5.2, 2.6);
  animate('letterbox', 0.12, 0, 1.4, (v) => { c.uLetterbox.value = v; }, { delay: 6.6 });
  introTimer = setTimeout(() => finishIntro(false), 8000);
}
let introTimer;
function skipIntro() { finishIntro(true); }
function finishIntro(jump) {
  clearTimeout(introTimer);
  introRunning = false;
  document.body.classList.remove('intro');
  document.body.classList.add('ready');
  if (jump) {
    for (const k of ['fade', 'ignite', 'pointOn', 'camera', 'letterbox']) tweens.delete(k);
    const c = stage.cinematic.uniforms;
    c.uFade.value = 0; c.uLetterbox.value = 0;
    vals.seamIgnite = 1; vals.pointOn = 1;
    setRig(framing(params.get('view') ?? STEPS[state.step].camera));
  }
  vals.seamIgnite = 1;
}
canvas.addEventListener('pointerdown', () => { if (introRunning) skipIntro(); }, { capture: true });

// ---------------------------------------------------------------- automatic lighter mode
// A page in a background tab is throttled, so it is measured only while visible, over two windows.
function watchFrameRate() {
  if (!state.qualityAuto || quality.name !== 'full') return;
  let slow = 0;
  const check = () => {
    if (!state.qualityAuto || quality.name !== 'full') return;
    if (document.visibilityState !== 'visible') return setTimeout(check, 3000);
    const fps = stage.fps(150);
    slow = fps < 40 ? slow + 1 : 0;
    if (slow >= 2) {
      setQuality(QUALITY.light);
      toast(`Lighter mode: ${fps.toFixed(0)} frames per second on this graphics card.`);
      return;
    }
    setTimeout(check, 3000);
  };
  setTimeout(check, 9000);
}

// ---------------------------------------------------------------- start
buildUi();
applyGateColours();
const startStep = Math.min(Math.max(0, Number(params.get('step') ?? 0)), STEPS.length - 1);
if (startStep > 0) {
  const st = STEPS[startStep];
  state.step = startStep;
  Object.assign(vals, { open: st.open, s: st.s, colour: st.colour, tokens: st.tokens, layers: st.layers, writing: st.writing, ghost: st.ghost });
}
renderStep();
setRig(framing(params.get('view') ?? STEPS[state.step].camera));
if (params.get('view') === 'wide') { vals.open = 1; state.lookInside = true; $('#inside').textContent = TEXT.controls.close; }
point.resetTrail(pointAt(vals.s));
stage.start();
playIntro();
watchFrameRate();

// For checking the prototype by hand or from a test.
if (params.get('fps') === '1') fpsNode.classList.add('show');
window.__kt = {
  stage,
  queen,
  vals,
  fps: (n) => stage.fps(n),
  quality: () => quality.name,
  gpu,
  goTo,
  setTheme,
  toggleInside,
  openCard,
  closeCard,
  frameMs: () => stage.frameTimes.slice(-120),
};
