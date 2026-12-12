/**
 * Chart export for the thesis (#32, product design §5): a chart as a standalone SVG or PNG file,
 * always in the light theme, whatever theme the page shows.
 *
 * Recharts draws colours as CSS variables (`var(--color-great)` → `var(--move-great)`), which a
 * file opened on its own cannot resolve. The export replaces each one with its light-theme value,
 * read from the light `:root` block of `index.css`: never from the page's computed style, which
 * follows the reader's theme. The title and legend, HTML on the page, are drawn into the file.
 */
import themeCss from '@/index.css?raw'
import type { ChartConfig } from '@/shared/ui/chart.tsx'

export interface LegendItem {
  label: string
  /** A colour or a theme variable, e.g. `var(--move-great)`. */
  color: string
  /** For a series drawn as a line: its `stroke-dasharray`, `none` for a solid one. */
  dash?: string
}

export interface ChartExport {
  title: string
  /** What the chart shows, under a title that states its finding. */
  subject?: string
  config: ChartConfig
  /** Drawn under the chart; empty for a chart with one series, which needs no legend. */
  legend: readonly LegendItem[]
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const COLOUR_ATTRIBUTES = ['fill', 'stroke', 'stop-color', 'color', 'style'] as const
const VARIABLE = /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/
/** Enough for the deepest chain: `--color-x` → `--move-x` → a colour. */
const MAX_DEPTH = 8

/** The app's text font (index.css); a file opened elsewhere falls back to Hanken Grotesk or a system font. */
const FONT = "'Hanken Grotesk Variable', 'Hanken Grotesk', system-ui, sans-serif"
const FONT_SIZE_PX = 12
const TITLE_HEIGHT_PX = 32
const TITLE_SIZE_PX = 14
/** Each line after the first: more of the title, and the subject. */
const TITLE_LINE_PX = 18
const LEGEND_ROW_HEIGHT_PX = 20
const SWATCH_PX = 10
/** Long enough to show a dash pattern. */
const LINE_SWATCH_PX = 24
const SWATCH_GAP_PX = 6
const LEGEND_ITEM_GAP_PX = 16
/** A rough width per character at 12px, to lay the legend out without measuring text. */
const CHAR_WIDTH_PX = 7
/** The same at the size of the title, which is bold. */
const TITLE_CHAR_WIDTH_PX = 8
const PADDING_PX = 12
const PNG_SCALE = 2
/** How long a download's object URL lives, as FileSaver.js keeps it. */
const REVOKE_AFTER_MS = 40_000

/** The light theme's variables, from the first top-level `:root` block of `index.css`. */
export const LIGHT_THEME: Readonly<Record<string, string>> = lightTheme(themeCss)

/**
 * The chart's SVG, drawn inside `svg` by Recharts, as a standalone light-theme SVG document with
 * the chart's title above and its legend below.
 */
export function chartSvg(
  svg: SVGSVGElement,
  { title, subject, config, legend }: ChartExport,
): string {
  const variables = { ...LIGHT_THEME, ...chartVariables(config) }
  const width = dimension(svg, 'width')
  const height = dimension(svg, 'height')
  // As on the page (ChartFigure): one series needs no legend, the title names it.
  const legendRows = legend.length > 1 ? layoutLegend(legend, width) : []
  const legendHeight = legendRows.length ? legendRows.length * LEGEND_ROW_HEIGHT_PX + PADDING_PX : 0
  const titleLines = wrap(title, (width - 2 * PADDING_PX) / TITLE_CHAR_WIDTH_PX)
  const subjectLines = subject ? wrap(subject, (width - 2 * PADDING_PX) / CHAR_WIDTH_PX) : []
  const chartTop = TITLE_HEIGHT_PX + (titleLines.length + subjectLines.length - 1) * TITLE_LINE_PX
  const totalHeight = chartTop + height + legendHeight

  const chart = svg.cloneNode(true) as SVGSVGElement
  for (const element of [chart, ...chart.querySelectorAll('*')]) {
    for (const attribute of COLOUR_ATTRIBUTES) {
      const value = element.getAttribute(attribute)
      if (value?.includes('var(')) element.setAttribute(attribute, resolve(value, variables))
    }
    // A mark that links to a page of the app would lead nowhere from the file.
    element.removeAttribute('href')
    element.removeAttribute('tabindex')
  }
  chart.setAttribute('x', '0')
  chart.setAttribute('y', String(chartTop))
  chart.removeAttribute('style')

  const document_ = document.implementation.createDocument(SVG_NS, 'svg', null)
  const root = document_.documentElement
  setAll(root, {
    width: String(width),
    height: String(totalHeight),
    viewBox: `0 0 ${String(width)} ${String(totalHeight)}`,
    'font-family': FONT,
    'font-size': String(FONT_SIZE_PX),
  })
  root.append(
    element(document_, 'rect', {
      width: '100%',
      height: '100%',
      fill: resolve('var(--background)', variables),
    }),
    ...[...titleLines, ...subjectLines].map((line, index) =>
      text(document_, line, {
        x: String(PADDING_PX),
        y: String(TITLE_HEIGHT_PX - PADDING_PX + index * TITLE_LINE_PX),
        ...(index < titleLines.length && {
          'font-size': String(TITLE_SIZE_PX),
          'font-weight': '600',
        }),
        fill: resolve('var(--foreground)', variables),
      }),
    ),
    document_.importNode(chart, true),
  )
  legendRows.forEach((row, index) => {
    const y = chartTop + height + index * LEGEND_ROW_HEIGHT_PX + PADDING_PX
    for (const { item, x } of row) {
      root.append(
        item.dash === undefined
          ? element(document_, 'rect', {
              x: String(x),
              y: String(y),
              width: String(SWATCH_PX),
              height: String(SWATCH_PX),
              rx: '2',
              fill: resolve(item.color, variables),
            })
          : element(document_, 'line', {
              x1: String(x),
              x2: String(x + LINE_SWATCH_PX),
              y1: String(y + SWATCH_PX / 2),
              y2: String(y + SWATCH_PX / 2),
              stroke: resolve(item.color, variables),
              'stroke-width': '2',
              'stroke-dasharray': item.dash,
            }),
        text(document_, item.label, {
          x: String(x + swatchWidth(item) + SWATCH_GAP_PX),
          y: String(y + SWATCH_PX - 1),
          fill: resolve('var(--foreground)', variables),
        }),
      )
    }
  })
  return new XMLSerializer().serializeToString(document_)
}

/** Saves `svg` (from {@link chartSvg}) as `<name>.svg`. */
export function downloadSvg(svg: string, name: string): void {
  download(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`)
}

/** Saves `svg` (from {@link chartSvg}) as `<name>.png`, at twice its size for print. */
export async function downloadPng(svg: string, name: string): Promise<void> {
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth * PNG_SCALE
  canvas.height = image.naturalHeight * PNG_SCALE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot draw the chart as an image.')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const png = await new Promise<Blob | null>((done) => {
    canvas.toBlob(done, 'image/png')
  })
  if (!png) throw new Error('The chart could not be saved as an image.')
  download(png, `${name}.png`)
}

/** `Accuracy by game phase` → `accuracy-by-game-phase`: a file name for a chart's title. */
export function fileName(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Not at once: Firefox and Safari may still be reading the blob when click() returns.
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, REVOKE_AFTER_MS)
}

function lightTheme(css: string): Record<string, string> {
  const block = /^:root[^{]*\{([^}]*)\}/m.exec(css)?.[1] ?? ''
  const withoutComments = block.replace(/\/\*[\s\S]*?\*\//g, '')
  return Object.fromEntries(
    [...withoutComments.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name = '', value = '']) => [
      name,
      value.trim(),
    ]),
  )
}

/** The `--color-<key>` variables `ChartContainer` declares for the chart's config. */
function chartVariables(config: ChartConfig): Record<string, string> {
  return Object.fromEntries(
    Object.entries(config).flatMap(([key, item]) => {
      const color = item.color ?? item.theme?.light
      return color ? [[`--color-${key}`, color]] : []
    }),
  )
}

/** `value` with every `var(--x[, fallback])` replaced by its value in `variables`. */
function resolve(value: string, variables: Readonly<Record<string, string>>): string {
  let resolved = value
  for (let depth = 0; depth < MAX_DEPTH && VARIABLE.test(resolved); depth++) {
    resolved = resolved.replace(
      new RegExp(VARIABLE.source, 'g'),
      (whole, name: string, fallback: string | undefined) =>
        variables[name] ?? fallback?.trim() ?? whole,
    )
  }
  return resolved
}

function dimension(svg: SVGSVGElement, name: 'width' | 'height'): number {
  return Number(svg.getAttribute(name)) || svg.getBoundingClientRect()[name]
}

function swatchWidth({ dash }: LegendItem): number {
  return dash === undefined ? SWATCH_PX : LINE_SWATCH_PX
}

/** `content` in lines of at most `length` characters, broken between words. */
function wrap(content: string, length: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of content.split(' ')) {
    if (line && line.length + 1 + word.length > length) {
      lines.push(line)
      line = word
    } else {
      line = line ? `${line} ${word}` : word
    }
  }
  return [...lines, line]
}

function layoutLegend(
  items: readonly LegendItem[],
  width: number,
): { item: LegendItem; x: number }[][] {
  const rows: { item: LegendItem; x: number }[][] = []
  let row: { item: LegendItem; x: number }[] = []
  let x = PADDING_PX
  for (const item of items) {
    const itemWidth = swatchWidth(item) + SWATCH_GAP_PX + item.label.length * CHAR_WIDTH_PX
    if (row.length && x + itemWidth > width - PADDING_PX) {
      rows.push(row)
      row = []
      x = PADDING_PX
    }
    row.push({ item, x })
    x += itemWidth + LEGEND_ITEM_GAP_PX
  }
  if (row.length) rows.push(row)
  return rows
}

function element(
  document_: XMLDocument,
  name: string,
  attributes: Readonly<Record<string, string>>,
): Element {
  const created = document_.createElementNS(SVG_NS, name)
  setAll(created, attributes)
  return created
}

function text(
  document_: XMLDocument,
  content: string,
  attributes: Readonly<Record<string, string>>,
): Element {
  const created = element(document_, 'text', attributes)
  created.textContent = content
  return created
}

function setAll(target: Element, attributes: Readonly<Record<string, string>>): void {
  for (const [name, value] of Object.entries(attributes)) target.setAttribute(name, value)
}
