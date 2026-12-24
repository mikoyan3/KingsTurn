/** Saving an exported chart (see `chartExport.ts`) as an SVG or a PNG file. */

const PNG_SCALE = 2
/** How long a download's object URL lives, as FileSaver.js keeps it. */
const REVOKE_AFTER_MS = 40_000

/** Saves `svg` (from `chartSvg`) as `<name>.svg`. */
export function downloadSvg(svg: string, name: string): void {
  download(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`)
}

/** Saves `svg` (from `chartSvg`) as `<name>.png`, at twice its size for print. */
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
