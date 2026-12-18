// PROTOTYPE build: bundles src/ with three.js and the real data into ONE self-contained HTML file that
// opens with a double-click (no server, no network): ../2026-12-how-it-works-prototype.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const fontDir = join(here, '..', '..', '..', '..', 'frontend', 'node_modules');
const font = (path) => readFileSync(join(fontDir, path)).toString('base64');

const result = await build({
  entryPoints: [join(here, 'src', 'main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  write: false,
  loader: { '.json': 'json' },
  legalComments: 'none',
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync(join(here, 'src', 'style.css'), 'utf8');

const fonts = `
@font-face { font-family: 'Bricolage Grotesque Variable'; font-style: normal; font-display: block; font-weight: 200 800;
  src: url(data:font/woff2;base64,${font('@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2')}) format('woff2'); }
@font-face { font-family: 'Hanken Grotesk Variable'; font-style: normal; font-display: block; font-weight: 100 900;
  src: url(data:font/woff2;base64,${font('@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2')}) format('woff2'); }
@font-face { font-family: 'Barlow Condensed'; font-style: normal; font-display: block; font-weight: 700;
  src: url(data:font/woff2;base64,${font('@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2')}) format('woff2'); }`;

const html = `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>How it works · KingsTurn (prototype)</title>
<link rel="icon" href="data:,">
<!-- PROTOTYPE (throwaway), research design 34.2. Built by docs/thesis/prototypes/how-it-works/build.mjs. -->
<style>${fonts}
${css}</style>
</head>
<body class="intro">
<canvas id="scene" aria-label="A giant chess piece, the Queen, standing for the Model. Use the panel and the arrow keys to follow the point of light."></canvas>
<div id="labels"></div>
<header class="bar ui">
  <div id="brand"></div>
  <div class="spacer"></div>
  <button id="motion" class="pill" type="button" aria-pressed="false"></button>
  <button id="quality" class="pill" type="button"></button>
  <button id="theme" class="pill" type="button"></button>
</header>
<section id="step-panel" class="glass ui" aria-live="polite">
  <div class="step-head"><span id="step-number"></span><h1 id="step-title"></h1></div>
  <p id="step-caption"></p>
  <div class="section-head"><span class="dotc"></span><span id="carry-heading"></span></div>
  <div id="carry-body"></div>
  <div class="section-head"><span id="changed-heading"></span></div>
  <p id="changed"></p>
  <p id="illustrative"></p>
</section>
<nav class="transport ui" aria-label="Steps">
  <div class="transport-row glass">
    <button id="prev" class="btn" type="button"></button>
    <div id="dots"></div>
    <button id="next" class="btn primary" type="button"></button>
    <span class="sep"></span>
    <button id="inside" class="btn" type="button"></button>
    <button id="overview" class="btn" type="button"></button>
    <button id="reset" class="btn" type="button"></button>
  </div>
  <div id="keys"></div>
</nav>
<aside id="card" class="glass" role="dialog" aria-labelledby="card-title" aria-hidden="true"></aside>
<div id="intro" aria-hidden="true"><div id="intro-kicker"></div><div id="intro-title"></div><div id="intro-sub"></div><div id="intro-skip"></div></div>
<div id="toast" class="glass" role="status"></div>
<div id="tip"></div>
<div id="fps"></div>
<script>${js}</script>
</body>
</html>
`;
const out = join(here, '..', '2026-12-how-it-works-prototype.html');
writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1024).toFixed(0)} KB)`);
