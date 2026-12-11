import { describe, expect, it, onTestFinished } from 'vitest'
import { chartSvg } from './chartExport.ts'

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
    const svg = chartSvg(rendered(), { title: 'Move classes per Agent', config, legend: [] })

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

    const svg = chartSvg(rendered(), { title: 'Move classes per Agent', config, legend: [] })

    expect(svg).toContain(`stroke="${LIGHT.moveGood}"`)
    expect(svg).not.toContain('#4a4f6a')
    expect(svg).not.toContain('#141833')
  })

  it('stays light when the dark theme is chosen in the app, with Model colours light too', () => {
    document.documentElement.classList.add('dark')
    const svg = chartSvg(rendered(), {
      title: 'Move classes per Agent',
      config: { ...config, great: { label: 'gpt-4.1-mini', color: 'var(--model-gpt)' } },
      legend: [],
    })

    expect(svg).toContain(`fill="${LIGHT.modelGpt}"`)
    expect(svg).toContain(`stroke="${LIGHT.background}"`)
  })

  it('writes its text in the app font', () => {
    const svg = chartSvg(rendered(), { title: 'Move classes per Agent', config, legend: [] })

    expect(svg).toContain("font-family=\"'Hanken Grotesk Variable'")
  })

  it('carries the title, the legend and a light background', () => {
    const svg = chartSvg(rendered(), {
      title: 'Move classes per Agent',
      config,
      legend: [
        { label: 'Great move !!', color: 'var(--move-great)' },
        { label: 'Good move', color: 'var(--move-good)' },
      ],
    })
    const exported = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
    const texts = [...exported.querySelectorAll('text')].map((text) => text.textContent)

    expect(texts).toEqual(['Move classes per Agent', 'Great move !!', 'Good move'])
    expect(exported.querySelector('rect')?.getAttribute('fill')).toBe(LIGHT.background)
    expect(exported.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg')
  })

  it('draws no legend for a single series, as the page shows none', () => {
    const svg = chartSvg(rendered(), {
      title: 'Quality vs cost',
      config,
      legend: [{ label: 'Agent', color: 'var(--chart-1)' }],
    })
    const exported = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement

    expect([...exported.querySelectorAll('text')].map((text) => text.textContent)).toEqual([
      'Quality vs cost',
    ])
  })
})
