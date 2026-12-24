import { describe, expect, it, onTestFinished } from 'vitest'
import { chartSvg } from './chartExport.ts'

function exportOf(svg: string): Element {
  return new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
}

/** A chart's SVG as Recharts draws it inside a shadcn `ChartContainer`: colours are variables. */
function rendered(): SVGSVGElement {
  const container = document.createElement('div')
  container.innerHTML =
    '<svg class="recharts-surface" width="300" height="100" viewBox="0 0 300 100">' +
    '<rect fill="var(--color-great)" stroke="var(--background)" width="10" height="10"></rect>' +
    '<path stroke="var(--color-good)" style="fill: var(--color-good, red)"></path>' +
    '</svg>'
  document.body.append(container)
  onTestFinished(() => {
    container.remove()
  })
  const svg = container.querySelector('svg')
  if (!svg) throw new Error('no svg')
  return svg
}

const config = {
  great: { label: 'Great move !!', color: 'var(--move-great)' },
  good: { label: 'Good move', color: 'var(--move-good)' },
}

// The expected colours are the light theme's, copied from `src/index.css`.
const LIGHT = {
  moveGreat: '#2e8a6a',
  moveGood: '#d9d9de',
  background: '#fafaf7',
  modelGpt: '#3a5fdc',
}

describe('chart export', () => {
  it('writes every theme colour as its light-theme value', () => {
    const svg = chartSvg(rendered(), { title: 'Move classes per agent', config, legend: [] })

    expect(svg).toContain(`fill="${LIGHT.moveGreat}"`)
    expect(svg).toContain(`stroke="${LIGHT.background}"`)
    expect(svg).toContain(`stroke="${LIGHT.moveGood}"`)
    expect(svg).toContain(`fill: ${LIGHT.moveGood}`)
    expect(svg).not.toContain('var(')
  })

  it('stays light when the page shows the dark theme', () => {
    // What the dark theme sets on the page (`prefers-color-scheme: dark`).
    document.documentElement.style.setProperty('--move-good', '#4a4f6a')
    document.documentElement.style.setProperty('--background', '#141833')
    onTestFinished(() => {
      document.documentElement.removeAttribute('style')
    })

    const svg = chartSvg(rendered(), { title: 'Move classes per agent', config, legend: [] })

    expect(svg).toContain(`stroke="${LIGHT.moveGood}"`)
    expect(svg).not.toContain('#4a4f6a')
    expect(svg).not.toContain('#141833')
  })

  it('stays light when the dark theme is chosen in the app, with Model colours light too', () => {
    document.documentElement.classList.add('dark')
    const svg = chartSvg(rendered(), {
      title: 'Move classes per agent',
      config: { ...config, great: { label: 'gpt-4.1-mini', color: 'var(--model-gpt)' } },
      legend: [],
    })

    expect(svg).toContain(`fill="${LIGHT.modelGpt}"`)
    expect(svg).toContain(`stroke="${LIGHT.background}"`)
  })

  it('writes its text in the app font', () => {
    const svg = chartSvg(rendered(), { title: 'Move classes per agent', config, legend: [] })

    expect(svg).toContain("font-family=\"'Hanken Grotesk Variable'")
  })

  it('writes the title above the chart and the legend’s labels below it', () => {
    const svg = chartSvg(rendered(), {
      title: 'Move classes per agent',
      config,
      legend: [
        { label: 'Great move !!', color: 'var(--move-great)' },
        { label: 'Good move', color: 'var(--move-good)' },
      ],
    })
    const exported = exportOf(svg)
    const texts = [...exported.querySelectorAll('text')].map((text) => text.textContent)

    expect(texts).toEqual(['Move classes per agent', 'Great move !!', 'Good move'])
  })

  it('draws a light background behind everything', () => {
    const exported = exportOf(chartSvg(rendered(), { title: 'Accuracy', config, legend: [] }))

    expect(exported.querySelector('rect')?.getAttribute('fill')).toBe(LIGHT.background)
  })

  it('is an SVG document of its own', () => {
    const exported = exportOf(chartSvg(rendered(), { title: 'Accuracy', config, legend: [] }))

    expect(exported.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg')
  })

  it('draws no legend for a single series, as the page shows none', () => {
    const svg = chartSvg(rendered(), {
      title: 'Quality vs cost',
      config,
      legend: [{ label: 'Agent', color: 'var(--chart-1)' }],
    })
    const exported = exportOf(svg)

    expect([...exported.querySelectorAll('text')].map((text) => text.textContent)).toEqual([
      'Quality vs cost',
    ])
  })
})

describe('chart export of a graph with a finding', () => {
  /** The lines of text of a graph whose finding is wider than the chart, and the file they are in. */
  function exportedFinding(): { exported: Element; texts: Element[] } {
    const exported = exportOf(
      chartSvg(rendered(), {
        title: 'gpt-4.1-mini tries more illegal moves, above all after move 10',
        subject: 'Illegal move attempts by move number',
        config,
        legend: [],
      }),
    )
    return { exported, texts: [...exported.querySelectorAll('text')] }
  }

  it('writes what the graph shows under its finding', () => {
    const { texts } = exportedFinding()

    expect(texts.map((text) => text.textContent).join(' ')).toBe(
      'gpt-4.1-mini tries more illegal moves, above all after move 10 ' +
        'Illegal move attempts by move number',
    )
  })

  it('wraps a title wider than the chart, and starts the chart below its last line', () => {
    const { exported, texts } = exportedFinding()

    expect(texts.length).toBeGreaterThan(2)
    const chartTop = Number(exported.querySelector('svg')?.getAttribute('y'))
    expect(chartTop).toBeGreaterThan(Number(texts.at(-1)?.getAttribute('y')))
    expect(Number(exported.getAttribute('height'))).toBe(chartTop + 100)
  })

  it('draws a dashed series as a dashed line in the legend', () => {
    const exported = exportOf(
      chartSvg(rendered(), {
        title: 'Attempts',
        config,
        legend: [
          { label: 'v1', color: 'var(--model-gpt)', dash: 'none' },
          { label: 'v2', color: 'var(--model-gpt)', dash: '6 3' },
        ],
      }),
    )
    const lines = [...exported.querySelectorAll('line')]

    expect(lines.map((line) => line.getAttribute('stroke-dasharray'))).toEqual(['none', '6 3'])
    expect(lines[0]?.getAttribute('stroke')).toBe(LIGHT.modelGpt)
  })

  it('keeps no link to a page of the app', () => {
    const svg = rendered()
    svg.innerHTML = '<a href="/games/1" tabindex="0"><circle r="4"></circle></a>'

    const exported = chartSvg(svg, { title: 'Accuracy', config, legend: [] })

    expect(exported).toContain('<circle')
    expect(exported).not.toContain('href')
    expect(exported).not.toContain('tabindex')
  })
})
