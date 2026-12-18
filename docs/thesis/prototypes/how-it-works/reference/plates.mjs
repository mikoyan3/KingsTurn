// REFERENCE for the "How it works" page (docs/thesis/how-it-works-page.md, section 12): the seventeen
// plates of the Pawn, Bishop, Knight, Rook and King in their final state, each drawn on a 1400 x 644
// canvas (3.8 x 1.748 scene units). Positions, sizes and colours here are the specification; the
// pictures plates-dark.webp and plates-light.webp are these functions' output. Needs a bundler that
// loads JSON (esbuild, Vite) and the app's fonts.
import { PLATES, TOOL_WORDS } from './content.mjs'
import D from './data/real-turn.json'
import T from './data/tokens.json'

export const W = 1400,
  H = 644
const SANS = "'Hanken Grotesk Variable', system-ui, sans-serif"
const HEAD = "'Bricolage Grotesque Variable', system-ui, sans-serif"
const MONO = "'Cascadia Mono', Consolas, ui-monospace, monospace"
const GLY = "'Segoe UI Symbol', 'Noto Sans Symbols 2', 'DejaVu Sans', sans-serif"
export const PAL = {
  dark: {
    plate: '#161b3d',
    edge: 'rgba(255,255,255,0.22)',
    fg: '#ffffff',
    muted: '#c3c8e6',
    line: 'rgba(255,255,255,0.16)',
    blue: '#6f8cff',
    orange: '#f97316',
    green: '#3fcf8e',
    red: '#ff8a80',
    blueFill: '#1b2350',
    orangeFill: '#3a1d1f',
    greenFill: '#12322a',
    good: ['#4a4f6a', '#ffffff'],
  },
  light: {
    plate: '#ffffff',
    edge: 'rgba(0,0,0,0.14)',
    fg: '#111114',
    muted: '#4a4d5e',
    line: 'rgba(0,0,0,0.12)',
    blue: '#3a5fdc',
    orange: '#c4540f',
    green: '#1f7a53',
    red: '#d93a3a',
    blueFill: '#ffffff',
    orangeFill: '#ffffff',
    greenFill: '#ffffff',
    good: ['#d9d9de', '#0b0d1a'],
  },
}
const CLS = {
  great: ['#2e8a6a', '#0b0d1a', '!! Great'],
  best: ['#7cc1a6', '#0b0d1a', '★ Best'],
  inaccuracy: ['#e89a78', '#0b0d1a', '?! Inaccuracy'],
  mistake: ['#d96a4c', '#0b0d1a', '? Mistake'],
  blunder: ['#b03a2a', '#ffffff', '?? Blunder'],
}
export const overflow = []
let current = ''
function text(g, s, x, y, font, colour, align = 'left', max = 1344) {
  g.font = font
  g.fillStyle = colour
  g.textAlign = align
  g.textBaseline = 'alphabetic'
  const w = g.measureText(s).width
  const x1 = align === 'left' ? x + w : align === 'right' ? x : x + w / 2
  if (x1 - w < 40)
    overflow.push(`${current}: "${String(s).slice(0, 40)}" left ${Math.round(x1 - w)}`)
  if (x1 > max + 1 || y > 618)
    overflow.push(
      `${current}: "${String(s).slice(0, 40)}" right ${Math.round(x1)} bottom ${Math.round(y)}`,
    )
  g.fillText(s, x, y)
  return w
}
function wrap(g, s, font, maxW) {
  g.font = font
  const out = []
  for (const para of s.split('\n')) {
    let line = ''
    for (const word of para.split(' ')) {
      const t = line ? `${line} ${word}` : word
      if (g.measureText(t).width > maxW && line) {
        out.push(line)
        line = word
      } else line = t
    }
    out.push(line)
  }
  return out
}
function para(g, s, x, y, font, colour, maxW, lh) {
  for (const l of wrap(g, s, font, maxW)) {
    text(g, l, x, y, font, colour)
    y += lh
  }
  return y
}
function frame(g, c, p) {
  g.clearRect(0, 0, W, H)
  g.beginPath()
  g.roundRect(3, 3, W - 6, H - 6, 40)
  g.fillStyle = c.plate
  g.fill()
  g.lineWidth = 3
  g.strokeStyle = c.edge
  g.stroke()
  text(g, p.title, 56, 92, `700 60px ${HEAD}`, c.fg)
  text(g, p.note, 56, 140, `500 34px ${SANS}`, c.muted)
}
function foot(g, c, s) {
  text(g, s, 56, 606, `500 32px ${SANS}`, c.muted)
}
function pill(g, x, y, s, edge, fill, fg, font = `600 34px ${SANS}`, h = 58, dash = false) {
  g.font = font
  const w = g.measureText(s).width + 48
  g.beginPath()
  g.roundRect(x, y, w, h, h / 2)
  if (!dash) {
    g.fillStyle = fill
    g.fill()
  }
  g.setLineDash(dash ? [10, 8] : [])
  g.lineWidth = 3
  g.strokeStyle = edge
  g.stroke()
  g.setLineDash([])
  g.fillStyle = fg
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillText(s, x + 24, y + h / 2 + 2)
  if (x + w > 1346) overflow.push(`${current}: pill "${s}" right ${Math.round(x + w)}`)
  return w
}
function tick(g, x, y, colour, ok = true) {
  g.beginPath()
  g.arc(x, y, 23, 0, 7)
  g.fillStyle = colour
  g.fill()
  g.strokeStyle = '#ffffff'
  g.lineWidth = 6
  g.lineCap = 'round'
  g.beginPath()
  if (ok) {
    g.moveTo(x - 10, y + 1)
    g.lineTo(x - 2, y + 9)
    g.lineTo(x + 11, y - 8)
  } else {
    g.moveTo(x - 8, y - 8)
    g.lineTo(x + 8, y + 8)
    g.moveTo(x + 8, y - 8)
    g.lineTo(x - 8, y + 8)
  }
  g.stroke()
  g.lineCap = 'butt'
}
function arrow(g, x0, y0, x1, y1, colour) {
  g.strokeStyle = colour
  g.fillStyle = colour
  g.lineWidth = 6
  g.beginPath()
  g.moveTo(x0, y0)
  g.lineTo(x1, y1)
  g.stroke()
  const a = Math.atan2(y1 - y0, x1 - x0)
  g.beginPath()
  g.moveTo(x1 + 4 * Math.cos(a), y1 + 4 * Math.sin(a))
  g.lineTo(x1 - 24 * Math.cos(a - 0.5), y1 - 24 * Math.sin(a - 0.5))
  g.lineTo(x1 - 24 * Math.cos(a + 0.5), y1 - 24 * Math.sin(a + 0.5))
  g.closePath()
  g.fill()
}
const G = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
function placement(fen) {
  const b = {}
  fen
    .split(' ')[0]
    .split('/')
    .forEach((row, r) => {
      let f = 0
      for (const ch of row) {
        if (/\d/.test(ch)) f += +ch
        else b['abcdefgh'[f++] + (8 - r)] = ch
      }
    })
  return b
}
function board(g, c, x, y, size, pieces, { labels = true, rank = null, marks = {} } = {}) {
  const s = size / 8
  for (let r = 0; r < 8; r++)
    for (let f = 0; f < 8; f++) {
      g.fillStyle = (r + f) % 2 ? '#4c5aa8' : '#aab4ea'
      g.fillRect(x + f * s, y + r * s, s, s)
    }
  if (labels) {
    for (let f = 0; f < 8; f++)
      text(
        g,
        'abcdefgh'[f],
        x + (f + 0.5) * s,
        y + size + 28,
        `600 26px ${SANS}`,
        c.muted,
        'center',
      )
    for (let r = 0; r < 8; r++)
      text(g, String(8 - r), x - 12, y + (r + 0.5) * s + 9, `600 26px ${SANS}`, c.muted, 'right')
  }
  for (const [sq, ch] of Object.entries(pieces)) {
    const f = 'abcdefgh'.indexOf(sq[0]),
      r = 8 - +sq[1],
      white = ch === ch.toUpperCase()
    g.font = `${Math.round(s * 0.84)}px ${GLY}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineWidth = s * 0.07
    g.lineJoin = 'round'
    g.strokeStyle = white ? '#141833' : '#e8ebf7'
    g.fillStyle = white ? '#ffffff' : '#141833'
    const gx = x + (f + 0.5) * s,
      gy = y + (r + 0.5) * s + s * 0.04
    g.strokeText(G[ch.toLowerCase()], gx, gy)
    g.fillText(G[ch.toLowerCase()], gx, gy)
  }
  for (const [sq, colour] of Object.entries(marks)) {
    const f = 'abcdefgh'.indexOf(sq[0]),
      r = 8 - +sq[1]
    g.lineWidth = 6
    g.strokeStyle = colour
    g.strokeRect(x + f * s + 3, y + r * s + 3, s - 6, s - 6)
  }
  if (rank !== null) {
    g.lineWidth = 6
    g.strokeStyle = c.blue
    g.strokeRect(x - 3, y + rank * s - 1, size + 6, s + 2)
  }
}
const fenNow = D.pawn.situation.fen,
  moves = ['1. e4 e5', '2. Nf3 d6', '3. Bc4 Bg4', '4. Nc3 g6']

export const DRAW = {
  board(g, c, p) {
    board(g, c, 96, 176, 384, placement(fenNow))
    text(g, p.label, 580, 210, `600 32px ${SANS}`, c.muted)
    moves.forEach((m, i) => text(g, m, 580, 268 + i * 56, `600 42px ${MONO}`, c.fg))
    pill(g, 580, 466, p.chip, c.blue, c.blueFill, c.fg)
    foot2(g, c, p.foot, 580)
  },
  fen(g, c, p) {
    board(g, c, 96, 172, 304, placement(fenNow), { rank: 2, labels: false })
    for (let r = 0; r < 8; r++)
      text(g, String(8 - r), 84, 172 + (r + 0.5) * 38 + 9, `600 26px ${SANS}`, c.muted, 'right')
    const [pl, ...rest] = fenNow.split(' ')
    pl.split('/').forEach((t, i) =>
      text(g, t, 440, 172 + (i + 0.5) * 38 + 11, `600 32px ${MONO}`, i === 2 ? c.blue : c.fg),
    )
    p.fields.forEach(([k, v], i) => {
      text(g, k, 712, 206 + i * 56, `700 32px ${MONO}`, c.blue)
      text(g, v, 820, 206 + i * 56, `500 30px ${SANS}`, c.fg)
    })
    g.beginPath()
    g.roundRect(56, 516, 1288, 76, 20)
    g.lineWidth = 3
    g.strokeStyle = c.blue
    g.fillStyle = c.blueFill
    g.fill()
    g.stroke()
    text(g, fenNow, 84, 565, `600 29px ${MONO}`, c.fg)
  },
  message(g, c, p) {
    const f = `600 34px ${MONO}`,
      bl = [c.blue, c.blueFill, c.fg],
      rows = [218, 372, 462]
    // The words between the blanks are the template's own; the long FEN gets a line of its own.
    D.pawn.template.split('\n').forEach((line, i) => {
      let x = 56
      for (const part of line.split(/(\{\w+\})/).filter(Boolean)) {
        const blank = part.match(/^\{(\w+)\}$/)?.[1]
        if (!blank) x += text(g, part, x, rows[i], f, c.fg)
        else {
          const value = String(D.pawn.situation[blank])
          if (blank === 'fen') pill(g, 56, rows[i] + 22, value, ...bl, `600 27px ${MONO}`, 56)
          else x += pill(g, x, rows[i] - 38, value, ...bl, f, 56) + 4
        }
      }
    })
    foot(g, c, p.foot)
  },
  instructions(g, c, p) {
    para(g, D.harness.system_prompt_stored, 56, 250, `600 50px ${SANS}`, c.fg, 1288, 72)
    foot(g, c, p.foot)
  },
  asking(g, c) {
    const [a, rest] = D.harness.instructions.split('<tool_call>\n')
    const [blk, b] =
      rest.split('</tool_call>\n').length > 1
        ? [
            rest.slice(0, rest.indexOf('\n</tool_call>')),
            rest.slice(rest.indexOf('</tool_call>\n') + 13),
          ]
        : [rest, '']
    let y = para(g, a.trim(), 56, 208, `500 32px ${SANS}`, c.fg, 1288, 44)
    g.beginPath()
    g.roundRect(56, y - 22, 1288, 140, 20)
    g.fillStyle = c.blueFill
    g.fill()
    g.lineWidth = 3
    g.strokeStyle = c.blue
    g.stroke()
    ;['<tool_call>', blk, '</tool_call>'].forEach((l, i) =>
      text(g, l, 84, y + 20 + i * 40, `600 31px ${MONO}`, c.fg),
    )
    para(g, b.trim(), 56, y + 162, `500 32px ${SANS}`, c.fg, 1288, 44)
  },
  toolsOffered(g, c, p) {
    D.harness.tools.forEach((n, i) => {
      const y = 168 + i * 62
      pill(
        g,
        56,
        y,
        n,
        n === 'submit_move' ? c.orange : c.blue,
        n === 'submit_move' ? c.orangeFill : c.blueFill,
        c.fg,
        `600 31px ${MONO}`,
        52,
      )
      text(
        g,
        TOOL_WORDS[n] + (n === 'submit_move' ? `: ${p.plays}` : ''),
        500,
        y + 37,
        `500 34px ${SANS}`,
        c.fg,
      )
    })
  },
  prompt(g, c, p) {
    const box = (x, w, role, n, parts) => {
      g.beginPath()
      g.roundRect(x, 172, w, 290, 26)
      g.lineWidth = 3
      g.strokeStyle = c.blue
      g.stroke()
      text(g, role, x + 28, 222, `700 36px ${SANS}`, c.fg)
      text(g, `${n} tokens`, x + w - 28, 222, `600 32px ${SANS}`, c.muted, 'right')
      parts.forEach(([t, k], i) => {
        pill(g, x + 28, 246 + i * 68, t, c.blue, c.blueFill, c.fg)
        text(g, String(k), x + w - 28, 286 + i * 68, `600 32px ${SANS}`, c.muted, 'right')
      })
    }
    box(56, 700, p.system, T.systemPromptCount, [
      [p.parts[0], T.instructionsCount],
      [p.parts[1], T.protocolCount],
      [p.parts[2], T.toolsCount],
    ])
    box(800, 544, p.user, T.turnMessageCount, [[p.turn, T.turnMessageCount]])
    text(g, p.total, 56, 540, `700 42px ${SANS}`, c.fg)
    foot(g, c, p.foot)
  },
  readable(g, c, p) {
    g.beginPath()
    g.roundRect(56, 176, 1288, 150, 20)
    g.fillStyle = c.orangeFill
    g.fill()
    g.lineWidth = 3
    g.strokeStyle = c.orange
    g.stroke()
    ;['<tool_call>', '{"name": "get_legal_moves", "arguments": {}}', '</tool_call>'].forEach(
      (l, i) => text(g, l, 84, 222 + i * 42, `600 33px ${MONO}`, c.fg),
    )
    p.checks.forEach((t, i) => {
      tick(g, 80, 378 + i * 62, c.green)
      text(g, t, 124, 390 + i * 62, `600 36px ${SANS}`, c.fg)
    })
    foot(g, c, p.foot)
  },
  which(g, c, p) {
    let x = 56,
      y = 176,
      at = null
    for (const n of D.harness.tools) {
      g.font = `600 32px ${MONO}`
      const w = g.measureText(n).width + 48
      if (x + w > 1344) {
        x = 56
        y += 82
      }
      const on = n === 'get_legal_moves'
      if (on) at = [x + w / 2, y + 58]
      g.globalAlpha = on ? 1 : 0.45
      pill(
        g,
        x,
        y,
        n,
        on ? c.orange : c.blue,
        on ? c.orangeFill : c.blueFill,
        c.fg,
        `600 32px ${MONO}`,
        58,
      )
      g.globalAlpha = 1
      if (n === 'try_move') at = [x + w + 16, at[1]]
      x += w + 32
    }
    return at
  },
  facts(g, c, p) {
    board(g, c, 56, 176, 250, placement(fenNow), { labels: false })
    text(g, p.board, 181, 462, `600 32px ${SANS}`, c.fg, 'center')
    pill(g, 56, 482, p.rules, c.blue, c.blueFill, c.fg, `600 32px ${SANS}`, 54)
    g.globalAlpha = 0.6
    const w = pill(g, 56, 552, p.engine, c.muted, 'transparent', c.fg, `600 32px ${SANS}`, 54, true)
    g.globalAlpha = 1
    g.strokeStyle = c.red
    g.lineWidth = 5
    g.beginPath()
    g.moveTo(64, 579)
    g.lineTo(48 + w, 579)
    g.stroke()
    text(g, p.never, 72 + w, 590, `600 32px ${SANS}`, c.red)
    arrow(g, 350, 310, 430, 310, c.fg)
    text(g, p.answer, 470, 206, `600 32px ${SANS}`, c.muted)
    const s = D.harness.steps.list.result
    para(g, s, 470, 258, `600 33px ${MONO}`, c.fg, 874, 48)
  },
  legal(g, c, p) {
    pill(g, 56, 180, 'Nxe5', c.orange, c.orangeFill, c.fg, `700 56px ${MONO}`, 96)
    p.checks.forEach((t, i) => {
      tick(g, 80, 332 + i * 66, c.green)
      text(g, t, 124, 344 + i * 66, `600 38px ${SANS}`, c.fg)
    })
    text(g, D.rook.accepted, 56, 590, `700 46px ${MONO}`, c.green)
  },
  refused(g, c, p) {
    text(g, p.tries, 56, 222, `600 36px ${SANS}`, c.muted)
    pill(g, 250, 180, 'Kxf7', c.orange, c.orangeFill, c.fg, `700 42px ${MONO}`, 66)
    tick(g, 80, 300, '#d93a3a', false)
    para(g, D.harness.illegal.result, 124, 312, `600 35px ${MONO}`, c.fg, 1210, 50)
    text(g, p.counter, 56, 478, `600 36px ${SANS}`, c.fg)
    const limit = D.harness.budget.max_illegal_move_attempts
    for (let i = 0; i < limit; i++) {
      g.beginPath()
      g.arc(540 + i * 74, 466, 26, 0, 7)
      g.lineWidth = 5
      g.strokeStyle = c.red
      if (!i) {
        g.fillStyle = '#d93a3a'
        g.fill()
      }
      g.stroke()
    }
    text(g, `1 of ${limit}`, 538 + limit * 74, 478, `600 36px ${SANS}`, c.fg)
    foot(g, c, p.limit)
  },
  moves(g, c, p) {
    board(g, c, 96, 176, 384, placement(D.rook.fen_after), {
      marks: { f3: c.orange, e5: c.orange },
    })
    text(g, p.label, 580, 210, `600 32px ${SANS}`, c.muted)
    ;[...moves, '5. Nxe5'].forEach((m, i) =>
      text(g, m, 580, 264 + i * 52, `600 40px ${MONO}`, i === 4 ? c.orange : c.fg),
    )
    text(g, p.status, 580, 560, `600 36px ${SANS}`, c.fg)
  },
  recorded(g, c, p) {
    const r = D.loop.record,
      v = [
        `5. ${r.move_san} (${r.move_uci})`,
        String(r.model_calls),
        null,
        String(r.illegal_move_attempts),
        String(r.malformed_tool_calls),
      ]
    p.rows.forEach((k, i) => {
      const y = 218 + i * 68
      if (i) {
        g.strokeStyle = c.line
        g.lineWidth = 2
        g.beginPath()
        g.moveTo(56, y - 46)
        g.lineTo(1344, y - 46)
        g.stroke()
      }
      text(g, k, 56, y, `500 35px ${SANS}`, c.muted)
      if (v[i]) text(g, v[i], 470, y, `600 36px ${MONO}`, c.fg)
      else {
        let x = 470
        for (const t of r.tool_calls)
          x += pill(g, x, y - 38, t.name, c.blue, c.blueFill, c.fg, `600 29px ${MONO}`, 52) + 12
      }
    })
    foot(g, c, p.foot)
  },
  positions(g, c, p) {
    const M = D.referee.moves,
      pov = (m, e) => {
        const s = m.colour === 'White' ? 1 : -1
        return e.mate !== null ? (s * e.mate > 0 ? Infinity : -Infinity) : (s * e.cp) / 100
      }
    const v = M.map((m) => pov(m, m.best_eval))
    v.push(Infinity)
    const x0 = 270,
      x1 = 1330,
      yOf = (q) => (q === Infinity ? 206 : 470 - q * 100) // 0 at 470, 100 px per pawn, mate at 206
    g.strokeStyle = c.line
    g.lineWidth = 2
    for (const q of [0, 1, 2]) {
      g.beginPath()
      g.moveTo(x0 - 20, yOf(q))
      g.lineTo(x1, yOf(q))
      g.stroke()
      text(g, q ? `+${q}` : '0', x0 - 34, yOf(q) + 10, `600 28px ${SANS}`, c.muted, 'right')
    }
    text(g, p.mate, x0 - 34 + 4, 216, `600 28px ${SANS}`, c.muted, 'right')
    const X = (i) => x0 + (i / 13) * (x1 - x0)
    g.strokeStyle = c.green
    g.lineWidth = 6
    g.lineJoin = 'round'
    g.beginPath()
    v.forEach((q, i) => (i ? g.lineTo(X(i), yOf(q)) : g.moveTo(X(i), yOf(q))))
    g.stroke()
    v.forEach((q, i) => {
      g.beginPath()
      g.arc(X(i), yOf(q), 10, 0, 7)
      g.fillStyle = c.green
      g.fill()
    })
    M.forEach((m, i) =>
      text(
        g,
        m.san,
        (X(i) + X(i + 1)) / 2,
        i % 2 ? 586 : 548,
        `${['Nxe5', 'Bxd1'].includes(m.san) ? 800 : 600} 28px ${MONO}`,
        ['Nxe5', 'Bxd1'].includes(m.san) ? c.fg : c.muted,
        'center',
        1390,
      ),
    )
  },
  costs(g, c, p) {
    const M = D.referee.moves
    ;[
      ['White', 56, p.white],
      ['Black', 730, p.black],
    ].forEach(([side, x, name]) => {
      text(g, name, x, 190, `600 32px ${SANS}`, c.muted)
      M.filter((m) => m.colour === side).forEach((m, i) => {
        const y = 246 + i * 58,
          [f, t, n] = m.class === 'good' ? [...c.good, 'Good'] : CLS[m.class]
        text(g, `${Math.ceil(m.ply / 2)}.`, x, y, `600 32px ${SANS}`, c.muted)
        text(g, m.san, x + 52, y, `600 36px ${MONO}`, c.fg)
        text(g, Math.max(0, m.loss).toFixed(2), x + 300, y, `500 34px ${MONO}`, c.fg, 'right')
        g.font = `700 28px ${SANS}`
        const w = g.measureText(n).width + 40
        g.beginPath()
        g.roundRect(x + 330, y - 34, w, 46, 23)
        g.fillStyle = f
        g.fill()
        text(g, n, x + 350, y - 1, `700 28px ${SANS}`, t)
      })
    })
  },
  accuracy(g, c, p) {
    ;[
      ['white', 56],
      ['black', 730],
    ].forEach(([s, x]) => {
      const a = D.referee[s].accuracy
      text(g, p[s], x, 222, `600 38px ${SANS}`, c.muted)
      text(g, a.toFixed(1), x, 390, `800 170px ${HEAD}`, c.fg)
      g.beginPath()
      g.roundRect(x, 440, 600, 28, 14)
      g.fillStyle = c.line
      g.fill()
      g.beginPath()
      g.roundRect(x, 440, 600 * (a / 100), 28, 14)
      g.fillStyle = c.green
      g.fill()
    })
    foot(g, c, p.foot)
  },
}
function foot2(g, c, s, x) {
  para(g, s, x, 572, `500 32px ${SANS}`, c.muted, 1344 - x, 40)
}
const whichBase = DRAW.which
DRAW.which = (g, c, p) => {
  const at = whichBase(g, c, p)
  arrow(g, at[0], at[1] + 6, at[0], 400, c.fg)
  g.beginPath()
  g.roundRect(56, 420, 1288, 110, 24)
  g.fillStyle = c.orangeFill
  g.fill()
  g.lineWidth = 3
  g.strokeStyle = c.orange
  g.stroke()
  const w = text(g, 'get_legal_moves', 90, 488, `700 40px ${MONO}`, c.fg)
  text(g, p.runs, 120 + w, 487, `500 38px ${SANS}`, c.muted)
  foot(g, c, p.foot)
}

export function drawPlate(canvas, id, theme) {
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  current = id
  frame(g, PAL[theme], PLATES[id])
  DRAW[id](g, PAL[theme], PLATES[id])
}
export const PLATE_IDS = Object.keys(PLATES)
