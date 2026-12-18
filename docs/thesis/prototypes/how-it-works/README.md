# How it works: prototype and reference (throwaway)

Two things for the "How it works" page. The page itself is specified in
[`how-it-works-page.md`](../../how-it-works-page.md); where this folder differs from it, that document wins.

## 1. The accepted prototype: the Queen

Open [`../2026-12-how-it-works-prototype.html`](../2026-12-how-it-works-prototype.html) with a double-click; it needs no
server and no network. One piece, closed and opened, with its three stations (research design §34.3 and §34.4). The owner
accepted it on 2026-12-18. `shots/` holds its pictures.

Keys: → / ← move the point, O look inside, A all wholes, R reset, T theme, F frame rate, Esc close.
For checking: `?theme=light`, `?quality=light|full`, `?step=0..5`, `?view=wide`, `?intro=0`, `?motion=reduced`, `?fps=1`.

Rebuild:

```bash
npm install          # three, esbuild, gpt-tokenizer (this folder only)
node build.mjs       # writes ../2026-12-how-it-works-prototype.html; fonts come from frontend/node_modules
```

Its real texts come from `real_turn.py` (run in the `api` container with KingsTurn's own code and Stockfish:
`docker compose run --rm --no-deps -T api uv run python - < docs/thesis/prototypes/how-it-works/real_turn.py`, the JSON is
the line after `@@JSON@@`) and `tokens.mjs` (GPT-4.1 mini's `o200k_base` tokenizer). Only the Model's words are invented.

## 2. The reference for all six pieces: `reference/`

Not a second prototype: the words, shapes, drawings and numbers of the whole page, ready to copy.

| File | Holds |
| --- | --- |
| `content.mjs` | Every word of the page |
| `geometry.mjs` | The six pieces, where they stand, the channels |
| `plates.mjs` | The 17 plates of the other five pieces, as drawing code |
| `real_turn.py`, `tokens.mjs` | Drafts of the facts generator; they made `data/` |
| `pictures/` | What these files look like: each piece closed and opened, all six, the Queen with the Knight, all plates in both themes |

The pictures were made with the prototype's scene code. The bar, the panel and the buttons in them are stand-ins.

## Licences

three.js (MIT, © 2010-2026 three.js authors) is bundled in the prototype, and so are the fonts Bricolage Grotesque, Hanken
Grotesk and Barlow Condensed (SIL Open Font License 1.1). Their full licence texts are in `licences/`.
