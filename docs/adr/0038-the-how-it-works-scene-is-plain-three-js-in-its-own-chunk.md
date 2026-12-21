# 0038. The How it works scene is plain three.js in its own chunk

- **Status:** Accepted; built on 2026-12-21 (#296)
- **Date:** 2026-12-21
- **Relates to:** design 3.4, 17 and 19 of [`docs/thesis/how-it-works-page.md`](../thesis/how-it-works-page.md);
  research design §34.5 and §34.10; [ADR-0032](0032-accessibility-lint-uses-the-jsx-a11y-x-fork.md) (the lint rules that stay green).

## Context

The "How it works" page shows one point of light travelling through six giant chess pieces, drawn in WebGL. The
prototype that the owner accepted (research design §34.3, §34.4) was written with three.js and its post-processing
addons. The rest of the app is React 19, and the page's words (panel, transport, cards) are React components that change
only when the step does. The picture has its own clock: camera flights, drift, dust, film grain, about 60 frames a
second. It must not cost the other screens anything, must leave the page readable without it (design 3.5), and must be
testable without a graphics card in jsdom (design 19.1).

## Decision

- **Plain three.js (0.187), no React renderer for it.** One scene object owns the renderer, the frame loop and every
  three.js object; the page talks to it through one small interface (`sceneContract.ts`, design 17.2): `show(view,
  how)`, `setTheme`, `setReducedMotion`, `setInsets`, `setQuality`, `open`, `dispose`, and callbacks such as `rest` and
  `lost`. The interface holds no three.js type.
- **Its own chunk.** The page loads it with a dynamic `import()` (`loadScene.ts`) only after its words are on screen and
  only in a window of at least 1024 × 640. A Rolldown group names it `how-it-works-scene`; CI checks that `index.html`
  does not name it and that it stays within 220 KB gzipped.
- **The check for WebGL 2 lives behind the factory.** `createScene` throws `SceneUnsupportedError` when the browser has
  none; the page then shows the text-only line for it. Tests replace only `loadScene.ts`, with a fake factory.
- **A lint rule** forbids importing `three` anywhere but `src/features/how-it-works/scene/`.

## Alternatives considered

| Option | Why not |
| --- | --- |
| react-three-fiber (and drei) | A second reconciler for one scene whose React state changes only per step; the frame loop and the disposal would be React's, and the prototype's code would have to be rewritten into components. Adds two dependencies and their bundle weight. |
| A web component or an iframe holding the prototype | Two builds and two sets of words; the page's words and the scene could disagree, and jsdom tests could not replace the scene. |
| three.js in the page's chunk | Every visit would download about 140 KB gzipped before the words appear, also in a small window that never draws. |
| Checking WebGL 2 in the page | The page would decide picture or words by itself, and a fake factory in a test could never draw a picture in jsdom. |

## Consequences

- The scene must free its resources itself (`dispose`): frame loop, listeners, geometries, materials, render targets
  and the graphics context. React mounts effects twice in development, so each scene gets a new canvas.
- Upgrading three.js is a change to one folder; the lint rule keeps it so.
- The build warns that the scene chunk is larger than 500 kB before compression; its own gzipped budget is the
  check that counts.
